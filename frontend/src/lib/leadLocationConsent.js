// Session-scoped opt-in. No coordinates are cached or collected in the background.
const locationRoles = ["SALES_PERSON", "SALES_MANAGER"];
const key = "qiro.lead-location-consent";
const dismissKey = "qiro.lead-location-prompt-dismissed";
export const LOCATION_CONSENT_EVENT = "qiro:location-consent-changed";

function notifyConsentChange() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(LOCATION_CONSENT_EVENT));
  }
}

function isLocationRole(user) {
  return Boolean(user && locationRoles.includes(String(user.role).toUpperCase()));
}

export function clearLeadLocationConsent() {
  try {
    sessionStorage.removeItem(key);
    sessionStorage.removeItem(dismissKey);
  } catch { /* unavailable storage */ }
  notifyConsentChange();
}

function grantLeadLocationConsent(user) {
  if (!isLocationRole(user)) return;
  try {
    sessionStorage.setItem(key, String(user.id));
    sessionStorage.removeItem(dismissKey);
  } catch { /* unavailable storage */ }
  notifyConsentChange();
}

export function canCaptureLeadLocation(user) {
  if (!isLocationRole(user)) return false;
  try { return sessionStorage.getItem(key) === String(user.id); } catch { return false; }
}

export async function getGeolocationPermissionState() {
  if (typeof navigator === "undefined" || !navigator.geolocation) return "unsupported";
  try {
    if (!navigator.permissions?.query) return "unknown";
    const status = await navigator.permissions.query({ name: "geolocation" });
    return status?.state || "unknown";
  } catch {
    return "unknown";
  }
}

export function getNetworkConnectionType() {
  if (typeof navigator === "undefined") return "";
  const conn = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
  return String(conn?.type || "").toLowerCase();
}

function readPosition(timeout) {
  return new Promise((resolve) => {
    if (!navigator.geolocation) return resolve(null);
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({ latitude: p.coords.latitude, longitude: p.coords.longitude, accuracy: p.coords.accuracy }),
      () => resolve(null),
      { enableHighAccuracy: true, timeout, maximumAge: 0 }
    );
  });
}

function readBestPositionDetailed(maxWaitMs = 8000, desiredAccuracyM = 45) {
  return new Promise((resolve) => {
    if (!navigator.geolocation) return resolve({ reading: null, errorCode: null });
    let best = null;
    let lastErrorCode = null;
    let settled = false;
    let watchId = null;
    let settleTimer = null;

    const finish = () => {
      if (settled) return;
      settled = true;
      if (watchId !== null) navigator.geolocation.clearWatch(watchId);
      clearTimeout(settleTimer);
      clearTimeout(hardTimer);
      resolve({ reading: best, errorCode: best ? null : lastErrorCode });
    };

    const hardTimer = setTimeout(finish, maxWaitMs);

    try {
      watchId = navigator.geolocation.watchPosition(
        (pos) => {
          const reading = {
            latitude: pos.coords.latitude,
            longitude: pos.coords.longitude,
            accuracy: pos.coords.accuracy
          };
          if (!best || (Number.isFinite(reading.accuracy) && reading.accuracy < (best.accuracy ?? Infinity))) {
            best = reading;
          }
          if (Number.isFinite(reading.accuracy) && reading.accuracy <= desiredAccuracyM) {
            finish();
          } else if (!settleTimer) {
            // Wait up to 4.5s after an initial coarse reading so GPS/personal Wi-Fi can refine
            settleTimer = setTimeout(finish, 4500);
          }
        },
        (err) => {
          lastErrorCode = err?.code ?? null;
          finish();
        },
        { enableHighAccuracy: true, timeout: maxWaitMs, maximumAge: 0 }
      );
    } catch {
      readPosition(maxWaitMs).then((r) => resolve({ reading: r, errorCode: r ? null : 2 }));
    }
  });
}

async function readBestPosition(maxWaitMs = 8000, desiredAccuracyM = 45) {
  const { reading } = await readBestPositionDetailed(maxWaitMs, desiredAccuracyM);
  return reading;
}

export async function enableLeadLocationAtLogin(user, optedIn) {
  clearLeadLocationConsent();
  if (!optedIn || !isLocationRole(user)) return;
  try {
    // Only pre-enable silently if browser location is already granted.
    // Leaving "prompt" untouched prevents a Sign-In "Never allow" from permanently blocking Check-In's native browser prompt.
    const state = await getGeolocationPermissionState();
    if (state === "granted") {
      grantLeadLocationConsent(user);
    }
  } catch { /* permission check unavailable; banner/check-in handles prompting */ }
}

export async function shouldShowSignInLocationBanner(user) {
  if (!isLocationRole(user) || canCaptureLeadLocation(user)) return { show: false, permissionState: "granted" };
  try {
    if (sessionStorage.getItem(dismissKey) === String(user.id)) {
      return { show: false, permissionState: "dismissed" };
    }
  } catch { /* storage unavailable */ }
  const permissionState = await getGeolocationPermissionState();
  if (permissionState === "unsupported") return { show: false, permissionState };
  if (permissionState === "granted") {
    grantLeadLocationConsent(user);
    return { show: false, permissionState };
  }
  return { show: true, permissionState };
}

export async function allowLocationFromSignInBanner(user) {
  if (!isLocationRole(user)) return { ok: false, status: "unsupported" };
  const permissionState = await getGeolocationPermissionState();
  if (permissionState === "unsupported") return { ok: false, status: "unsupported" };
  try {
    const { reading, errorCode } = await readBestPositionDetailed(8000, 45);
    if (reading) {
      grantLeadLocationConsent(user);
      return { ok: true, status: "ok" };
    }
    if (errorCode === 1 || permissionState === "denied") return { ok: false, status: "denied" };
    if (errorCode === 3) return { ok: false, status: "timeout" };
    return { ok: false, status: "unavailable" };
  } catch {
    return { ok: false, status: permissionState === "denied" ? "denied" : "unavailable" };
  }
}

export function declineLocationFromSignInBanner(user) {
  if (!isLocationRole(user)) return;
  try {
    sessionStorage.removeItem(key);
    sessionStorage.setItem(dismissKey, String(user.id));
  } catch { /* unavailable storage */ }
  notifyConsentChange();
}

export async function captureLeadOnSave(user) {
  if (!canCaptureLeadLocation(user)) return null;
  try {
    // Do not trigger a fresh browser prompt during lead creation.
    if (!navigator.permissions || (await navigator.permissions.query({ name: "geolocation" })).state !== "granted") return null;
    const reading = await readBestPosition(6000, 45);
    return reading ? { ...reading, consent: true, resolve_area: true } : null;
  } catch { return null; }
}

export async function requestAttendanceLocation(user) {
  const permissionState = await getGeolocationPermissionState();
  if (permissionState === "unsupported") {
    return { status: "unsupported", location: null };
  }
  try {
    // Always invoke geolocation inside the user click so browsers prompt when "Ask/prompt"
    // or resolve immediately if the user just changed site permission in the address bar.
    const { reading, errorCode } = await readBestPositionDetailed(8000, 45);
    if (reading) {
      grantLeadLocationConsent(user);
      return { status: "ok", location: reading };
    }
    if (errorCode === 1 || permissionState === "denied") return { status: "denied", location: null };
    if (errorCode === 3) return { status: "timeout", location: null };
    return { status: "unavailable", location: null };
  } catch {
    return { status: permissionState === "denied" ? "denied" : "unavailable", location: null };
  }
}

export async function captureAttendanceLocation() {
  try {
    const reading = await readBestPosition(8000, 45);
    return reading || null;
  } catch { return null; }
}
