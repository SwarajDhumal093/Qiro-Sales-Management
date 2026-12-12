const clean = (v, max = 300) => typeof v === "string" ? v.trim().slice(0, max) : "";
function point(v) {
  if (!v || !["number", "string"].includes(typeof v.latitude) || !["number", "string"].includes(typeof v.longitude) || String(v.latitude).trim() === "" || String(v.longitude).trim() === "") return null;
  const latitude = Number(v.latitude), longitude = Number(v.longitude);
  return Number.isFinite(latitude) && Number.isFinite(longitude) && Math.abs(latitude) <= 90 && Math.abs(longitude) <= 180 ? { latitude, longitude } : null;
}
async function lookup(path, params) {
  const key = process.env.GEOAPIFY_API_KEY;
  const base = process.env.LEAD_GEOCODER_URL;
  if (!key && !base) return null;
  try {
    const url = key ? new URL("https://api.geoapify.com/v1/geocode/" + path) : new URL(base.replace(/\/$/, "") + "/" + path);
    if (url.protocol !== "https:" && !["localhost", "127.0.0.1"].includes(url.hostname)) return null;
    const query = key ? { ...(path === "search" ? { text: params.q, limit: "1" } : { lat: params.lat, lon: params.lon }), format: "json", apiKey: key } : { format: "jsonv2", addressdetails: "1", ...params };
    for (const [k, v] of Object.entries(query)) url.searchParams.set(k, v);
    const response = await fetch(url, { signal: AbortSignal.timeout(4500), headers: { "User-Agent": "QiroCRM/1.0", Accept: "application/json" } });
    if (!response.ok) return null;
    const data = await response.json();
    const hit = key ? data.results?.[0] : Array.isArray(data) ? data[0] : data;
    if (!hit || hit.error) return null;
    const coords = point({ latitude: hit.lat, longitude: hit.lon });
    if (!coords) return null;
    const a = key ? hit : hit.address || {};
    return { ...coords, provider: key ? "geoapify" : "nominatim", address: clean(hit.formatted || hit.display_name, 500), city: clean(a.city || a.town || a.village || a.municipality || a.county, 120), state: clean(a.state, 120), pincode: clean(a.postcode, 20), country: clean(a.country, 120) };
  } catch { return null; }
}
async function prepareLeadLocations(body, user) {
  const raw = body.client_location && typeof body.client_location === "object" ? body.client_location : {};
  const address = { address: clean(raw.address, 500), city: clean(raw.city, 120), state: clean(raw.state, 120), pincode: clean(raw.pincode, 20), country: clean(raw.country, 120) };
  const employee = ["SALES_PERSON", "SALES_MANAGER"].includes(String(user.role).toUpperCase());
  const device = employee && body.salesperson_location?.consent === true ? point(body.salesperson_location) : null;
  let salesperson = null;
  if (device) {
    const accuracy = Number(body.salesperson_location.accuracy);
    salesperson = { ...device, accuracy: Number.isFinite(accuracy) && accuracy >= 0 ? accuracy : null, captured_by: user.id, captured_at: new Date().toISOString(), source: "device_reported" };
    // Separate, explicit consent for approximate city/state lookup.
    if (body.salesperson_location.resolve_area === true) {
      const area = await lookup("reverse", { lat: device.latitude.toFixed(2), lon: device.longitude.toFixed(2) });
      if (area && (area.city || area.state || area.country)) {
        Object.assign(salesperson, { city: area.city, state: area.state, country: area.country, provider: area.provider, area_source: "approximate_reverse_geocode" });
      }
    }
  }
  let client = Object.values(address).some(Boolean) ? { ...address, source: "manual", verified: false } : null;
  if (raw.use_visit_location === true && device) {

    const reverse = raw.lookup === true
      ? await lookup("reverse", {
        lat: device.latitude,
        lon: device.longitude
      })
      : null;

    client = {
      address: address.address || reverse?.address || "",
      city: address.city || reverse?.city || "",
      state: address.state || reverse?.state || "",
      pincode: address.pincode || reverse?.pincode || "",
      country: address.country || reverse?.country || "",

      latitude: device.latitude,
      longitude: device.longitude,

      provider: reverse?.provider || null,
      source: "confirmed_visit",
      verified: false,

      address_resolved: Boolean(reverse)
    };
  } else if (raw.lookup === true && client) {
    const result = await lookup("search", { q: Object.values(address).filter(Boolean).join(", "), limit: "1" });
    if (result) client = { ...result, ...Object.fromEntries(Object.entries(address).filter(([, v]) => v)), source: "geocoded_estimate", verified: false };
  }
  return { client, salesperson };
}
module.exports = { prepareLeadLocations, point };
