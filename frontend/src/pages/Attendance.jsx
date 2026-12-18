import { useEffect, useState } from "react";
import { Link, Navigate } from "react-router-dom";
import { LogIn, LogOut, MapPin, RefreshCw, ShieldAlert } from "lucide-react";
import { api } from "../lib/api";
import { useAuth } from "../lib/auth";
import { useUsers } from "../lib/crm-store";
import { SalespersonFilter } from "../components/crm/SalespersonFilter";
import { AppShell, GhostButton, TableShell, Th, Td } from "../components/crm/AppShell";
import { Modal } from "../components/crm/form";
import { Panel, Chip, LoadingDots } from "../components/crm/ui-bits";
import { AttendanceLocation } from "../components/crm/LeadLocationFields";
import {
  captureAttendanceLocation,
  getNetworkConnectionType,
  requestAttendanceLocation
} from "../lib/leadLocationConsent";
import "./attendance.css";
import AdminAttendance from "./AdminAttendance";

const day = value => new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(value));
export const todayIST = () => day(new Date());
const fmt = value => value ? new Date(value).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" }) : "—";
const duration = row => { if (!row.checked_out_at) return "In progress"; const mins = Math.max(0, Math.floor((new Date(row.checked_out_at) - new Date(row.checked_in_at)) / 60000)); return `${Math.floor(mins / 60)}h ${mins % 60}m`; };

export function AttendanceControls({ onChanged, refreshVersion = 0 }) {
  const { user } = useAuth();
  const [active, setActive] = useState(null), [busy, setBusy] = useState(true), [error, setError] = useState(""), [ready, setReady] = useState(false);
  const [locationPrompt, setLocationPrompt] = useState(null);
  const [retryingLocation, setRetryingLocation] = useState(false);

  const load = async () => { const result = await api.get("/attendance"); setActive(result.data.find(row => !row.checked_out_at) || null); setReady(true); };
  useEffect(() => { load().catch(e => setError(e.message)).finally(() => setBusy(false)); }, [refreshVersion]);

  const submitCheckIn = async (location) => {
    await api.post("/attendance/check-in", { location });
    onChanged?.();
    await load();
  };

  const act = async (action) => {
    setBusy(true);
    setError("");
    try {
      if (action === "check-in") {
        const result = await requestAttendanceLocation(user);
        if (result.status !== "ok") {
          setLocationPrompt({
            status: result.status,
            retryError: "",
            networkType: getNetworkConnectionType()
          });
          return;
        }
        await submitCheckIn(result.location);
      } else {
        const location = await captureAttendanceLocation();
        await api.post("/attendance/check-out", { location });
        onChanged?.();
        await load();
      }
    } catch (e) {
      setError(e.message);
      try { await load(); } catch { setReady(false); }
    } finally {
      setBusy(false);
    }
  };

  const retryLocationAndCheckIn = async () => {
    setRetryingLocation(true);
    setError("");
    try {
      const result = await requestAttendanceLocation(user);
      if (result.status === "ok") {
        setLocationPrompt(null);
        await submitCheckIn(result.location);
      } else {
        setLocationPrompt({
          status: result.status,
          networkType: getNetworkConnectionType(),
          retryError:
            result.status === "denied"
              ? "Location access is still blocked in your browser. Set Location to Allow in the address bar site settings, then try again."
              : "Device Location is still off or unavailable. Turn on Precise Location / connect to your personal Wi-Fi network, then try again."
        });
      }
    } catch (e) {
      setLocationPrompt(null);
      setError(e.message);
      try { await load(); } catch { setReady(false); }
    } finally {
      setRetryingLocation(false);
    }
  };

  return <div className="attendance-toolbar">
    <button type="button"
      className={`attendance-button attendance-toggle ${active ? "attendance-out" : "attendance-in"}`}
      disabled={busy || !ready}
      aria-busy={busy}
      onClick={() => act(active ? "check-out" : "check-in")}>
      {active ? <LogOut size={16} /> : <LogIn size={16} />}
      {busy ? <LoadingDots label="Saving" size="sm" tone="muted" /> : !ready ? "Attendance unavailable" : active ? "Check Out" : "Check In"}
    </button>

    {error && <span role="alert" className="text-sm text-destructive">{error}</span>}

    <Modal
      open={Boolean(locationPrompt)}
      title="Location permission required"
      onClose={() => { if (!retryingLocation) setLocationPrompt(null); }}
      footer={
        <>
          <GhostButton type="button" disabled={retryingLocation} onClick={() => setLocationPrompt(null)}>
            Cancel
          </GhostButton>
          <button
            type="button"
            disabled={retryingLocation}
            onClick={retryLocationAndCheckIn}
            className="brand-surface inline-flex h-10 items-center gap-2 rounded-xl px-4 text-sm font-semibold text-white disabled:opacity-60"
          >
            <MapPin className="size-4" />
            {retryingLocation ? <LoadingDots label="Checking location" size="sm" tone="light" /> : "Allow & Retry Check In"}
          </button>
        </>
      }
    >
      {locationPrompt && (
        <div className="space-y-4 text-sm text-foreground">
          <div className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50/70 p-3.5 text-amber-900">
            <ShieldAlert className="mt-0.5 size-5 shrink-0 text-amber-600" />
            <div>
              <p className="font-semibold">
                {locationPrompt.status === "denied"
                  ? "Location permission is blocked (\"Never allow\")."
                  : locationPrompt.status === "unsupported"
                    ? "Your browser does not support location access."
                    : "Unable to read your current location."}
              </p>
              <p className="mt-1 text-xs text-amber-800">
                {locationPrompt.status === "denied"
                  ? "Browsers block re-showing the native popup once \"Never allow\" is chosen. Reset Location for this site in the address bar to re-enable it."
                  : "To record your check-in location accurately, please enable Location access and retry."}
              </p>
            </div>
          </div>

          {locationPrompt.status === "denied" ? (
            <ol className="list-decimal space-y-1.5 pl-5 text-xs text-muted-foreground">
              <li>Click the tune / lock icon next to the website URL in your browser&apos;s address bar.</li>
              <li>Set <strong className="text-foreground">Location</strong> to <strong className="text-foreground">Ask (default)</strong> or <strong className="text-foreground">Allow</strong> (or click <strong className="text-foreground">Reset permission</strong>).</li>
              <li>Click <strong className="text-foreground">Allow &amp; Retry Check In</strong> below.</li>
            </ol>
          ) : locationPrompt.status !== "unsupported" ? (
            <ol className="list-decimal space-y-1.5 pl-5 text-xs text-muted-foreground">
              <li>Turn on <strong className="text-foreground">Location / Precise Location</strong> in your device settings.</li>
              <li>Connect to your <strong className="text-foreground">personal Wi-Fi</strong> (or GPS on mobile) instead of cellular data for accurate coordinates.</li>
              <li>Click <strong className="text-foreground">Allow &amp; Retry Check In</strong> below.</li>
            </ol>
          ) : null}

          {locationPrompt.networkType === "cellular" && (
            <p className="rounded-xl border border-border bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
              Cellular network detected. Connecting to your personal Wi-Fi or enabling GPS helps avoid inaccurate tower locations.
            </p>
          )}

          {locationPrompt.retryError && (
            <p role="alert" className="rounded-xl border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs font-medium text-destructive">
              {locationPrompt.retryError}
            </p>
          )}
        </div>
      )}
    </Modal>
  </div>;
}

function AttendancePage({ admin }) {
  const [rows, setRows] = useState([]), [busy, setBusy] = useState(true), [error, setError] = useState(""), [staff, setStaff] = useState(""), [date, setDate] = useState(todayIST), [version, setVersion] = useState(0);
  const refresh = () => setVersion(v => v + 1);
  useEffect(() => {
    let current = true;
    setBusy(true); setError(""); setRows([]);
    const params = new URLSearchParams();
    if (date) params.set("date", date);
    if (admin && staff) params.set("staffId", staff);
    api.get("/attendance?" + params).then(a => { if (current) setRows(a.data); }).catch(e => { if (current) setError(e.message); }).finally(() => { if (current) setBusy(false); });
    return () => { current = false; };
  }, [date, staff, version, admin]);
  return <AppShell title="Attendance" attendanceHeader={<AttendanceControls onChanged={refresh} showStatus refreshVersion={version} />} actions={<div className="attendance-toolbar sales-attendance-actions">
    {admin && <StaffControl value={staff} onChange={setStaff} />}
    <label className="attendance-date-label"><span>Date</span><input className="attendance-date" type="date" value={date} onChange={e => setDate(e.target.value)} /></label>
    <button className="attendance-button" onClick={() => setDate(todayIST())}>Today</button>
    <button className="attendance-button" onClick={() => setDate("")}>All dates</button>
    <div className="sales-attendance-right">
      <Link className="attendance-button" to="/leave">Leave</Link>
      <button className="attendance-button sales-dashboard-refresh" onClick={refresh} disabled={busy}><RefreshCw size={15} /> Refresh</button>
    </div>
  </div>}>
    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    <Panel title={admin ? "Staff attendance" : "My attendance"}>
      <TableShell><thead><tr>{admin && <Th>Salesperson</Th>}<Th>Check in</Th><Th>Check-in location</Th><Th>Check out</Th><Th>Check-out location</Th><Th>Duration</Th><Th>Status</Th></tr></thead><tbody>
        {rows.map(row => <tr key={row.id}>{admin && <Td>{row.user_name}</Td>}<Td>{fmt(row.checked_in_at)}</Td><Td><AttendanceLocation location={row.check_in_location} /></Td><Td>{fmt(row.checked_out_at)}</Td><Td><AttendanceLocation location={row.check_out_location} /></Td><Td>{duration(row)}</Td><Td><Chip tone={row.checked_out_at ? "neutral" : "success"}>{row.checked_out_at ? "Completed" : "Checked in"}</Chip></Td></tr>)}
        {!rows.length && <tr><Td colSpan={admin ? 7 : 6}>{busy ? <LoadingDots label="Loading" size="sm" /> : error ? "Records unavailable" : "No attendance records for this selection."}</Td></tr>}
      </tbody></TableShell>
    </Panel>
  </AppShell>;
}
function StaffControl({ value, onChange }) {
  const { data: users } = useUsers();
  return <SalespersonFilter users={users || []} value={value} onChange={onChange} />;
}
export default function Attendance() { const { user } = useAuth(); if (!["SALES_PERSON", "ADMIN"].includes(user?.role)) return <Navigate to="/" replace />; return user.role === "ADMIN" ? <AdminAttendance /> : <AttendancePage admin={false} />; }
