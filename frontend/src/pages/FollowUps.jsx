import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  ExternalLink,
  Phone,
  Mail,
  CalendarCheck2,
  MessageCircle,
  Plus,
  LayoutGrid,
  List
} from "lucide-react";
import { AppShell, GhostButton, TableShell, Td, Th } from "../components/crm/AppShell";
import { SalespersonFilter } from "../components/crm/SalespersonFilter";
import { Chip, Panel, StatCard, statusTone } from "../components/crm/ui-bits";
import {
  ConfirmModal,
  EmptyRow,
  Field,
  FilterPills,
  FormModal,
  Input,
  RowMenu,
  SearchField,
  Select,
  Textarea,
  formValues,
  toLocalInput
} from "../components/crm/form";
import { BulkBar, SelectTd, SelectTh, useSelection } from "../components/crm/bulk";
import { crud, personLabel, useFollowUps, useLookups } from "../lib/crm-store";
import { filterBySalesperson, getSalespeople } from "../lib/salespeople";
import { useAuth } from "../lib/auth";

const TYPES = ["CALL", "EMAIL", "WHATSAPP", "MEETING", "DEMO", "OTHER"];
const MEETING_TYPES = ["MEETING", "DEMO"];
const pills = ["All", "Late", "Today", "Upcoming", "Done", "Cancelled"];

const channelIcon = {
  Call: Phone,
  Email: Mail,
  Meeting: CalendarCheck2,
  Demo: CalendarCheck2,
  Whatsapp: MessageCircle,
  WhatsApp: MessageCircle,
  Sms: MessageCircle,
  Visit: CalendarCheck2
};

const when = (iso) =>
  iso
    ? new Date(iso).toLocaleString("en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit"
      })
    : "—";

export function FollowUpForm({ open, mode, row, lookups, onClose }) {
  const {user} = useAuth();
  const raw = row?.raw ?? {};
  const { leadRows, users } = lookups;

  const submit = async (fd) => {
    const body = formValues(fd);
    if (!body.lead_id) throw new Error("Pick a lead");
    ["lead_id", "assigned_to"].forEach((k) => {
      if (body[k]) body[k] = Number(body[k]);
    });
    if (body.scheduled_at) body.scheduled_at = new Date(body.scheduled_at).toISOString();
    if (mode === "edit") await crud.followUps.update(row.id, body);
    else await crud.followUps.create(body);
  };

  return (
    <FormModal
      key={`${mode}-${row?.id ?? "new"}-${open}`}
      open={open}
      wide
      title={mode === "edit" ? "Edit schedule / follow-up" : "Schedule follow-up or meeting"}
      submitLabel={mode === "edit" ? "Save changes" : "Schedule"}
      onClose={onClose}
      onSubmit={submit}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Lead" required>
          <Select name="lead_id" defaultValue={raw.lead_id ?? ""} required>
            <option value="">Select a lead</option>
            {leadRows.map((l) => (
              <option key={l.id} value={l.id}>
                {personLabel(l)}
                {l.company ? ` · ${l.company}` : ""}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Type / Contact method" required>
          <Select name="follow_up_type" defaultValue={raw.follow_up_type ?? "CALL"}>
            {TYPES.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Date and time" required>
          <Input
            type="datetime-local"
            name="scheduled_at"
            required
            defaultValue={toLocalInput(raw.scheduled_at) || toLocalInput(new Date().toISOString())}
          />
        </Field>
        {user?.role !== "SALES_PERSON" && <Field label="Assigned to">
          <Select name="assigned_to" defaultValue={raw.assigned_to ?? ""}>
            <option value="">Me</option>
            {users.map((u) => (
              <option key={u.id} value={u.id}>
                {u.name} · {u.role}
              </option>
            ))}
          </Select>
        </Field>}
        <Field label="Notes" className="sm:col-span-2">
          <Textarea name="notes" defaultValue={raw.notes ?? ""} placeholder="Agenda or discussion notes…" />
        </Field>
      </div>
    </FormModal>
  );
}

function CompleteForm({ open, row, outcomes, onClose }) {
  return (
    <FormModal
      key={`done-${row?.id}-${open}`}
      open={open}
      title="Complete follow-up"
      submitLabel="Mark complete"
      onClose={onClose}
      onSubmit={async (fd) => {
        const body = formValues(fd);
        if (body.outcome_id) body.outcome_id = Number(body.outcome_id);
        await crud.followUps.complete(row.id, body);
      }}
    >
      <div className="space-y-4">
        {outcomes.length > 0 ? (
          <Field label="Result">
            <Select name="outcome_id" defaultValue="">
              <option value="">Not set</option>
              {outcomes.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.name ?? o.outcome ?? `Outcome ${o.id}`}
                </option>
              ))}
            </Select>
          </Field>
        ) : null}
        <Field label="What happened?">
          <Textarea name="outcome" placeholder="Interested, call back next week…" />
        </Field>
        <Field label="Notes">
          <Textarea name="notes" />
        </Field>
      </div>
    </FormModal>
  );
}

function ScheduleCard({ row, overdue, onEdit, onComplete, onCancel }) {
  const raw = row.raw ?? {};
  const isMeeting = MEETING_TYPES.includes(String(raw.follow_up_type).toUpperCase());
  return (
    <li
      className={`qiro-card rounded-xl border px-4 py-3.5 ${
        overdue ? "border-destructive/30 bg-destructive/5" : "border-border bg-[#F8FAFC]"
      }`}
    >
      <div className="flex flex-wrap items-center gap-2">
        <span
          className={`grid size-7 shrink-0 place-items-center rounded-lg ${
            overdue ? "bg-destructive/15 text-destructive" : "bg-primary-soft text-accent-foreground"
          }`}
        >
          {overdue ? <AlertTriangle className="size-3.5" /> : <CalendarClock className="size-3.5" />}
        </span>
        <p className="font-display text-sm font-extrabold text-[#0F172A]">{row.lead}</p>
        <Chip tone={isMeeting ? "success" : "info"} dot>
          {isMeeting ? "Meeting" : row.channel}
        </Chip>
        <Chip tone={overdue ? "danger" : "info"}>{overdue ? "Late" : row.status}</Chip>
        {raw.lead_id ? (
          <Link
            to={`/leads/${raw.lead_id}`}
            className="ml-auto text-muted-foreground transition-colors hover:text-primary"
            aria-label="Open lead"
          >
            <ExternalLink className="size-4" />
          </Link>
        ) : null}
      </div>
      <p className="mt-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        {String(raw.follow_up_type ?? row.channel)} · {when(raw.scheduled_at)} · {row.owner}
      </p>
      {row.note && row.note !== "No notes yet" ? (
        <p className="mt-1 text-sm text-muted-foreground">{row.note}</p>
      ) : null}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => onComplete(row)}
          className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-border bg-white px-3 text-xs font-bold text-foreground hover:bg-muted"
        >
          <CheckCircle2 className="size-3.5 text-emerald-600" /> Mark complete
        </button>
        <button
          type="button"
          onClick={() => onEdit(row)}
          className="inline-flex h-8 items-center rounded-lg border border-border bg-white px-3 text-xs font-bold text-foreground hover:bg-muted"
        >
          Reschedule
        </button>
        <button
          type="button"
          onClick={() => onCancel(row)}
          className="inline-flex h-8 items-center rounded-lg border border-border bg-white px-3 text-xs font-bold text-muted-foreground hover:text-destructive"
        >
          Cancel
        </button>
      </div>
    </li>
  );
}

function PastFollowUps({ row }) {
  const history = row.history.filter((item) => item.id !== row.id);
  return (
    <div className="border-t border-border bg-muted/30 px-5 py-4 sm:px-6">
      <h3 className="mb-3 text-sm font-bold">Past follow-ups</h3>
      <ol className="space-y-3">
        {history.map((item) => (
          <li key={item.id} className="rounded-xl border border-border bg-card px-4 py-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-semibold">{item.channel}</span>
              <span className="text-sm text-muted-foreground">{item.due}</span>
              <Chip tone={statusTone(item.status)} dot>{item.status === "Overdue" ? "Late" : item.status}</Chip>
            </div>
            <p className="mt-2 text-sm text-muted-foreground">
              {item.note}{item.outcome !== "—" ? ` · Outcome: ${item.outcome}` : ""}
            </p>
          </li>
        ))}
      </ol>
    </div>
  );
}

export default function FollowUps() {
  const { data: followUps, loading } = useFollowUps();
  const lookups = useLookups();
  const { user } = useAuth();
  const isAdmin = String(user?.role ?? "").toUpperCase() === "ADMIN";
  const [viewMode, setViewMode] = useState("table"); // admin uses one view at a time
  const [selectedSalespersonId, setSelectedSalespersonId] = useState("");
  const [form, setForm] = useState(null);
  const [done, setDone] = useState(null);
  const [cancel, setCancel] = useState(null);
  const [expandedFollowUp, setExpandedFollowUp] = useState(null);
  const [pill, setPill] = useState(pills[0]);
  const [query, setQuery] = useState("");

  const salespeople = useMemo(() => getSalespeople(lookups.users), [lookups.users]);
  const selectedSalesperson = salespeople.find(
    (person) => String(person.id) === selectedSalespersonId
  );
  const visibleFollowUps = isAdmin
    ? filterBySalesperson(followUps, selectedSalesperson)
    : followUps;

  const { overdueList, todayList, upcomingList } = useMemo(() => {
    const openRows = visibleFollowUps.filter((f) => !["Done", "Cancelled"].includes(f.status));
    const byTime = (a, b) =>
      new Date(a.raw?.scheduled_at ?? 0).getTime() - new Date(b.raw?.scheduled_at ?? 0).getTime();
    return {
      overdueList: openRows.filter((f) => f.status === "Overdue").sort(byTime),
      todayList: openRows.filter((f) => f.status === "Today").sort(byTime),
      upcomingList: openRows.filter((f) => f.status === "Upcoming").sort(byTime)
    };
  }, [visibleFollowUps]);

  const groupedFollowUps = useMemo(() => {
    const groups = new Map();
    visibleFollowUps.forEach((followUp) => {
      const raw = followUp.raw ?? {};
      const groupId = followUp.leadId
        ? `lead:${followUp.leadId}`
        : raw.contact_id
          ? `contact:${raw.contact_id}`
          : `follow-up:${followUp.id}`;
      const group = groups.get(groupId) ?? [];
      group.push(followUp);
      groups.set(groupId, group);
    });

    return [...groups.values()].map((history) => {
      history.sort((a, b) => {
        const aTime = new Date(a.raw?.updated_at || a.raw?.created_at || a.raw?.scheduled_at).getTime();
        const bTime = new Date(b.raw?.updated_at || b.raw?.created_at || b.raw?.scheduled_at).getTime();
        return bTime - aTime;
      });
      return { ...history[0], history };
    });
  }, [visibleFollowUps]);

  const count = (status) => groupedFollowUps.filter((followUp) => followUp.status === status).length;

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return groupedFollowUps.filter((f) => {
      const searchableHistory = f.history
        .flatMap((item) => [item.note, item.outcome, item.channel])
        .join(" ");
      const matchQ = !q || [f.lead, f.note, f.owner, f.channel, searchableHistory]
        .join(" ")
        .toLowerCase()
        .includes(q);
      return matchQ && (pill === "All" || f.status === (pill === "Late" ? "Overdue" : pill));
    });
  }, [groupedFollowUps, query, pill]);

  const sel = useSelection(rows.map((f) => f.id));
  const assignable = (lookups.users ?? []).filter((u) =>
    ["SALES_PERSON", "SALES_MANAGER", "ADMIN"].includes(String(u.role).toUpperCase())
  );
  const bulkAssign = async (userId) => {
    for (const id of sel.selected) await crud.followUps.update(id, { assigned_to: userId });
  };

  return (
    <AppShell
      title="Schedule & Follow-ups"
      actions={
        <>
          {isAdmin && <SalespersonFilter users={lookups.users} value={selectedSalespersonId} onChange={setSelectedSalespersonId} />}
          <div className="qiro-filter-bar inline-flex items-center gap-2 rounded-xl border border-border bg-white px-3 py-1.5 shadow-2xs">
            <select
              aria-label="Schedule view mode"
              value={viewMode}
              onChange={(e) => setViewMode(e.target.value)}
              className="h-7 cursor-pointer bg-transparent pr-2 text-sm font-semibold text-foreground outline-none"
            >
              <option value="schedule">Schedule Board</option>
              <option value="table">Follow-ups List</option>
            </select>
          </div>
          {user?.role !== "SALES_PERSON" && <GhostButton onClick={() => { setViewMode("table"); setPill("Late"); }}>Show late</GhostButton>}
          <button
            onClick={() => setForm({ mode: "create" })}
            className="brand-surface inline-flex h-10 items-center gap-2 rounded-xl px-4 text-sm font-semibold text-primary-foreground"
          >
            <Plus className="size-4" /> Schedule follow-up
          </button>
        </>
      }
    >


      <div className="qiro-stagger grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Late"
          value={String(overdueList.length)}
          trend={overdueList.length > 0 ? "down" : "up"}
          accentClass="border-l-[#DC2626]"
          valueClass={overdueList.length > 0 ? "text-rose-700" : "text-[#0F172A]"}
        />
        <StatCard label="Due today" value={String(todayList.length)} accentClass="border-l-[#D97706]" />
        <StatCard label="Upcoming" value={String(upcomingList.length)} accentClass="border-l-[#18476C]" />
        <StatCard
          label="Completed"
          value={String(visibleFollowUps.filter((f) => f.status === "Done").length)}
          accentClass="border-l-[#16A34A]"
          valueClass="text-emerald-700"
        />
      </div>

      {(viewMode === "merged" || viewMode === "schedule") && (
        <div className="grid gap-6 xl:grid-cols-3">
          <Panel
            title={`Late (${overdueList.length})`}
            action={<AlertTriangle className="size-4 text-destructive" />}
          >
            {overdueList.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                {loading ? "Loading schedule…" : "No late follow-ups."}
              </p>
            ) : (
              <ul className="space-y-3">
                {overdueList.map((row) => (
                  <ScheduleCard
                    key={row.id}
                    row={row}
                    overdue
                    onEdit={(r) => setForm({ mode: "edit", row: r })}
                    onComplete={(r) => setDone(r)}
                    onCancel={(r) => setCancel(r)}
                  />
                ))}
              </ul>
            )}
          </Panel>

          <Panel
            title={`Today (${todayList.length})`}
            action={<CalendarClock className="size-4 text-primary" />}
          >
            {todayList.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                {loading ? "Loading schedules…" : "Nothing left on today's list."}
              </p>
            ) : (
              <ul className="space-y-3">
                {todayList.map((row) => (
                  <ScheduleCard
                    key={row.id}
                    row={row}
                    onEdit={(r) => setForm({ mode: "edit", row: r })}
                    onComplete={(r) => setDone(r)}
                    onCancel={(r) => setCancel(r)}
                  />
                ))}
              </ul>
            )}
          </Panel>

          <Panel
            title={`Upcoming (${upcomingList.length})`}
            action={<CalendarClock className="size-4 text-primary" />}
          >
            {upcomingList.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                {loading ? "Loading schedules…" : "Nothing scheduled ahead yet."}
              </p>
            ) : (
              <ul className="space-y-3">
                {upcomingList.map((row) => (
                  <ScheduleCard
                    key={row.id}
                    row={row}
                    onEdit={(r) => setForm({ mode: "edit", row: r })}
                    onComplete={(r) => setDone(r)}
                    onCancel={(r) => setCancel(r)}
                  />
                ))}
              </ul>
            )}
          </Panel>
        </div>
      )}

      {(viewMode === "merged" || viewMode === "table") && (
        <>
          <div className="qiro-filter-bar flex flex-wrap items-center gap-3 rounded-2xl border border-border bg-white p-3.5 shadow-2xs">
            <FilterPills options={pills} value={pill} onChange={setPill} />
            <SearchField
              value={query}
              onChange={setQuery}
              placeholder="Search follow-ups…"
              className="ml-auto w-full sm:w-72"
            />
          </div>

          <BulkBar
            count={sel.selected.length}
            users={assignable}
            noun="follow-up"
            onAssign={bulkAssign}
            onClear={sel.clear}
          />

          <TableShell>
            <thead>
              <tr>
                <SelectTh
                  checked={sel.allChecked}
                  indeterminate={sel.someChecked}
                  onChange={sel.toggleAll}
                />
                <Th>Lead</Th>
                <Th>Type</Th>
                <Th>Purpose</Th>
                <Th>Assigned to</Th>
                <Th>Due</Th>
                <Th>Status</Th>
                <Th />
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 ? (
                <EmptyRow colSpan={8} message={loading ? "Loading follow-ups…" : "Nothing in this view"} />
              ) : (
                rows.map((f) => {
                  const Icon = channelIcon[f.channel] ?? Phone;
                  const closed = f.status === "Done" || f.status === "Cancelled";
                  return (
                    <>
                      <tr
                        key={f.id}
                        tabIndex={0}
                        onClick={() => f.history.length > 1 && setExpandedFollowUp((current) => (current === f.id ? null : f.id))}
                        onKeyDown={(event) => {
                          if ((event.key === "Enter" || event.key === " ") && f.history.length > 1) {
                            event.preventDefault();
                            setExpandedFollowUp((current) => (current === f.id ? null : f.id));
                          }
                        }}
                        className="cursor-pointer transition-colors hover:bg-muted/50"
                      >
                        <SelectTd checked={sel.isSelected(f.id)} onChange={() => sel.toggle(f.id)} />
                        <Td>
                          <p className="font-semibold">{f.lead}</p>
                          <p className="text-xs text-muted-foreground">{f.company}</p>
                        </Td>
                        <Td>
                          <span className="inline-flex items-center gap-2 text-sm">
                            <span className="grid size-7 place-items-center rounded-lg bg-accent text-accent-foreground">
                              <Icon className="size-3.5" />
                            </span>
                            {f.history.length > 1 ? (
                              <button
                                type="button"
                                className="font-medium hover:text-primary hover:underline"
                                aria-expanded={expandedFollowUp === f.id}
                                aria-label={`View ${f.lead}'s past follow-ups`}
                                onClick={(event) => {
                                  event.stopPropagation();
                                  setExpandedFollowUp((current) => (current === f.id ? null : f.id));
                                }}
                              >
                                {f.channel}
                              </button>
                            ) : <span>{f.channel}</span>}
                            {f.history.length > 1 ? (
                              <span className="text-xs text-muted-foreground">{f.history.length} records</span>
                            ) : null}
                          </span>
                        </Td>
                        <Td className="text-muted-foreground">{f.note}</Td>
                        <Td className="text-xs font-medium text-muted-foreground">{f.owner}</Td>
                        <Td className="numeric text-sm">{f.due}</Td>
                        <Td>
                          <Chip tone={statusTone(f.status)} dot>
                            {f.status === "Overdue" ? "Late" : f.status}
                          </Chip>
                        </Td>
                        <Td>
                          <div
                            className="flex items-center justify-end gap-1"
                            onClick={(event) => event.stopPropagation()}
                          >
                            <RowMenu
                              items={[
                                { label: "Edit / reschedule", onSelect: () => setForm({ mode: "edit", row: f }) },
                                closed ? null : { label: "Log outcome", onSelect: () => setDone(f) },
                                closed ? null : { label: "Cancel", danger: true, onSelect: () => setCancel(f) }
                              ]}
                            />
                          </div>
                        </Td>
                      </tr>
                      {expandedFollowUp === f.id && f.history.length > 1 ? (
                        <tr key={`${f.id}-follow-up-info`}>
                          <td colSpan={8} className="p-0">
                            <PastFollowUps row={f} />
                          </td>
                        </tr>
                      ) : null}
                    </>
                  );
                })
              )}
            </tbody>
          </TableShell>
        </>
      )}

      <FollowUpForm
        open={Boolean(form)}
        mode={form?.mode}
        row={form?.row}
        lookups={lookups}
        onClose={() => setForm(null)}
      />
      <CompleteForm
        open={Boolean(done)}
        row={done}
        outcomes={lookups.outcomes}
        onClose={() => setDone(null)}
      />
      <ConfirmModal
        open={Boolean(cancel)}
        title="Cancel follow-up"
        confirmLabel="Cancel follow-up"
        message={cancel ? `Cancel the ${cancel.channel.toLowerCase()} with ${cancel.lead}?` : ""}
        onClose={() => setCancel(null)}
        onConfirm={() => crud.followUps.cancel(cancel.id)}
      />
    </AppShell>
  );
}
