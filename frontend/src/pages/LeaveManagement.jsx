import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ArrowLeft, CalendarPlus, Trash2 } from "lucide-react";
import { AppShell, GhostButton, TableShell, Td, Th } from "../components/crm/AppShell";
import { Chip, Panel, statusTone } from "../components/crm/ui-bits";
import { Field, Input, Select, Textarea } from "../components/crm/form";
import { api } from "../lib/api";
import { useAuth } from "../lib/auth";
import ApplyLeaveModal from "./ApplyLeaveModal";
import "./attendance.css";

const moneyDays = (value) => `${Number(value || 0)} day${Number(value || 0) === 1 ? "" : "s"}`;
const dateLabel = (value) => {
  const [year, month, day] = String(value ?? "").slice(0, 10).split("-").map(Number);
  return year && month && day ? new Date(year, month - 1, day).toLocaleDateString("en-IN") : "Invalid date";
};

export default function LeaveManagement() {
  const { user } = useAuth();
  const [leaves, setLeaves] = useState([]);
  const [params] = useSearchParams();
  const [open, setOpen] = useState(() => params.get("new") === "1");
  const [error, setError] = useState(null);

  const load = () => api.get(`/salaries/${user.id}/leaves`).then((response) => setLeaves(response?.data?.leaves ?? []));
  useEffect(() => { load().catch((requestError) => setError(requestError.message)); }, [user.id]);

  const remove = async (leaveId) => {
    try {
      await api.del(`/salaries/leaves/${leaveId}`);
      await load();
      setError(null);
    } catch (requestError) {
      setError(requestError.message);
    }
  };

  return <AppShell title="Leave" subtitle="Submit and track your paid or unpaid leave" actions={<div className="attendance-toolbar"><Link className="attendance-button" to="/attendance"><ArrowLeft size={16}/> Attendance</Link><button type="button" className="attendance-button attendance-leave" onClick={()=>setOpen(true)}><CalendarPlus size={16}/> Apply Leave</button></div>}>
    {open&&<ApplyLeaveModal open onClose={()=>setOpen(false)} onApplied={()=>{setError(null);load().catch(e=>setError(e.message));}}/>}
    {error&&<p role="alert" className="text-sm text-destructive">{error}</p>}
    <Panel title="My leave history" description="Only approved leave affects salary distribution.">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {leaves.length===0 && <p className="text-sm text-muted-foreground">No leave requests yet.</p>}
        {leaves.map(leave=><article key={leave.id} className="rounded-2xl border border-border bg-card p-4 space-y-3">
          <div className="flex justify-between items-center gap-2"><strong>{leave.leave_type==="PAID"?"Paid leave":"Unpaid leave"}</strong><Chip tone={statusTone(leave.status)} dot>{leave.status}</Chip></div>
          <p className="text-sm font-semibold">{dateLabel(leave.start_date)} – {dateLabel(leave.end_date)}</p>
          <p className="text-sm text-muted-foreground">{moneyDays(leave.days)} · {leave.reason||"No reason specified"}</p>
          {leave.status==="PENDING" && <button type="button" onClick={()=>remove(leave.id)} className="attendance-button attendance-out"><Trash2 size={14}/> Cancel request</button>}
        </article>)}
      </div>
    </Panel>
  </AppShell>;
}
