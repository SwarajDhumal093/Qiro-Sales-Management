const crypto = require("crypto");
const fs = require("fs");
const pool = require("../config/db");

const FCM_SCOPE = "https://www.googleapis.com/auth/firebase.messaging";
const OAUTH_TOKEN_URL = "https://oauth2.googleapis.com/token";

let tableReadyPromise = null;
let cachedToken = { accessToken: null, expiresAtMs: 0, cacheKey: "" };

function normalizePrivateKey(key) {
  if (typeof key !== "string") return "";
  return key.replace(/\\n/g, "\n").trim();
}

function parseJsonCandidate(raw) {
  if (!raw || typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;

  const candidates = [trimmed];
  if (!trimmed.startsWith("{")) {
    try {
      const decoded = Buffer.from(trimmed, "base64").toString("utf8").trim();
      if (decoded.startsWith("{")) candidates.push(decoded);
    } catch { /* not base64 */ }
  }

  for (const candidate of candidates) {
    try {
      const parsed = JSON.parse(candidate);
      if (parsed && typeof parsed === "object") return parsed;
    } catch {
      // Handle env vars pasted with literal newlines inside private_key
      try {
        const repaired = candidate.replace(/\r?\n/g, "\\n");
        const parsed = JSON.parse(repaired);
        if (parsed && typeof parsed === "object") return parsed;
      } catch { /* try next candidate */ }
    }
  }
  return null;
}

/**
 * Loads Firebase service account credentials from Render/local env vars without committing secrets.
 * Supports FIREBASE_SERVICE_ACCOUNT_JSON, FIREBASE_SERVICE_ACCOUNT_BASE64,
 * split FIREBASE_PROJECT_ID / FIREBASE_CLIENT_EMAIL / FIREBASE_PRIVATE_KEY, or FIREBASE_SERVICE_ACCOUNT_PATH.
 */
function getFirebaseServiceAccount(env = process.env) {
  let sa =
    parseJsonCandidate(env.FIREBASE_SERVICE_ACCOUNT_JSON) ||
    parseJsonCandidate(env.FIREBASE_SERVICE_ACCOUNT_BASE64);

  if (!sa && env.FIREBASE_SERVICE_ACCOUNT_PATH) {
    try {
      const fileRaw = fs.readFileSync(env.FIREBASE_SERVICE_ACCOUNT_PATH, "utf8");
      sa = parseJsonCandidate(fileRaw);
    } catch { /* ignore unreadable path */ }
  }

  if (!sa && env.FIREBASE_PROJECT_ID && env.FIREBASE_CLIENT_EMAIL && env.FIREBASE_PRIVATE_KEY) {
    sa = {
      project_id: env.FIREBASE_PROJECT_ID,
      client_email: env.FIREBASE_CLIENT_EMAIL,
      private_key: env.FIREBASE_PRIVATE_KEY
    };
  }

  if (!sa) return null;

  const projectId = String(sa.project_id || env.FIREBASE_PROJECT_ID || "").trim();
  const clientEmail = String(sa.client_email || env.FIREBASE_CLIENT_EMAIL || "").trim();
  const privateKey = normalizePrivateKey(sa.private_key || env.FIREBASE_PRIVATE_KEY || "");

  if (!projectId || !clientEmail || !privateKey.includes("PRIVATE KEY")) {
    return null;
  }

  return { projectId, clientEmail, privateKey };
}

function base64UrlEncode(input) {
  return Buffer.from(input)
    .toString("base64")
    .replace(/=/g, "")
    .replace(/\+/g, "-")
    .replace(/\//g, "_");
}

function createSignedJwt(creds, nowSeconds = Math.floor(Date.now() / 1000)) {
  const header = base64UrlEncode(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const payload = base64UrlEncode(
    JSON.stringify({
      iss: creds.clientEmail,
      sub: creds.clientEmail,
      aud: OAUTH_TOKEN_URL,
      scope: FCM_SCOPE,
      iat: nowSeconds,
      exp: nowSeconds + 3600
    })
  );
  const signingInput = `${header}.${payload}`;
  const signer = crypto.createSign("RSA-SHA256");
  signer.update(signingInput);
  signer.end();
  const signature = signer.sign(creds.privateKey);
  return `${signingInput}.${base64UrlEncode(signature)}`;
}

async function getFcmAccessToken(creds) {
  const cacheKey = `${creds.projectId}:${creds.clientEmail}`;
  if (
    cachedToken.accessToken &&
    cachedToken.cacheKey === cacheKey &&
    Date.now() < cachedToken.expiresAtMs - 120000
  ) {
    return cachedToken.accessToken;
  }

  const assertion = createSignedJwt(creds);
  const body = new URLSearchParams({
    grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
    assertion
  });

  const response = await fetch(OAUTH_TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: body.toString(),
    signal: AbortSignal.timeout(8000)
  });

  const json = await response.json().catch(() => ({}));
  if (!response.ok || !json.access_token) {
    throw new Error(json.error_description || json.error || `OAuth token error (${response.status})`);
  }

  const expiresInMs = Math.max(60, Number(json.expires_in) || 3600) * 1000;
  cachedToken = {
    accessToken: json.access_token,
    expiresAtMs: Date.now() + expiresInMs,
    cacheKey
  };
  return cachedToken.accessToken;
}

function clearTokenCache() {
  cachedToken = { accessToken: null, expiresAtMs: 0, cacheKey: "" };
}

async function ensureDeviceTokensTable() {
  if (!tableReadyPromise) {
    tableReadyPromise = pool.query(`
      CREATE TABLE IF NOT EXISTS user_device_tokens (
        id SERIAL PRIMARY KEY,
        user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        token TEXT NOT NULL UNIQUE,
        platform VARCHAR(30) NOT NULL DEFAULT 'android',
        device_name VARCHAR(120),
        created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
        last_seen_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
      CREATE INDEX IF NOT EXISTS idx_user_device_tokens_user_id ON user_device_tokens(user_id);
    `).catch((err) => {
      tableReadyPromise = null;
      throw err;
    });
  }
  return tableReadyPromise;
}

async function registerDeviceToken({ userId, token, platform = "android", deviceName = null }) {
  const cleanToken = String(token || "").trim();
  if (!userId || !cleanToken) {
    throw new Error("userId and token are required");
  }
  const cleanPlatform = String(platform || "android").trim().toLowerCase().slice(0, 30) || "android";
  const cleanDevice = deviceName ? String(deviceName).trim().slice(0, 120) : null;

  await ensureDeviceTokensTable();
  const result = await pool.query(
    `INSERT INTO user_device_tokens (user_id, token, platform, device_name, updated_at, last_seen_at)
     VALUES ($1, $2, $3, $4, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
     ON CONFLICT (token)
     DO UPDATE SET
       user_id = EXCLUDED.user_id,
       platform = EXCLUDED.platform,
       device_name = COALESCE(EXCLUDED.device_name, user_device_tokens.device_name),
       updated_at = CURRENT_TIMESTAMP,
       last_seen_at = CURRENT_TIMESTAMP
     RETURNING id, user_id, platform, device_name, updated_at`,
    [userId, cleanToken, cleanPlatform, cleanDevice]
  );
  return result.rows[0];
}

async function unregisterDeviceToken({ userId, token }) {
  const cleanToken = String(token || "").trim();
  if (!cleanToken) return 0;
  await ensureDeviceTokensTable();
  const result = userId
    ? await pool.query(`DELETE FROM user_device_tokens WHERE token = $1 AND user_id = $2`, [cleanToken, userId])
    : await pool.query(`DELETE FROM user_device_tokens WHERE token = $1`, [cleanToken]);
  return result.rowCount || 0;
}

function buildFcmDataPayload(input = {}) {
  const out = {};
  for (const [k, v] of Object.entries(input)) {
    if (v === undefined || v === null) continue;
    out[String(k)] = String(v);
  }
  return out;
}

function isUnregisteredFcmError(status, json) {
  if (status === 404) return true;
  const fcmCode = json?.error?.details?.find((d) => d.errorCode)?.errorCode;
  const errStatus = json?.error?.status;
  return fcmCode === "UNREGISTERED" || errStatus === "NOT_FOUND";
}

async function sendPushToUsers(userIds, { title, body, data = {} }) {
  const creds = getFirebaseServiceAccount();
  if (!creds) {
    return { configured: false, sent: 0, failed: 0, removed: 0 };
  }

  const ids = [...new Set((Array.isArray(userIds) ? userIds : [userIds]).map((n) => Number(n)).filter(Number.isFinite))];
  if (ids.length === 0) {
    return { configured: true, sent: 0, failed: 0, removed: 0 };
  }

  await ensureDeviceTokensTable();
  const placeholders = ids.map((_, idx) => `$${idx + 1}`).join(", ");
  const tokenResult = await pool.query(
    `SELECT id, user_id, token, platform FROM user_device_tokens WHERE user_id IN (${placeholders})`,
    ids
  );

  const tokens = tokenResult.rows || [];
  if (tokens.length === 0) {
    return { configured: true, sent: 0, failed: 0, removed: 0 };
  }

  const accessToken = await getFcmAccessToken(creds);
  const fcmUrl = `https://fcm.googleapis.com/v1/projects/${encodeURIComponent(creds.projectId)}/messages:send`;
  const stringData = buildFcmDataPayload(data);

  let sent = 0;
  let failed = 0;
  const invalidTokens = [];

  for (const row of tokens) {
    try {
      const response = await fetch(fcmUrl, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          message: {
            token: row.token,
            notification: {
              title: String(title || "Qiro CRM"),
              body: String(body || "")
            },
            data: stringData,
            android: {
              priority: "high",
              notification: {
                channel_id: "qiro_crm_notifications",
                sound: "default"
              }
            },
            apns: {
              payload: {
                aps: {
                  sound: "default"
                }
              }
            }
          }
        }),
        signal: AbortSignal.timeout(8000)
      });

      if (response.ok) {
        sent += 1;
      } else {
        failed += 1;
        const errJson = await response.json().catch(() => ({}));
        if (isUnregisteredFcmError(response.status, errJson)) {
          invalidTokens.push(row.token);
        }
      }
    } catch {
      failed += 1;
    }
  }

  for (const badToken of invalidTokens) {
    await pool.query(`DELETE FROM user_device_tokens WHERE token = $1`, [badToken]).catch(() => {});
  }

  return { configured: true, sent, failed, removed: invalidTokens.length };
}

async function createAndPushNotification({
  user_id,
  title,
  message,
  notification_type,
  related_id = null,
  related_type = null,
  scheduled_at = null
}) {
  const result = await pool.query(
    `INSERT INTO notifications
     (
         user_id,
         title,
         message,
         notification_type,
         related_id,
         related_type,
         scheduled_at
     )
     VALUES ($1,$2,$3,$4,$5,$6,$7)
     RETURNING *`,
    [
      user_id,
      title,
      message,
      notification_type,
      related_id || null,
      related_type || null,
      scheduled_at || null
    ]
  );

  const created = result.rows[0];
  sendPushToUsers([user_id], {
    title,
    body: message,
    data: {
      notification_id: created?.id,
      notification_type,
      related_id,
      related_type,
      scheduled_at
    }
  }).catch((err) => console.warn("FCM push dispatch skipped:", err.message));

  return created;
}

module.exports = {
  getFirebaseServiceAccount,
  getFcmAccessToken,
  clearTokenCache,
  ensureDeviceTokensTable,
  registerDeviceToken,
  unregisterDeviceToken,
  sendPushToUsers,
  createAndPushNotification,
  normalizePrivateKey,
  createSignedJwt,
  buildFcmDataPayload
};
