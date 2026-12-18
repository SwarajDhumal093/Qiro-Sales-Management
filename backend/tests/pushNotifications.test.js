const test = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const pool = require("../src/config/db");
const {
  getFirebaseServiceAccount,
  clearTokenCache,
  sendPushToUsers,
  buildFcmDataPayload
} = require("../src/services/pushNotifications");

const { privateKey: TEST_RSA_PRIVATE_KEY } = crypto.generateKeyPairSync("rsa", {
  modulusLength: 2048,
  privateKeyEncoding: { type: "pkcs8", format: "pem" },
  publicKeyEncoding: { type: "spki", format: "pem" }
});

test("loads Firebase credentials from JSON, base64, and split Render env vars", () => {
  const sample = {
    type: "service_account",
    project_id: "qiro-test-proj",
    client_email: "fcm@qiro-test-proj.iam.gserviceaccount.com",
    private_key: TEST_RSA_PRIVATE_KEY
  };

  const fromJson = getFirebaseServiceAccount({
    FIREBASE_SERVICE_ACCOUNT_JSON: JSON.stringify(sample)
  });
  assert.equal(fromJson.projectId, "qiro-test-proj");
  assert.equal(fromJson.clientEmail, sample.client_email);
  assert.ok(fromJson.privateKey.includes("BEGIN PRIVATE KEY"));

  const fromBase64 = getFirebaseServiceAccount({
    FIREBASE_SERVICE_ACCOUNT_BASE64: Buffer.from(JSON.stringify(sample), "utf8").toString("base64")
  });
  assert.equal(fromBase64.projectId, "qiro-test-proj");

  const fromSplit = getFirebaseServiceAccount({
    FIREBASE_PROJECT_ID: "qiro-split",
    FIREBASE_CLIENT_EMAIL: "split@qiro-split.iam.gserviceaccount.com",
    FIREBASE_PRIVATE_KEY: TEST_RSA_PRIVATE_KEY.replace(/\n/g, "\\n")
  });
  assert.equal(fromSplit.projectId, "qiro-split");
  assert.ok(fromSplit.privateKey.includes("\n"));

  assert.equal(getFirebaseServiceAccount({}), null);
});

test("stringifies FCM data payload cleanly", () => {
  assert.deepEqual(
    buildFcmDataPayload({ notification_id: 42, notification_type: "LEAD_ASSIGNED", empty: null, undef: undefined }),
    { notification_id: "42", notification_type: "LEAD_ASSIGNED" }
  );
});

test("sendPushToUsers dispatches FCM HTTP v1 and prunes unregistered tokens", async () => {
  const oldJson = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
  const oldFetch = global.fetch;
  const oldQuery = pool.query;

  clearTokenCache();
  process.env.FIREBASE_SERVICE_ACCOUNT_JSON = JSON.stringify({
    project_id: "qiro-test-proj",
    client_email: "fcm@qiro-test-proj.iam.gserviceaccount.com",
    private_key: TEST_RSA_PRIVATE_KEY
  });

  const deletedTokens = [];
  pool.query = async (sql, params) => {
    if (/CREATE TABLE IF NOT EXISTS user_device_tokens/i.test(sql)) {
      return { rows: [], rowCount: 0 };
    }
    if (/SELECT id, user_id, token, platform FROM user_device_tokens/i.test(sql)) {
      return {
        rows: [
          { id: 1, user_id: 7, token: "valid-device-token", platform: "android" },
          { id: 2, user_id: 7, token: "dead-device-token", platform: "android" }
        ],
        rowCount: 2
      };
    }
    if (/DELETE FROM user_device_tokens/i.test(sql)) {
      deletedTokens.push(params[0]);
      return { rows: [], rowCount: 1 };
    }
    return { rows: [], rowCount: 0 };
  };

  const sentPayloads = [];
  global.fetch = async (url, init) => {
    const target = String(url);
    if (target.startsWith("https://oauth2.googleapis.com/token")) {
      return {
        ok: true,
        json: async () => ({ access_token: "mock-fcm-access-token", expires_in: 3600 })
      };
    }
    if (target.includes("fcm.googleapis.com/v1/projects/qiro-test-proj/messages:send")) {
      const payload = JSON.parse(init.body);
      sentPayloads.push(payload);
      if (payload.message.token === "dead-device-token") {
        return {
          ok: false,
          status: 404,
          json: async () => ({ error: { status: "NOT_FOUND", details: [{ errorCode: "UNREGISTERED" }] } })
        };
      }
      return { ok: true, json: async () => ({ name: "projects/qiro-test-proj/messages/1" }) };
    }
    throw new Error(`Unexpected fetch URL: ${target}`);
  };

  try {
    const res = await sendPushToUsers([7], {
      title: "New Lead Assigned",
      body: "Acme Corp assigned to you",
      data: { related_id: 101, related_type: "LEAD" }
    });
    assert.deepEqual(res, { configured: true, sent: 1, failed: 1, removed: 1 });
    assert.equal(sentPayloads.length, 2);
    assert.equal(sentPayloads[0].message.data.related_id, "101");
    assert.deepEqual(deletedTokens, ["dead-device-token"]);
  } finally {
    global.fetch = oldFetch;
    pool.query = oldQuery;
    clearTokenCache();
    if (oldJson === undefined) delete process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
    else process.env.FIREBASE_SERVICE_ACCOUNT_JSON = oldJson;
  }
});
