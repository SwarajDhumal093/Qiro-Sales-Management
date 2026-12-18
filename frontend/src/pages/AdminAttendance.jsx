import { Fragment, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Search, ChevronDown, RefreshCw } from "lucide-react";
import { api } from "../lib/api";
import { AppShell, TableShell, Th, Td } from "../components/crm/AppShell";
import { Avatar, Chip, LoadingDots, initialsOf } from "../components/crm/ui-bits";
import { EmptyRow } from "../components/crm/form";
import { AttendanceLocation } from "../components/crm/LeadLocationFields";
import "./admin-attendance.css";

const dateKey = value => new Intl.DateTimeFormat("sv-SE", {timeZone:"Asia/Kolkata",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date(value));
const today = () => dateKey(new Date());
const stamp = value => value ? new Date(value).toLocaleString("en-IN",{timeZone:"Asia/Kolkata",dateStyle:"medium",timeStyle:"short"}) : "—";
const duration = row => {
  if (!row.checked_out_at) return "In progress";
  const minutes = Math.max(0, Math.floor((new Date(row.checked_out_at)-new Date(row.checked_in_at))/60000));
  return `${Math.floor(minutes/60)}h ${minutes%60}m`;
};
const matches = (row,id) => String(row.user_id) === String(id);
const overlap = (l,date) => l.start_date <= date && l.end_date >= date;
const sessionOn = (r,date) => dateKey(r.checked_in_at)<=date && (!r.checked_out_at ? date<=today() : dateKey(r.checked_out_at)>=date);
const chipTone = (label) =>
  ["Checked in", "Approved", "Active", "Completed"].includes(label)
    ? "success"
    : ["On leave", "Pending", "Leave pending"].includes(label)
      ? "warning"
      : ["Rejected", "Inactive", "Suspended"].includes(label)
        ? "danger"
        : "muted";
const title = value => String(value || "Unknown").toLowerCase().replace(/_/g," ").replace(/^./,c=>c.toUpperCase());

export default function AdminAttendance(){
  const [params] = useSearchParams();
  const linkedLeave = params.get("leaveId");
  const [data,setData]=useState(null),[error,setError]=useState(""),[busy,setBusy]=useState(true),[version,setVersion]=useState(0);
  const [search,setSearch]=useState(""),[date,setDate]=useState(()=>params.get("date")==="all"?"":today()),[account,setAccount]=useState(""),[attendance,setAttendance]=useState(""),[leaveStatus,setLeaveStatus]=useState("");
  const [expanded,setExpanded]=useState({}),[reviewing,setReviewing]=useState(null);
  const refresh=()=>setVersion(v=>v+1);
  useEffect(()=>{
    let current=true;
    setBusy(true);setError("");
    Promise.all([api.get("/users"),api.get("/attendance"),api.get("/calendar")])
      .then(([u,a,c])=>{if(current)setData({staff:u.data.users.filter(u=>u.role==="SALES_PERSON"),rows:a.data,leaves:c.data.leaves||[],holidays:c.data.holidays||[]});})
      .catch(e=>{if(current){setError(e.message);setData(null);}})
      .finally(()=>{if(current)setBusy(false);});
    return ()=>{current=false;};
  },[version]);
  const allDates = params.get("date")==="all";
  useEffect(()=>{
    if (allDates) { setDate(""); setSearch(""); setAccount(""); setAttendance(""); setLeaveStatus(""); }
  },[allDates,linkedLeave]);
  useEffect(()=>{
    if(!linkedLeave||!data)return;
    const leave=data.leaves.find(l=>String(l.id)===linkedLeave);
    if(leave)setExpanded(old=>({...old,[leave.user_id]:true}));
  },[linkedLeave,data]);
  const referenceDate=date||today();
  const people=useMemo(()=>{
    if(!data)return [];
    return data.staff.map(person=>{
      const allRows=data.rows.filter(r=>matches(r,person.id)).sort((a,b)=>new Date(b.checked_in_at)-new Date(a.checked_in_at));
      const allLeaves=data.leaves.filter(l=>matches(l,person.id));
      const dayRows=allRows.filter(r=>sessionOn(r,referenceDate));
      const dayLeaves=allLeaves.filter(l=>overlap(l,referenceDate));
      const active=dayRows.some(r=>!r.checked_out_at || dateKey(r.checked_out_at)>referenceDate);
      const onLeave=dayLeaves.some(l=>l.status==="APPROVED");
      const holiday=data.holidays.some(h=>h.holiday_date===referenceDate);
      const status=active?"Checked in":onLeave?"On leave":dayRows.length?"Checked out":holiday?"Holiday":dayLeaves.some(l=>l.status==="PENDING")?"Leave pending":"No check-in";
      return {...person,accountStatus:person.status,status,active,onLeave,dayRows,dayLeaves,rows:date?dayRows:allRows,leaves:date?dayLeaves:allLeaves};
    }).sort((a,b)=>a.name.localeCompare(b.name));
  },[data,date,referenceDate]);
  const visible=people.filter(p=>
    (!search||[p.name,p.email,p.username].some(v=>String(v||"").toLowerCase().includes(search.trim().toLowerCase()))) &&
    (!account|| (account==="ACTIVE"?p.accountStatus==="ACTIVE":p.accountStatus!=="ACTIVE")) &&
    (!attendance||(attendance==="Checked in"?p.active:attendance==="On leave"?p.onLeave:p.status===attendance)) &&
    (!leaveStatus||p.leaves.some(l=>l.status===leaveStatus))
  );
  const review=async(id,status)=>{
    setReviewing(id);setError("");
    try{await api.patch(`/salaries/leaves/${id}/status`,{status});refresh();}
    catch(e){setError(e.message);}
    finally{setReviewing(null);}
  };
  return <AppShell title="Attendance">
    <section className="aa-filter" aria-label="Attendance filters">
      <div className="aa-filter-row">
        <label className="aa-search"><Search size={18}/><input aria-label="Search salesperson" placeholder="Search salesperson by name or email" value={search} onChange={e=>setSearch(e.target.value)}/></label>
        <select aria-label="Staff account status" value={account} onChange={e=>setAccount(e.target.value)}><option value="">All salespeople</option><option value="ACTIVE">Active salespeople</option><option value="INACTIVE">Inactive salespeople</option></select>
        <select aria-label="Attendance status" value={attendance} onChange={e=>setAttendance(e.target.value)}><option value="">All attendance statuses</option>{["Checked in","Checked out","On leave","Leave pending","No check-in","Holiday"].map(s=><option key={s}>{s}</option>)}</select>
      </div>
      <div className="aa-filter-row">
        <label className="aa-date">Date <input aria-label="Attendance date" type="date" value={date} onChange={e=>setDate(e.target.value)}/></label>
        <button className="aa-button" onClick={()=>setDate(today())}>Today</button>
        <button className="aa-button" onClick={()=>setDate("")}>All dates</button>
        <select aria-label="Leave request status" value={leaveStatus} onChange={e=>setLeaveStatus(e.target.value)}><option value="">All leave statuses</option><option value="PENDING">Pending approval</option><option value="APPROVED">Approved</option><option value="REJECTED">Rejected</option></select>
        <button className="aa-button" disabled={busy} onClick={refresh}><RefreshCw size={15}/> Refresh</button>
        <button className="aa-button" onClick={()=>{setSearch("");setDate(today());setAccount("");setAttendance("");setLeaveStatus("");}}>Reset filters</button>
      </div>
    </section>
    {error&&<p role="alert" className="text-sm text-destructive">{error}</p>}
    <div className="aa-summary"><span>{busy ? <LoadingDots label="Loading attendance" size="sm" /> : `${visible.length} of ${people.length} salespeople`}</span><span>Status as of {referenceDate} · {date?"Selected date":"All history"} · IST</span></div>
    <TableShell>
      <thead>
        <tr>
          <Th>Salesperson</Th>
          <Th>Account</Th>
          <Th>Attendance</Th>
          <Th>Leave records</Th>
          <Th>Check in</Th>
          <Th>Check out</Th>
          <Th className="text-right">Details</Th>
        </tr>
      </thead>
      <tbody>
        {busy || !visible.length ? (
          <EmptyRow
            colSpan={7}
            message={
              busy
                ? "Loading attendance…"
                : error
                  ? "Unable to load attendance."
                  : "No salespeople match the selected filters."
            }
          />
        ) : (
          visible.map((p) => {
            const latest = p.dayRows[0];
            const open = !!expanded[p.id];
            const accountStatus = title(p.accountStatus);
            const filteredLeaves = p.leaves.filter((l) => !leaveStatus || l.status === leaveStatus);
            const toggle = () => setExpanded((old) => ({ ...old, [p.id]: !open }));
            return (
              <Fragment key={p.id}>
                <tr
                  onClick={toggle}
                  className="cursor-pointer transition-colors hover:bg-muted/50"
                >
                  <Td>
                    <div className="flex items-center gap-3">
                      <Avatar initials={initialsOf(p.name)} />
                      <div>
                        <p className="font-semibold text-primary">{p.name}</p>
                        {(p.email || p.username) ? (
                          <p className="text-xs text-muted-foreground">{p.email || p.username}</p>
                        ) : null}
                      </div>
                    </div>
                  </Td>
                  <Td>
                    <Chip tone={chipTone(accountStatus)} dot>
                      {accountStatus}
                    </Chip>
                  </Td>
                  <Td>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Chip tone={chipTone(p.status)} dot>
                        {p.status}
                      </Chip>
                      {p.onLeave && p.status !== "On leave" ? (
                        <Chip tone="warning" dot>
                          On leave
                        </Chip>
                      ) : null}
                    </div>
                  </Td>
                  <Td className="text-xs font-medium text-muted-foreground whitespace-nowrap">
                    {p.leaves.length} leave record{p.leaves.length === 1 ? "" : "s"}
                  </Td>
                  <Td className="whitespace-nowrap text-xs font-medium tabular-nums text-foreground">
                    <div>{stamp(latest?.checked_in_at)}</div>
                    {latest?.check_in_location ? <AttendanceLocation location={latest.check_in_location} compact /> : null}
                  </Td>
                  <Td className="whitespace-nowrap text-xs font-medium tabular-nums text-foreground">
                    <div>{stamp(latest?.checked_out_at)}</div>
                    {latest?.check_out_location ? <AttendanceLocation location={latest.check_out_location} compact /> : null}
                  </Td>
                  <Td className="text-right" onClick={(e) => e.stopPropagation()}>
                    <button
                      type="button"
                      className="aa-button aa-details ml-auto"
                      aria-expanded={open}
                      aria-controls={`aa-detail-${p.id}`}
                      onClick={toggle}
                    >
                      {open ? "Hide details" : "Show details"}
                      <ChevronDown
                        size={16}
                        className="transition-transform duration-150"
                        style={{ transform: open ? "rotate(180deg)" : "none" }}
                      />
                    </button>
                  </Td>
                </tr>
                {open ? (
                  <tr id={`aa-detail-${p.id}`} className="aa-detail-row">
                    <Td colSpan={7} className="bg-slate-50/90 p-5">
                      <div className="aa-detail-inline">
                        <h3>Attendance history</h3>
                        <TableShell>
                          <thead>
                            <tr>
                              <Th>Check in</Th>
                              <Th>Check-in location</Th>
                              <Th>Check out</Th>
                              <Th>Check-out location</Th>
                              <Th>Working duration</Th>
                              <Th>Status</Th>
                            </tr>
                          </thead>
                          <tbody>
                            {p.rows.map((r) => (
                              <tr key={r.id}>
                                <Td className="whitespace-nowrap text-xs tabular-nums">{stamp(r.checked_in_at)}</Td>
                                <Td><AttendanceLocation location={r.check_in_location} /></Td>
                                <Td className="whitespace-nowrap text-xs tabular-nums">{stamp(r.checked_out_at)}</Td>
                                <Td><AttendanceLocation location={r.check_out_location} /></Td>
                                <Td className="text-xs font-medium">{duration(r)}</Td>
                                <Td>
                                  <Chip tone={chipTone(r.checked_out_at ? "Completed" : "Checked in")} dot>
                                    {r.checked_out_at ? "Completed" : "Checked in"}
                                  </Chip>
                                </Td>
                              </tr>
                            ))}
                            {!p.rows.length ? (
                              <EmptyRow colSpan={6} message="No recorded attendance for this selection." />
                            ) : null}
                          </tbody>
                        </TableShell>

                        <h3>Leave history</h3>
                        <TableShell>
                          <thead>
                            <tr>
                              <Th>Start date</Th>
                              <Th>End date</Th>
                              <Th>Type</Th>
                              <Th>Days</Th>
                              <Th>Reason</Th>
                              <Th>Status</Th>
                              <Th>Action</Th>
                            </tr>
                          </thead>
                          <tbody>
                            {filteredLeaves.map((l) => (
                              <tr key={l.id}>
                                <Td className="whitespace-nowrap text-xs tabular-nums">{l.start_date}</Td>
                                <Td className="whitespace-nowrap text-xs tabular-nums">{l.end_date}</Td>
                                <Td className="text-xs font-medium">{title(l.leave_type)}</Td>
                                <Td className="text-xs font-medium tabular-nums">{l.days}</Td>
                                <Td className="text-xs text-muted-foreground">{l.reason || "—"}</Td>
                                <Td>
                                  <Chip tone={chipTone(title(l.status))} dot>
                                    {title(l.status)}
                                  </Chip>
                                </Td>
                                <Td>
                                  {l.status === "PENDING" ? (
                                    <div className="aa-actions">
                                      <button
                                        type="button"
                                        className="aa-button aa-approve"
                                        disabled={reviewing !== null || busy}
                                        onClick={() => review(l.id, "APPROVED")}
                                      >
                                        Approve
                                      </button>
                                      <button
                                        type="button"
                                        className="aa-button aa-reject"
                                        disabled={reviewing !== null || busy}
                                        onClick={() => review(l.id, "REJECTED")}
                                      >
                                        Reject
                                      </button>
                                    </div>
                                  ) : (
                                    <span className="text-xs text-muted-foreground">Reviewed</span>
                                  )}
                                </Td>
                              </tr>
                            ))}
                            {!filteredLeaves.length ? (
                              <EmptyRow colSpan={7} message="No leave records for this selection." />
                            ) : null}
                          </tbody>
                        </TableShell>
                      </div>
                    </Td>
                  </tr>
                ) : null}
              </Fragment>
            );
          })
        )}
      </tbody>
    </TableShell>
  </AppShell>;
}
