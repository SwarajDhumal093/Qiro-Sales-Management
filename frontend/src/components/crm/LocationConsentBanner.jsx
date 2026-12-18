import { useCallback, useEffect, useState } from "react";
import { MapPin, X } from "lucide-react";
import { useAuth } from "../../lib/auth";
import { LoadingDots } from "./ui-bits";
import {
  LOCATION_CONSENT_EVENT,
  allowLocationFromSignInBanner,
  declineLocationFromSignInBanner,
  shouldShowSignInLocationBanner
} from "../../lib/leadLocationConsent";

/** Non-blocking Sign-In location prompt that preserves browser prompting at Check In if declined. */
export function LocationConsentBanner() {
  const { user } = useAuth();
  const [visible, setVisible] = useState(false);
  const [permissionState, setPermissionState] = useState("prompt");
  const [busy, setBusy] = useState(false);
  const [statusError, setStatusError] = useState("");

  const sync = useCallback(async () => {
    const res = await shouldShowSignInLocationBanner(user);
    setVisible(Boolean(res?.show));
    if (res?.permissionState) setPermissionState(res.permissionState);
  }, [user]);

  useEffect(() => {
    sync();
    window.addEventListener(LOCATION_CONSENT_EVENT, sync);
    return () => window.removeEventListener(LOCATION_CONSENT_EVENT, sync);
  }, [sync]);

  if (!visible) return null;

  const onAllow = async () => {
    setBusy(true);
    setStatusError("");
    try {
      const res = await allowLocationFromSignInBanner(user);
      if (res.ok) {
        setVisible(false);
      } else {
        setPermissionState(res.status);
        setStatusError(
          res.status === "denied"
            ? "Location is blocked in browser settings. Click the tune/lock icon in your address bar, allow Location, and try again."
            : "Could not read your device location. Turn on Location / Precise Location and try again."
        );
      }
    } finally {
      setBusy(false);
    }
  };

  const onNeverAllow = () => {
    declineLocationFromSignInBanner(user);
    setVisible(false);
  };

  return (
    <div className="panel flex flex-wrap items-center gap-3 border-[#18476C]/25 bg-[#18476C]/[0.04] px-4 py-3">
      <span className="grid size-8 shrink-0 place-items-center rounded-xl bg-[#18476C]/12 text-[#18476C]">
        <MapPin className="size-4" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-bold text-[#0F172A]">
          Allow location access for check-in and visits?
        </p>
        <p className="text-xs text-muted-foreground">
          {statusError ||
            (permissionState === "denied"
              ? "Location is blocked in your browser settings. Enable Location in the address bar, then click Allow location."
              : "You can allow now, or click Never allow and you will be prompted again when you Check In.")}
        </p>
      </div>
      <div className="ml-auto flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={onAllow}
          disabled={busy}
          className="brand-surface inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold text-white disabled:opacity-60"
        >
          {busy ? <LoadingDots label="Checking" size="sm" tone="light" /> : "Allow location"}
        </button>
        <button
          type="button"
          onClick={onNeverAllow}
          disabled={busy}
          className="inline-flex h-8 items-center rounded-lg border border-border bg-white px-3 text-xs font-semibold text-foreground transition-colors hover:bg-muted disabled:opacity-60"
        >
          Never allow
        </button>
        <button
          type="button"
          onClick={onNeverAllow}
          disabled={busy}
          aria-label="Dismiss location prompt"
          className="grid size-8 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        >
          <X className="size-4" />
        </button>
      </div>
    </div>
  );
}
