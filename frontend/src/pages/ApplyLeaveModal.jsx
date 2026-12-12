import { useState } from "react";
import { FormModal, Field, Input, Select, Textarea } from "../components/crm/form";
import { api } from "../lib/api";
import { useAuth } from "../lib/auth";
import { refreshNotifications } from "../lib/crm-store";
import "./attendance.css";

const today = () => new Intl.DateTimeFormat("sv-SE", {timeZone:"Asia/Kolkata",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());

export default function ApplyLeaveModal({open,onClose,onApplied}) {
  const {user}=useAuth();
  const [start,setStart]=useState(today),[end,setEnd]=useState(today),[duration,setDuration]=useState("1");
  return <FormModal open={open} wide title="Apply Leave" submitLabel="Submit request" onClose={onClose} onSubmit={async fd=>{
    const days=Number(duration==="custom"?fd.get("days"):duration);
    if(!Number.isFinite(days)||days<=0) throw new Error("Enter a valid leave duration.");
    if(end<start) throw new Error("End date must be on or after the start date.");
    await api.post(`/salaries/${user.id}/leaves`,{startDate:start,endDate:end,leaveType:fd.get("leaveType"),days,reason:String(fd.get("reason")||"").trim()});
    refreshNotifications();
    onApplied?.();
  }}>
    <div className="grid gap-4 sm:grid-cols-2">
      <Field label="Start date" required><Input className="attendance-date" type="date" required value={start} onChange={e=>{setStart(e.target.value);if(end<e.target.value)setEnd(e.target.value);}}/></Field>
      <Field label="End date" required><Input className="attendance-date" type="date" required min={start} value={end} onChange={e=>setEnd(e.target.value)}/></Field>
      <Field label="Leave type" required><Select name="leaveType" defaultValue="PAID"><option value="PAID">Paid leave</option><option value="UNPAID">Unpaid leave</option></Select></Field>
      <Field label="Duration" required><Select value={duration} onChange={e=>setDuration(e.target.value)}><option value="0.5">Half day</option><option value="1">Full day</option><option value="2">2 days</option><option value="3">3 days</option><option value="custom">Custom</option></Select></Field>
      {duration==="custom"&&<Field label="Days" required><Input name="days" type="number" min="0.5" step="0.5" required /></Field>}
      <Field label="Reason" className="sm:col-span-2"><Textarea name="reason" placeholder="Reason for leave"/></Field>
    </div>
  </FormModal>;
}
