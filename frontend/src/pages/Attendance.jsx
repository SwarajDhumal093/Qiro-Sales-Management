import { useEffect, useState } from "react";
import { Link, Navigate } from "react-router-dom";
import { LogIn, LogOut, RefreshCw } from "lucide-react";
import { api } from "../lib/api";
import { useAuth } from "../lib/auth";
import { useUsers } from "../lib/crm-store";
import { SalespersonFilter } from "../components/crm/SalespersonFilter";
import { AppShell, TableShell, Th, Td } from "../components/crm/AppShell";
import { Panel, Chip, LoadingDots, statusTone } from "../components/crm/ui-bits";
import "./attendance.css";
import AdminAttendance from "./AdminAttendance";

const day = value => new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(value));
export const todayIST = () => day(new Date());
const fmt = value => value ? new Date(value).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" }) : "—";
const duration = row => { if (!row.checked_out_at) return "In progress"; const mins = Math.max(0, Math.floor((new Date(row.checked_out_at) - new Date(row.checked_in_at)) / 60000)); return `${Math.floor(mins / 60)}h ${mins % 60}m`; };

export function AttendanceControls({ onChanged, showStatus = false, refreshVersion = 0 }) {
  const [active, setActive] = useState(null), [busy, setBusy] = useState(true), [error, setError] = useState(""), [ready, setReady] = useState(false);
  const load = async () => { const result = await api.get("/attendance"); setActive(result.data.find(row => !row.checked_out_at) || null); setReady(true); };
  useEffect(() => { load().catch(e => setError(e.message)).finally(() => setBusy(false)); }, [refreshVersion]);
  const act = async (action) => { setBusy(true); setError(""); try { await api.post(`/attendance/${action}`, {}); onChanged?.(); await load(); } catch (e) { setError(e.message); try { await load(); } catch { setReady(false); } } finally { setBusy(false); } };
  return <div className="attendance-toolbar">
    <button type="button"
      className={`attendance-button attendance-toggle ${active ? "attendance-out" : "attendance-in"}`}
      disabled={busy || !ready}
      aria-busy={busy}
      onClick={() => act(active ? "check-out" : "check-in")}>
      {active ? <LogOut size={16} /> : <LogIn size={16} />}
      {busy ? "Please wait…" : !ready ? "Attendance unavailable" : active ? "Check Out" : "Check In"}
    </button>

    {error && <span role="alert" className="text-sm text-destructive">{error}</span>}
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
      <TableShell><thead><tr>{admin && <Th>Salesperson</Th>}<Th>Check in</Th><Th>Check out</Th><Th>Duration</Th><Th>Status</Th></tr></thead><tbody>
        {rows.map(row => <tr key={row.id}>{admin && <Td>{row.user_name}</Td>}<Td>{fmt(row.checked_in_at)}</Td><Td>{fmt(row.checked_out_at)}</Td><Td>{duration(row)}</Td><Td><Chip tone={row.checked_out_at ? "neutral" : "success"}>{row.checked_out_at ? "Completed" : "Checked in"}</Chip></Td></tr>)}
        {!rows.length && <tr><Td colSpan={admin ? 5 : 4}>{busy ? <LoadingDots label="Loading" size="sm" /> : error ? "Records unavailable" : "No attendance records for this selection."}</Td></tr>}
      </tbody></TableShell>
    </Panel>
  </AppShell>;
}
function StaffControl({ value, onChange }) {
  const { data: users } = useUsers();
  return <SalespersonFilter users={users || []} value={value} onChange={onChange} />;
}
export default function Attendance() { const { user } = useAuth(); if (!["SALES_PERSON", "ADMIN"].includes(user?.role)) return <Navigate to="/" replace />; return user.role === "ADMIN" ? <AdminAttendance /> : <AttendancePage admin={false} />; }
