import { useRef, useState, useEffect } from "react";
import { MapPin, LocateFixed } from "lucide-react";
import { Field, Input } from "./form";

const keys = ["address", "city", "state", "pincode", "country"];

const initial = (value) =>
  Object.fromEntries(keys.map(k => [k, value?.[k] || ""]));

export function LeadLocationFields({
  value,
  employee = false,
  edit = false
}) {
  const [address, setAddress] = useState(() => initial(value));
  const [device, setDevice] = useState(null);
  const [visit, setVisit] = useState(false);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [dirty, setDirty] = useState(false);

  const request = useRef(0);

  const lookup = true;

  useEffect(() => {
    return () => {
      request.current++;
    };
  }, []);

  const capture = () => {
    if (!navigator.geolocation) {
      setMessage("Location is not available on this device.");
      return;
    }

    const id = ++request.current;

    setBusy(true);
    setMessage("Detecting location…");
    setDevice(null);
    setVisit(false);

    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        if (id !== request.current) return;

        setDevice({
          latitude: coords.latitude,
          longitude: coords.longitude,
          accuracy: coords.accuracy,
          consent: true,
          resolve_area: true
        });

        setMessage("Location captured successfully.");
        setBusy(false);
      },

      () => {
        if (id !== request.current) return;

        setMessage(
          "Location unavailable or permission denied. You can still save the lead."
        );

        setBusy(false);
      },

      {
        enableHighAccuracy: true,
        timeout: 15000,
        maximumAge: 0
      }
    );
  };

  const clear = () => {
    request.current++;

    setDevice(null);
    setVisit(false);
    setBusy(false);
    setMessage("Location not included.");
  };

  return (
    <section className="sm:col-span-2 rounded-xl border border-border bg-muted/20 p-4 space-y-3">

      {/* Client location */}

      <h3 className="flex items-center gap-2 text-sm font-bold">
        <MapPin className="size-4 text-primary" />
        Client location
      </h3>

      <div className="grid gap-3 sm:grid-cols-2">

        {keys.map(k => (
          <Field
            key={k}
            label={{
              address: "Business address",
              city: "City",
              state: "State",
              pincode: "PIN / postal code",
              country: "Country"
            }[k]}
            className={
              k === "address" ? "sm:col-span-2" : undefined
            }
          >
            <Input
              value={address[k]}
              maxLength={k === "address" ? 500 : 120}
              onChange={e => {
                setAddress({
                  ...address,
                  [k]: e.target.value
                });

                setDirty(true);
              }}
            />
          </Field>
        ))}

      </div>

      <p className="text-xs text-muted-foreground">
        Business location details are automatically resolved
        using Geoapify when the lead is saved.
      </p>

      {(!edit || dirty) && (
        <input
          type="hidden"
          name="client_location"
          value={JSON.stringify({
            ...address,
            lookup,
            use_visit_location: visit
          })}
        />
      )}

      {/* Salesperson location */}

      {employee && !edit && (
        <div className="space-y-2 border-t border-border pt-3">

          <h3 className="flex items-center gap-2 text-sm font-bold">
            <LocateFixed className="size-4 text-primary" />
            Salesperson location
          </h3>

          <p className="text-xs text-muted-foreground">
            Capture your location for this lead only.
            Approximate coordinates are also shared with
            Geoapify to identify your city and state.
            You and authorized admins can view this record.
            No background tracking.
          </p>

          <div className="flex flex-wrap gap-2">

            <button
              type="button"
              disabled={busy}
              onClick={capture}
              className="rounded-lg bg-primary px-3 py-2 text-xs font-semibold text-primary-foreground disabled:opacity-50"
            >
              {busy
                ? "Detecting…"
                : device
                  ? "Capture again"
                  : "Capture current location"}
            </button>

            {(device || busy) && (
              <button
                type="button"
                onClick={clear}
                className="rounded-lg border border-border px-3 py-2 text-xs font-semibold"
              >
                Remove location
              </button>
            )}

          </div>

          {message && (
            <p
              role="status"
              className="text-xs text-muted-foreground"
            >
              {message}
            </p>
          )}

          {device && (
            <>
              <input
                type="hidden"
                name="salesperson_location"
                value={JSON.stringify(device)}
              />

              <label className="flex items-start gap-2 text-xs">

                <input
                  type="checkbox"
                  checked={visit}
                  onChange={e => setVisit(e.target.checked)}
                />

                I confirm that I am at the client's business
                and authorize business address lookup using
                this location.

              </label>
            </>
          )}

        </div>
      )}

    </section>
  );
}

export function readLocationFields(fd, body) {
  for (const key of [
    "client_location",
    "salesperson_location"
  ]) {
    if (fd.has(key)) {
      body[key] = JSON.parse(fd.get(key));
    }
  }

  return body;
}

/* Location display cards */

function LocationRecord({
  value,
  title,
  personal = false
}) {
  const coords =
    value &&
    Number.isFinite(value.latitude) &&
    Number.isFinite(value.longitude);

  const address = personal
    ? [
        value?.city,
        value?.state,
        value?.country
      ].filter(Boolean).join(", ")
    : value?.address ||
      [
        value?.city,
        value?.state,
        value?.pincode,
        value?.country
      ].filter(Boolean).join(", ");

  return (
    <div className="rounded-lg border border-border p-3 text-sm space-y-2">

      <p className="font-semibold">
        {title}
      </p>

      {!value ? (
        <p className="text-muted-foreground">
          Location not recorded
        </p>
      ) : (
        <>
          {address && (
            <p className="break-words">
              {address}
            </p>
          )}

          {coords && (
            <p className="text-xs tabular-nums text-muted-foreground">
              {value.latitude.toFixed(5)},{" "}
              {value.longitude.toFixed(5)}
            </p>
          )}

          {!address && (
            <p className="text-xs text-muted-foreground">
              {personal
                ? "City and state not resolved"
                : "Business address not resolved"}
            </p>
          )}

          {!personal && coords && (
            <a
              className="text-xs font-semibold text-primary underline"
              href={`https://www.openstreetmap.org/?mlat=${value.latitude}&mlon=${value.longitude}#map=16/${value.latitude}/${value.longitude}`}
              target="_blank"
              rel="noopener noreferrer"
            >
              View client on map
            </a>
          )}

          {value.provider === "geoapify" && (
            <p className="text-[10px] text-muted-foreground">

              <a
                href="https://www.geoapify.com/"
                target="_blank"
                rel="noopener noreferrer"
              >
                Geoapify
              </a>

              {" · "}

              <a
                href="https://www.openstreetmap.org/copyright"
                target="_blank"
                rel="noopener noreferrer"
              >
                OpenStreetMap
              </a>

            </p>
          )}
        </>
      )}

    </div>
  );
}

/* Export location summary */

export function LeadLocationSummary({ lead }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">

      <LocationRecord
        title="Client location"
        value={lead.client_location}
      />

      <LocationRecord
        title="Salesperson location at creation"
        value={lead.salesperson_location}
        personal
      />

    </div>
  );
}