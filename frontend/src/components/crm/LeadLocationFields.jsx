import { useState } from "react";
import { MapPin } from "lucide-react";
import { Field, Input } from "./form";
import { canCaptureLeadLocation } from "../../lib/leadLocationConsent";

const keys = ["address","city","state","pincode","country"];
const initial = value => Object.fromEntries(keys.map(k => [k,value?.[k] || ""]));

export function LeadLocationFields({ value, employee = false, edit = false, currentUser }) {
  const [address,setAddress] = useState(() => initial(value));
  const [visit,setVisit] = useState(false);
  const [dirty,setDirty] = useState(false);
  const enabled = employee && !edit && canCaptureLeadLocation(currentUser);
  return <section className="sm:col-span-2 rounded-xl border border-border bg-muted/20 p-4 space-y-3">
    <h3 className="flex items-center gap-2 text-sm font-bold"><MapPin className="size-4 text-primary"/> Client location</h3>
    <div className="grid gap-3 sm:grid-cols-2">
      {keys.map(k => <Field key={k} label={{address:"Business address",city:"City",state:"State",pincode:"PIN / postal code",country:"Country"}[k]} className={k==="address"?"sm:col-span-2":undefined}>
        <Input value={address[k]} maxLength={k==="address"?500:120} onChange={e=>{setAddress({...address,[k]:e.target.value});setDirty(true);}}/>
      </Field>)}
    </div>
    <p className="text-xs text-muted-foreground">Business addresses are resolved using Geoapify when saved.</p>
    {(!edit || dirty) && <input type="hidden" name="client_location" value={JSON.stringify({...address,lookup:true,use_visit_location:enabled&&visit})}/>}
    {enabled && <label className="flex items-start gap-2 text-xs">
      <input type="checkbox" checked={visit} onChange={e=>setVisit(e.target.checked)}/>
      I confirm I am at the client's business and authorize address lookup using the captured business coordinates.
    </label>}
  </section>;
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
      {coords && <><p className="text-xs tabular-nums">{value.latitude.toFixed(5)}, {value.longitude.toFixed(5)}</p>
        {!personal && <a className="text-xs font-semibold text-primary underline" href={`https://www.openstreetmap.org/?mlat=${value.latitude}&mlon=${value.longitude}#map=16/${value.latitude}/${value.longitude}`} target="_blank" rel="noopener noreferrer">View client on map</a>}</>}
    </>}
  </div>;
}
export function LeadLocationSummary({lead}) {
  return <div className="grid gap-3 sm:grid-cols-2"><LocationRecord title="Client location" value={lead.client_location}/><LocationRecord title="Salesperson location at creation" value={lead.salesperson_location} personal/></div>;
}