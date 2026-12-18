import { useCallback, useEffect, useRef, useState } from "react";
import { MapPin } from "lucide-react";
import { Field, Input } from "./form";
import { LoadingDots } from "./ui-bits";
import { api } from "../../lib/api";
import { canCaptureLeadLocation } from "../../lib/leadLocationConsent";

const keys = ["address","city","state","pincode","country"];
const initial = value => Object.fromEntries(keys.map(k => [k,value?.[k] || ""]));

export function LeadLocationFields({ value, employee = false, edit = false, currentUser }) {
  const [address,setAddress] = useState(() => initial(value));
  const [visit,setVisit] = useState(false);
  const [dirty,setDirty] = useState(false);
  const [lookingUp, setLookingUp] = useState(false);
  const lastResolvedCityRef = useRef(String(value?.city || "").trim().toLowerCase());
  const requestIdRef = useRef(0);
  const enabled = employee && !edit && canCaptureLeadLocation(currentUser);

  const resolveCityDetails = useCallback(async (cityValue, addressValue = "") => {
    const trimmed = String(cityValue || "").trim();
    const trimmedAddr = String(addressValue || "").trim();
    if (trimmed.length < 2) return;
    const cacheKey = `${trimmedAddr.toLowerCase()}|${trimmed.toLowerCase()}`;
    if (cacheKey === lastResolvedCityRef.current) return;

    const reqId = ++requestIdRef.current;
    setLookingUp(true);
    try {
      const params = new URLSearchParams({ city: trimmed });
      if (trimmedAddr.length >= 2) params.set("address", trimmedAddr);
      const res = await api.get(`/leads/location-lookup?${params}`);
      const hit = res?.data;
      if (reqId !== requestIdRef.current || !hit) return;
      lastResolvedCityRef.current = cacheKey;
      setAddress((prev) => {
        if (String(prev.city || "").trim().toLowerCase() !== trimmed.toLowerCase()) return prev;
        return {
          ...prev,
          state: hit.state || prev.state,
          pincode: hit.pincode || prev.pincode,
          country: hit.country || prev.country
        };
      });
      setDirty(true);
    } catch {
      /* manual fields remain editable if lookup fails */
    } finally {
      if (reqId === requestIdRef.current) setLookingUp(false);
    }
  }, []);

  useEffect(() => {
    if (!dirty) return undefined;
    const trimmed = String(address.city || "").trim();
    const trimmedAddr = String(address.address || "").trim();
    const cacheKey = `${trimmedAddr.toLowerCase()}|${trimmed.toLowerCase()}`;
    if (trimmed.length < 2 || cacheKey === lastResolvedCityRef.current) return undefined;
    const timer = setTimeout(() => {
      resolveCityDetails(trimmed, trimmedAddr);
    }, 550);
    return () => clearTimeout(timer);
  }, [address.city, address.address, dirty, resolveCityDetails]);

  return <section className="sm:col-span-2 rounded-xl border border-border bg-muted/20 p-4 space-y-3">
    <div className="flex items-center justify-between gap-2">
      <h3 className="flex items-center gap-2 text-sm font-bold"><MapPin className="size-4 text-primary"/> Client location</h3>
      {lookingUp && <LoadingDots label="Fetching state & PIN" size="sm" className="text-xs text-muted-foreground" />}
    </div>
    <div className="grid gap-3 sm:grid-cols-2">
      {keys.map(k => <Field key={k} label={{address:"Business address",city:"City",state:"State",pincode:"PIN / postal code",country:"Country"}[k]} className={k==="address"?"sm:col-span-2":undefined}>
        <Input
          value={address[k]}
          maxLength={k==="address"?500:120}
          onChange={e=>{setAddress({...address,[k]:e.target.value});setDirty(true);}}
          onBlur={k === "city" || k === "address" ? () => { if (dirty && String(address.city || "").trim().length >= 2) resolveCityDetails(address.city, address.address); } : undefined}
        />
      </Field>)}
    </div>
    <p className="text-xs text-muted-foreground">Enter a city to auto-fill state, PIN code, and country automatically, or enter full details manually.</p>
    {(!edit || dirty) && <input type="hidden" name="client_location" value={JSON.stringify({...address,lookup:true,use_visit_location:enabled&&visit})}/>}
    {enabled && <label className="flex items-start gap-2 text-xs">
      <input type="checkbox" checked={visit} onChange={e=>setVisit(e.target.checked)}/>
      I confirm I am at the client's business and authorize address lookup using the captured business coordinates.
    </label>}
  </section>;
}

export function AttendanceLocation({ location, compact = false }) {
  if (!location || (!location.address && !location.city && !Number.isFinite(Number(location.latitude)))) {
    return <span className="text-xs text-muted-foreground">—</span>;
  }
  const shortLabel = [location.suburb, location.city, location.state].filter(Boolean).join(", ") || location.address || "Location recorded";
  const fullLabel = location.address || [location.city, location.state, location.pincode, location.country].filter(Boolean).join(", ");
  return (
    <div className={compact ? "mt-1 flex items-center gap-1 text-[11px] text-muted-foreground" : "text-xs"} title={fullLabel || undefined}>
      <span className="inline-flex items-center gap-1 text-foreground/85">
        <MapPin className="size-3 shrink-0 text-[#18476C]" aria-hidden="true" />
        <span className={compact ? "max-w-[190px] truncate" : "max-w-[260px] break-words"}>{compact ? shortLabel : (fullLabel || shortLabel)}</span>
      </span>
    </div>
  );
}

export function readLocationFields(fd,body) {
  for (const key of ["client_location","salesperson_location"]) {
    if (fd.has(key)) body[key] = JSON.parse(fd.get(key));
  }
  return body;
}

function LocationRecord({value, title, personal=false}) {
  const coords = value && Number.isFinite(value.latitude) && Number.isFinite(value.longitude);
  return <div className="rounded-lg border border-border p-3 text-sm space-y-2">
    <p className="font-semibold">{title}</p>
    {!value ? <p className="text-muted-foreground">Not recorded</p> : <>
      <p className="break-words">{(personal ? [value.city,value.state,value.country].filter(Boolean).join(", ") : value.address || [value.city,value.state,value.pincode,value.country].filter(Boolean).join(", ")) || (personal ? "City/state not resolved" : "Address not provided")}</p>
      {value.provider==="geoapify" && <p className="text-xs text-muted-foreground">Geocoding by <a href="https://www.geoapify.com/" target="_blank" rel="noopener noreferrer" className="underline">Geoapify</a> · <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer" className="underline">OpenStreetMap contributors</a></p>}
      {value.provider==="google" && <p className="text-xs text-muted-foreground">Geocoding by Google Maps</p>}
      {coords && <><p className="text-xs tabular-nums">{value.latitude.toFixed(5)}, {value.longitude.toFixed(5)}</p>
        {!personal && <a className="text-xs font-semibold text-primary underline" href={`https://www.openstreetmap.org/?mlat=${value.latitude}&mlon=${value.longitude}#map=16/${value.latitude}/${value.longitude}`} target="_blank" rel="noopener noreferrer">View client on map</a>}</>}
    </>}
  </div>;
}
export function LeadLocationSummary({lead}) {
  return <div className="grid gap-3 sm:grid-cols-2"><LocationRecord title="Client location" value={lead.client_location}/><LocationRecord title="Salesperson location at creation" value={lead.salesperson_location} personal/></div>;
}