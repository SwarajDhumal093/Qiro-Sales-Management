// Session-scoped opt-in. No coordinates are cached or collected in the background.
const key = "qiro.lead-location-consent";
export function clearLeadLocationConsent() {
  try { sessionStorage.removeItem(key); } catch { /* unavailable storage */ }
}
export function canCaptureLeadLocation(user) {
  if (!user || !["SALES_PERSON","SALES_MANAGER"].includes(String(user.role).toUpperCase())) return false;
  try { return sessionStorage.getItem(key) === String(user.id); } catch { return false; }
}
function readPosition(timeout) {
  return new Promise(resolve => {
    if (!navigator.geolocation) return resolve(null);
    navigator.geolocation.getCurrentPosition(
      p => resolve({latitude:p.coords.latitude,longitude:p.coords.longitude,accuracy:p.coords.accuracy}),
      () => resolve(null),
      {enableHighAccuracy:true,timeout,maximumAge:0}
    );
  });
}
export async function enableLeadLocationAtLogin(user, optedIn) {
  clearLeadLocationConsent();
  if (!optedIn || !user || !["SALES_PERSON","SALES_MANAGER"].includes(String(user.role).toUpperCase())) return;
  try {
    // Permission is requested here only; this login reading is discarded.
    const reading = await readPosition(12000);
    if (reading) sessionStorage.setItem(key,String(user.id));
  } catch { /* permission denied or browser unsupported; login succeeds */ }
}
export async function captureLeadOnSave(user) {
  if (!canCaptureLeadLocation(user)) return null;
  try {
    // Do not trigger a fresh browser prompt during lead creation.
    if (!navigator.permissions || (await navigator.permissions.query({name:"geolocation"})).state !== "granted") return null;
    const reading = await readPosition(8000);
    return reading ? {...reading,consent:true,resolve_area:true} : null;
  } catch { return null; }
}
