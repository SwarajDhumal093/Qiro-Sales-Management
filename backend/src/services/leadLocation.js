const clean = (v, max = 300) => typeof v === "string" ? v.trim().slice(0, max) : "";
function point(v) {
  if (!v || !["number", "string"].includes(typeof v.latitude) || !["number", "string"].includes(typeof v.longitude) || String(v.latitude).trim() === "" || String(v.longitude).trim() === "") return null;
  const latitude = Number(v.latitude), longitude = Number(v.longitude);
  return Number.isFinite(latitude) && Number.isFinite(longitude) && Math.abs(latitude) <= 90 && Math.abs(longitude) <= 180 ? { latitude, longitude } : null;
}
function extractGoogleResult(hit) {
  if (!hit) return null;
  const coords = point({
    latitude: hit.geometry?.location?.lat,
    longitude: hit.geometry?.location?.lng
  });
  if (!coords) return null;
  const components = Array.isArray(hit.address_components) ? hit.address_components : [];
  const findType = (...types) =>
    components.find((c) => types.some((t) => c.types?.includes(t)))?.long_name || "";
  const street = clean([findType("street_number"), findType("route")].filter(Boolean).join(" "), 120);
  const suburb = clean(
    findType("sublocality_level_1", "sublocality", "sublocality_level_2", "neighborhood"),
    120
  );
  const city = clean(
    findType("locality", "postal_town", "administrative_area_level_3", "administrative_area_level_2"),
    120
  );
  const state = clean(findType("administrative_area_level_1"), 120);
  const pincode = clean(findType("postal_code"), 20);
  const country = clean(findType("country"), 120);
  return {
    ...coords,
    provider: "google",
    address: clean(hit.formatted_address, 500),
    street,
    suburb,
    city,
    state,
    pincode,
    country
  };
}

async function lookupWithGoogle(path, params, googleKey) {
  try {
    const url = new URL("https://maps.googleapis.com/maps/api/geocode/json");
    if (path === "search") {
      url.searchParams.set("address", params.q);
    } else {
      url.searchParams.set("latlng", `${params.lat},${params.lon}`);
    }
    url.searchParams.set("key", googleKey);
    const response = await fetch(url, {
      signal: AbortSignal.timeout(4500),
      headers: { Accept: "application/json" }
    });
    if (!response.ok) return null;
    const data = await response.json();
    if (data.status !== "OK") {
      if (data.status !== "ZERO_RESULTS") {
        console.warn("Google Geocoding status:", data.status, data.error_message || "");
      }
      return null;
    }
    return extractGoogleResult(data.results?.[0]);
  } catch {
    return null;
  }
}

async function lookup(path, params) {
  const rawGeoapify = process.env.GEOAPIFY_API_KEY;
  const googleKey =
    process.env.GOOGLE_MAPS_API_KEY ||
    (typeof rawGeoapify === "string" && rawGeoapify.trim().startsWith("AIza") ? rawGeoapify.trim() : "");
  const geoapifyKey = googleKey && rawGeoapify?.trim() === googleKey ? "" : rawGeoapify;
  const base = process.env.LEAD_GEOCODER_URL;

  if (googleKey) {
    const googleHit = await lookupWithGoogle(path, params, googleKey);
    if (googleHit) return googleHit;
    if (!geoapifyKey && !base) return null;
  }

  const key = geoapifyKey;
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
    return { ...coords, provider: key ? "geoapify" : "nominatim", address: clean(hit.formatted || hit.display_name, 500), street: clean(a.street || a.road, 120), suburb: clean(a.suburb || a.district || a.neighbourhood, 120), city: clean(a.city || a.town || a.village || a.municipality || a.county, 120), state: clean(a.state, 120), pincode: clean(a.postcode, 20), country: clean(a.country, 120) };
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
  }
  let client = Object.values(address).some(Boolean) ? { ...address, source: "manual", verified: false } : null;
  let visitReverse = null;
  if (raw.use_visit_location === true && device) {

    visitReverse = raw.lookup === true
      ? await lookup("reverse", {
        lat: device.latitude,
        lon: device.longitude
      })
      : null;

    client = {
      address: address.address || visitReverse?.address || "",
      city: address.city || visitReverse?.city || "",
      state: address.state || visitReverse?.state || "",
      pincode: address.pincode || visitReverse?.pincode || "",
      country: address.country || visitReverse?.country || "",

      latitude: device.latitude,
      longitude: device.longitude,

      provider: visitReverse?.provider || null,
      source: "confirmed_visit",
      verified: false,

      address_resolved: Boolean(visitReverse)
    };
  } else if (raw.lookup === true && client) {
    const result = await lookup("search", { q: Object.values(address).filter(Boolean).join(", "), limit: "1" });
    if (result) client = { ...result, ...Object.fromEntries(Object.entries(address).filter(([, v]) => v)), source: "geocoded_estimate", verified: false };
  }
  // Separate, explicit consent for approximate city/state lookup (~110m 3-decimal rounding, no street/pincode retained).
  if (salesperson && body.salesperson_location.resolve_area === true) {
    const area = visitReverse || await lookup("reverse", { lat: device.latitude.toFixed(3), lon: device.longitude.toFixed(3) });
    if (area && (area.city || area.state || area.country)) {
      Object.assign(salesperson, { city: area.city, state: area.state, country: area.country, provider: area.provider, area_source: "approximate_reverse_geocode" });
    }
  }
  return { client, salesperson };
}

function formatCleanLocality(resolved) {
  if (!resolved) return "";
  const seen = new Set();
  const parts = [resolved.street, resolved.suburb, resolved.city, resolved.state, resolved.pincode, resolved.country]
    .map((p) => clean(p, 120))
    .filter((p) => {
      if (!p) return false;
      const k = p.toLowerCase();
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });
  return parts.length ? parts.join(", ") : clean(resolved.address, 500);
}

async function resolveAttendanceLocation(rawLocation) {
  const coords = point(rawLocation);
  if (!coords) return null;
  const accuracy = Number(rawLocation?.accuracy);
  const resolved = await lookup("reverse", { lat: coords.latitude, lon: coords.longitude });
  return {
    ...coords,
    accuracy: Number.isFinite(accuracy) && accuracy >= 0 ? Math.round(accuracy) : null,
    address: formatCleanLocality(resolved),
    suburb: resolved?.suburb || "",
    city: resolved?.city || "",
    state: resolved?.state || "",
    pincode: resolved?.pincode || "",
    country: resolved?.country || "",
    provider: resolved?.provider || null,
    captured_at: new Date().toISOString()
  };
}

async function lookupCityLocation(cityText, addressText = "", countryText = "") {
  const city = clean(cityText, 120);
  const addr = clean(addressText, 200);
  const country = clean(countryText, 120);
  if (!city || city.length < 2) return null;
  const searchQuery = [addr, city, country || "India"].filter(Boolean).join(", ");
  let hit = await lookup("search", { q: searchQuery, limit: "1" });
  if (!hit && addr) {
    hit = await lookup("search", { q: [city, country || "India"].filter(Boolean).join(", "), limit: "1" });
  }
  if (!hit) return null;
  if (hit.pincode) return hit;
  const rev = await lookup("reverse", { lat: hit.latitude, lon: hit.longitude });
  return {
    ...hit,
    city: hit.city || rev?.city || city,
    state: hit.state || rev?.state || "",
    pincode: rev?.pincode || "",
    country: hit.country || rev?.country || ""
  };
}

async function enrichStoredLeadLocations(lead, dbPool) {
  if (!lead) return lead;
  let updatedClient = false;
  let updatedSales = false;

  if (lead.salesperson_location && point(lead.salesperson_location) && (!lead.salesperson_location.city || !lead.salesperson_location.state)) {
    const pt = point(lead.salesperson_location);
    const area = await lookup("reverse", { lat: pt.latitude.toFixed(3), lon: pt.longitude.toFixed(3) });
    if (area && (area.city || area.state || area.country)) {
      lead.salesperson_location = {
        ...lead.salesperson_location,
        city: lead.salesperson_location.city || area.city,
        state: lead.salesperson_location.state || area.state,
        country: lead.salesperson_location.country || area.country,
        provider: area.provider,
        area_source: "approximate_reverse_geocode"
      };
      updatedSales = true;
    }
  }

  const cl = lead.client_location;
  if (cl && typeof cl === "object") {
    const clPt = point(cl);
    if (clPt && (!cl.state || !cl.pincode || cl.address_resolved === false)) {
      const rev = await lookup("reverse", { lat: clPt.latitude, lon: clPt.longitude });
      if (rev) {
        lead.client_location = {
          ...cl,
          address: cl.address || rev.address || "",
          city: cl.city || rev.city || "",
          state: cl.state || rev.state || "",
          pincode: cl.pincode || rev.pincode || "",
          country: cl.country || rev.country || "",
          provider: rev.provider || cl.provider || null,
          address_resolved: true
        };
        updatedClient = true;
      }
    } else if (!clPt && cl.city && (!cl.state || !cl.pincode)) {
      const hit = await lookupCityLocation(cl.city, cl.address || "", cl.country || "");
      if (hit) {
        lead.client_location = {
          ...cl,
          city: cl.city || hit.city || "",
          state: cl.state || hit.state || "",
          pincode: cl.pincode || hit.pincode || "",
          country: cl.country || hit.country || "",
          latitude: hit.latitude,
          longitude: hit.longitude,
          provider: hit.provider || cl.provider || null
        };
        updatedClient = true;
      }
    }
  }

  if (dbPool && lead.id && (updatedClient || updatedSales)) {
    try {
      await dbPool.query(
        `UPDATE leads
         SET client_location = COALESCE($1::jsonb, client_location),
             salesperson_location = COALESCE($2::jsonb, salesperson_location)
         WHERE id = $3`,
        [
          updatedClient ? JSON.stringify(lead.client_location) : null,
          updatedSales ? JSON.stringify(lead.salesperson_location) : null,
          lead.id
        ]
      );
    } catch { /* non-fatal cache write */ }
  }

  return lead;
}

async function enrichAttendanceRows(rows, dbPool) {
  if (!Array.isArray(rows) || rows.length === 0) return rows;
  for (const row of rows) {
    let changed = false;
    for (const col of ["check_in_location", "check_out_location"]) {
      const loc = row[col];
      if (loc && point(loc) && (!loc.address && !loc.city)) {
        const resolved = await resolveAttendanceLocation(loc);
        if (resolved && (resolved.address || resolved.city)) {
          row[col] = resolved;
          changed = true;
        }
      }
    }
    if (changed && dbPool && row.id) {
      try {
        await dbPool.query(
          `UPDATE salesperson_attendance
           SET check_in_location = $1, check_out_location = $2
           WHERE id = $3`,
          [
            row.check_in_location ? JSON.stringify(row.check_in_location) : null,
            row.check_out_location ? JSON.stringify(row.check_out_location) : null,
            row.id
          ]
        );
      } catch { /* non-fatal */ }
    }
  }
  return rows;
}

module.exports = {
  prepareLeadLocations,
  point,
  resolveAttendanceLocation,
  lookupCityLocation,
  enrichStoredLeadLocations,
  enrichAttendanceRows
};
