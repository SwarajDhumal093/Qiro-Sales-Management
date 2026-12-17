import { LeadLocationFields, LeadLocationSummary, readLocationFields } from "../components/crm/LeadLocationFields";
import { useAuth } from "../lib/auth";
import { useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import {
  ArrowLeft,
  Plus,
  Phone,
  Mail,
  MessageCircle,
  CalendarCheck2,
  Building2,
  Globe,
  User2,
  Paperclip,
  Share2,
  FileDown,
  FileCheck,
  FileText,
  Trash2,
  Pencil,
  Send
} from "lucide-react";
import { AppShell, GhostButton } from "../components/crm/AppShell";
import {
  Avatar,
  Chip,
  Panel,
  initialsOf,
  leadTemperature,
  leadTemperatureTone,
  statusTone
} from "../components/crm/ui-bits";
import {
  Field,
  FormModal,
  Input,
  Select,
  Textarea,
  formValues,
  toDateInput,
  toLocalInput
} from "../components/crm/form";
import { currency } from "../lib/crm-data";
import {
  buildDynamicQuotationPdf,
  downloadAttachment,
  humanSize,
  removeAttachment,
  shareQuotationPdf
} from "../lib/quotation";
import {
  crud,
  dateTimeLabel,
  titleCase,
  useLeadDeals,
  useLeadQuotations,
  useLeadFollowUps,
  useLeadRecord,
  useLookups
} from "../lib/crm-store";
import { QuotationBuilderModal } from "./Quotations";

const LEAD_STATUSES = [
  { value: "NEW", label: "New" },
  { value: "REFERENCED", label: "Referenced" },
  { value: "ADMIN", label: "Admin" },
  { value: "FORWARDED", label: "Forwarded" },
  { value: "IN_PROGRESS", label: "In Progress" },
  { value: "QUOTATION_SENT", label: "Quotation Sent" },
  { value: "PO_RECEIVED", label: "PO from Client" },
  { value: "ORDER_CONFIRMED", label: "Order Confirmed" },
  { value: "DISPATCHED", label: "Dispatched" },
  { value: "COMPLETED", label: "Completed" },
  { value: "CANCELLED", label: "Cancelled" }
];

const DEAL_STAGES = [
  "QUALIFIED",
  "PROPOSAL",
  "DEMO",
  "NEGOTIATION",
  "CLOSED_WON",
  "CLOSED_LOST"
];

const FOLLOW_UP_TYPES = ["CALL", "EMAIL", "WHATSAPP", "OTHER"];
const MEETING_TYPES = ["MEETING", "DEMO"];

const typeIcon = {
  CALL: Phone,
  EMAIL: Mail,
  WHATSAPP: MessageCircle,
  MEETING: CalendarCheck2,
  DEMO: CalendarCheck2
};

const fuTone = (status) =>
  ({ COMPLETED: "success", CANCELLED: "muted", PENDING: "info" }[String(status).toUpperCase()] ??
  statusTone(titleCase(status)));

/* ---------- forms ---------- */

function LeadInfoForm({ open, lead, sources, onClose }) {
  return (
    <FormModal
      key={`lead-info-${lead?.id}-${open}`}
      open={open}
      wide
      title="Edit lead information"
      description="Update contact details and the initial discovery discussion."
      submitLabel="Save changes"
      onClose={onClose}
      onSubmit={async (fd) => {
        const body = readLocationFields(fd, formValues(fd));
        if (body.source_id) body.source_id = Number(body.source_id);
        await crud.leads.update(lead.id, body);
      }}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Company name">
          <Input name="company" defaultValue={lead?.company ?? ""} />
        </Field>
        <Field label="Client name" required>
          <Input
            name="full_name"
            required
            defaultValue={[lead?.first_name, lead?.last_name].filter(Boolean).join(" ")}
          />
        </Field>
        <Field label="Email">
          <Input type="email" name="email" defaultValue={lead?.email ?? ""} />
        </Field>
        <Field label="Mobile number"><Input name="phone" defaultValue={lead?.phone ?? ""} /></Field>
        <Field label="WhatsApp number">
          <Input name="whatsapp" defaultValue={lead?.whatsapp ?? ""} />
        </Field>
        <Field label="Website">
          <Input name="website" defaultValue={lead?.website ?? ""} />
        </Field>
        <Field label="Source">
          <Select name="source_id" defaultValue={lead?.source_id ?? ""}>
            <option value="">Not set</option>
            {sources.map((source) => (
              <option key={source.id} value={source.id}>
                {source.name ?? source.source_name ?? `Source ${source.id}`}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Status">
          <Input name="contact_status" defaultValue={lead?.contact_status || "New"} maxLength={120} required />
        </Field>
        <Field label="Interest status">
          <Select name="engagement_status" defaultValue={lead?.engagement_status || "NOT_CONNECTED"} required>
            {["LEAD_PROGRESS","QUOTED"].includes(lead?.engagement_status) && <option value={lead.engagement_status}>{titleCase(lead.engagement_status)} (previous)</option>}
            <option value="INTERESTED">Interested</option>
            <option value="LEAST_INTERESTED">Least Interested</option>
            <option value="NOT_INTERESTED">Not Interested</option>
            <option value="NOT_CONNECTED">Not Connected</option>
          </Select>
        </Field>
        <Field label="Lead interest" required>
          <Select
            name="temperature"
            defaultValue={lead?.temperature ? String(lead.temperature).toUpperCase() : leadTemperature(lead).toUpperCase()}
            required
          >
            <option value="" disabled>Select lead interest</option>
            <option value="HOT">Hot</option>
            <option value="WARM">Warm</option>
            <option value="COLD">Cold</option>
          </Select>
        </Field>
        <Field label="Middleman name">
          <Input name="middleman_name" defaultValue={lead?.middleman_name ?? ""} />
        </Field>
        <Field label="First call discussion" className="sm:col-span-2">
          <Textarea name="first_call_notes" defaultValue={lead?.first_call_notes ?? ""} />
        </Field>
      {open && <LeadLocationFields value={lead?.client_location} edit />}
      </div>
    </FormModal>
  );
}

function TouchForm({ open, leadId, kind, row, users, onClose }) {
  const {user} = useAuth();
  const raw = row ?? {};
  const meeting = kind === "meeting";
  const types = meeting ? MEETING_TYPES : FOLLOW_UP_TYPES;

  return (
    <FormModal
      key={`${kind}-${raw.id ?? "new"}-${open}`}
      open={open}
      wide
      title={
        raw.id
          ? meeting
            ? "Reschedule meeting"
            : "Reschedule follow-up"
          : meeting
            ? "Schedule meeting"
            : "Schedule follow-up"
      }
      description={
        meeting ? "Book a meeting or demo with this lead." : "Plan the next touch with this lead."
      }
      submitLabel={raw.id ? "Save changes" : "Schedule"}
      onClose={onClose}
      onSubmit={async (fd) => {
        const body = formValues(fd);
        body.lead_id = Number(leadId);
        if (body.assigned_to) body.assigned_to = Number(body.assigned_to);
        if (body.scheduled_at) body.scheduled_at = new Date(body.scheduled_at).toISOString();
        if (raw.id) await crud.followUps.update(raw.id, body);
        else await crud.followUps.create(body);
      }}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Type" required>
          <Select name="follow_up_type" defaultValue={raw.follow_up_type ?? types[0]}>
            {types.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="When" required>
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
          <Textarea
            name="notes"
            defaultValue={raw.notes ?? ""}
            placeholder={meeting ? "Meeting plan, location or meeting link…" : "What should you discuss?"}
          />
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
      title="Log outcome"
      description={row ? `${row.follow_up_type} — ${dateTimeLabel(row.scheduled_at)}` : ""}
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
          <Field label="Outcome">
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

function DealForm({ open, leadId, deal, users, onClose }) {
  const raw = deal ?? {};
  return (
    <FormModal
      key={`deal-${raw.id ?? "new"}-${open}`}
      open={open}
      wide
      title={raw.id ? "Edit quotation / deal" : "New quotation / deal"}
      description="Quote the value and expected close for this lead."
      submitLabel={raw.id ? "Save changes" : "Create"}
      onClose={onClose}
      onSubmit={async (fd) => {
        const body = formValues(fd);
        if (body.amount) body.amount = Number(body.amount);
        if (body.assigned_to) body.assigned_to = Number(body.assigned_to);
        if (raw.id) await crud.deals.update(raw.id, body);
        else await crud.deals.create({ ...body, lead_id: Number(leadId) });
      }}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Title" required className="sm:col-span-2">
          <Input name="title" required autoFocus defaultValue={raw.title ?? ""} />
        </Field>
        <Field label="Amount (₹)" required>
          <Input type="number" min="0" step="1" name="amount" required defaultValue={raw.amount ?? ""} />
        </Field>
        <Field label="Stage">
          <Select name="stage" defaultValue={raw.stage ?? "QUALIFIED"}>
            {DEAL_STAGES.filter((s) => s !== "CLOSED_LOST").map((s) => (
              <option key={s} value={s}>
                {s.replace(/_/g, " ")}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Expected close">
          <Input
            type="date"
            name="expected_close_date"
            defaultValue={toDateInput(raw.expected_close_date)}
          />
        </Field>
        {raw.id ? null : (
          <Field label="Assigned to">
            <Select name="assigned_to" defaultValue="">
              <option value="">Me</option>
              {users.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name} · {u.role}
                </option>
              ))}
            </Select>
          </Field>
        )}
        <Field label="Description" className="sm:col-span-2">
          <Textarea name="description" defaultValue={raw.description ?? ""} />
        </Field>
      </div>
    </FormModal>
  );
}

function LostForm({ open, deal, onClose }) {
  return (
    <FormModal
      key={`lost-${deal?.id}-${open}`}
      open={open}
      title="Close deal as lost"
      description="A reason is required before a deal can be marked lost."
      submitLabel="Mark lost"
      onClose={onClose}
      onSubmit={async (fd) => {
        const reason = String(fd.get("lost_reason") ?? "").trim();
        if (!reason) throw new Error("Add a reason");
        await crud.deals.setStage(deal.id, "CLOSED_LOST", { lost_reason: reason });
      }}
    >
      <Field label="Reason" required>
        <Textarea name="lost_reason" required placeholder="Budget, competitor, no response…" />
      </Field>
    </FormModal>
  );
}

/* ---------- section shell ---------- */

function Section({ title, action, children }) {
  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-display text-lg font-extrabold">{title}</h2>
        {action}
      </div>
      <div className="space-y-3">{children}</div>
    </section>
  );
}

function AddButton({ children, onClick }) {
  return (
    <button
      onClick={onClick}
      className="brand-surface inline-flex h-10 items-center gap-2 rounded-xl px-4 text-sm font-semibold text-primary-foreground"
    >
      <Plus className="size-4" /> {children}
    </button>
  );
}

function TouchCard({ row, onComplete, onCancel, onEdit }) {
  const Icon = typeIcon[String(row.follow_up_type).toUpperCase()] ?? Phone;
  const open = !["COMPLETED", "CANCELLED"].includes(String(row.status).toUpperCase());
  return (
    <div className="panel p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="flex items-center gap-2 font-display text-base font-extrabold">
            <span className="grid size-7 place-items-center rounded-lg bg-accent text-accent-foreground">
              <Icon className="size-3.5" />
            </span>
            {row.follow_up_type} — {dateTimeLabel(row.scheduled_at)}
          </p>
          <p className="mt-1.5 flex items-center gap-2 text-sm text-muted-foreground">
            Assigned to {row.assigned_user ?? "—"}
            <Chip tone={fuTone(row.status)} dot>
              {String(row.status).toLowerCase() === "overdue" ? "Late" : titleCase(row.status)}
            </Chip>
          </p>
          {row.notes ? <p className="mt-2 text-sm">{row.notes}</p> : null}
          {row.first_call_notes ? (
            <p className="mt-2 text-sm text-muted-foreground">
              <span className="font-semibold text-foreground">First call discussion:</span> {row.first_call_notes}
            </p>
          ) : null}
          {row.outcome ? (
            <p className="mt-1 text-sm text-muted-foreground">
              <span className="font-semibold text-foreground">Outcome:</span> {row.outcome}
            </p>
          ) : null}
        </div>
        {open ? (
          <div className="flex items-center gap-2">
            <GhostButton onClick={() => onEdit(row)}>Reschedule</GhostButton>
            <GhostButton onClick={() => onComplete(row)}>Mark Complete</GhostButton>
            <button
              onClick={() => onCancel(row)}
              className="inline-flex h-10 items-center rounded-xl border border-destructive/40 px-4 text-sm font-semibold text-destructive transition-colors hover:bg-destructive/10"
            >
              Cancel
            </button>
          </div>
        ) : null}
      </div>
    </div>
  );
}


function QuotationRecordCard({ quotation, onShare, onSendEmail, onConvert, onDelete }) {
  const [busy, setBusy] = useState(false);
  const [converting, setConverting] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState(null);

  const download = () => {
    const doc = buildDynamicQuotationPdf(quotation);
    doc.save(`Quotation-${quotation.quotation_number || "Document"}.pdf`);
  };

  const share = async () => {
    setBusy(true);
    setError(null);
    try {
      await onShare(quotation);
    } catch (err) {
      setError(err.message || "Failed to share quotation");
    } finally {
      setBusy(false);
    }
  };

  const send = async () => {
    setSending(true);
    setError(null);
    try {
      await onSendEmail(quotation);
    } catch (err) {
      setError(err.message || "Failed to send quotation email");
    } finally {
      setSending(false);
    }
  };

  const convert = async () => {
    setConverting(true);
    setError(null);
    try {
      await onConvert(quotation);
    } catch (err) {
      setError(err.message || "Failed to accept quotation");
    } finally {
      setConverting(false);
    }
  };

  const remove = async () => {
    if (!window.confirm(`Delete quotation #${quotation.quotation_number}? This cannot be undone.`)) return;
    setDeleting(true);
    setError(null);
    try {
      await onDelete(quotation.id);
    } catch (err) {
      setError(err.message || "Failed to delete quotation");
      setDeleting(false);
    }
  };

  return (
    <div className="panel p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="font-display text-base font-extrabold">
            {quotation.quotation_number} · {quotation.quotation_type || "Quotation"}
          </p>
          <p className="mt-1 text-sm text-muted-foreground">
            {quotation.subject || "Quotation"} · {currency(Number(quotation.total_amount || 0))}
          </p>
          <p className="mt-2 text-xs text-muted-foreground">
            Created {new Date(quotation.created_at).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" })}
            {quotation.email_sent_at ? ` · Sent ${new Date(quotation.email_sent_at).toLocaleString("en-IN", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" })}` : ""}
          </p>
        </div>
        <Chip tone={quotation.status === "SENT" || quotation.status === "ACCEPTED" ? "success" : "info"} dot>
          {quotation.status || "DRAFT"}
        </Chip>
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-border pt-4">
        <GhostButton onClick={download}><FileDown className="size-4" /> Download PDF</GhostButton>
        <GhostButton onClick={share} disabled={busy}>
          <Share2 className="size-4" /> {busy ? "Sharing…" : "Share"}
        </GhostButton>
        <GhostButton onClick={send} disabled={sending}>
          <Send className="size-4" /> {sending ? "Sending…" : "Send by email"}
        </GhostButton>
        <GhostButton
          onClick={convert}
          disabled={converting || quotation.status === "ACCEPTED"}
          title={quotation.status === "ACCEPTED" ? "Accepted — create the invoice from the Invoices tab" : "Mark as Accepted"}
        >
          <FileCheck className="size-4" />
          {converting ? "Accepting…" : quotation.status === "ACCEPTED" ? "Accepted" : "Mark as Accepted"}
        </GhostButton>
        <GhostButton onClick={remove} disabled={deleting} className="text-destructive hover:text-destructive">
          <Trash2 className="size-4" /> {deleting ? "Deleting…" : "Delete"}
        </GhostButton>
      </div>
      {error ? <p className="mt-3 text-sm font-semibold text-destructive">{error}</p> : null}
    </div>
  );
}

/* ---------- page ---------- */

export default function LeadDetail() {
  const { id } = useParams();
  const { data: lead, loading, error } = useLeadRecord(id);
  const { data: touches } = useLeadFollowUps(id);
  const { data: deals } = useLeadDeals(id);
  const { data: quotations } = useLeadQuotations(id);
  const lookups = useLookups();
  const { users, outcomes, sources } = lookups;

  const [touchForm, setTouchForm] = useState(null); // { kind, row }
  const [complete, setComplete] = useState(null);
  const [dealForm, setDealForm] = useState(null);
  const [lost, setLost] = useState(null);
  const [leadInfoOpen, setLeadInfoOpen] = useState(false);
  const [quotationBuilderOpen, setQuotationBuilderOpen] = useState(false);

  const assignable = users.filter((u) =>
    ["SALES_PERSON", "SALES_MANAGER", "ADMIN"].includes(String(u.role).toUpperCase())
  );

  const { followUps, meetings } = useMemo(() => {
    const isMeeting = (t) => MEETING_TYPES.includes(String(t).toUpperCase());
    const sorted = [...touches].sort(
      (a, b) => new Date(b.scheduled_at).getTime() - new Date(a.scheduled_at).getTime()
    );
    return {
      followUps: sorted.filter((t) => !isMeeting(t.follow_up_type)),
      meetings: sorted.filter((t) => isMeeting(t.follow_up_type))
    };
  }, [touches]);

  const name =
    [lead?.first_name, lead?.last_name].filter(Boolean).join(" ") || lead?.email || `Lead ${id}`;

  if (!lead) {
    return (
      <AppShell title="Lead">
        <Panel>
          <p className="text-sm text-muted-foreground">
            {loading ? "Loading lead…" : error?.message ?? "This lead could not be loaded."}
          </p>
          <Link to="/leads" className="mt-4 inline-flex text-sm font-semibold text-primary">
            Back to leads
          </Link>
        </Panel>
      </AppShell>
    );
  }

  return (
    <AppShell
      title={lead.company?.trim() || name}
      actions={
        <>
          <Link to="/leads">
            <GhostButton>
              <ArrowLeft className="size-4" /> All leads
            </GhostButton>
          </Link>
          <Select
            className="w-[185px] font-semibold"
            value={lead.status ?? "NEW"}
            onChange={(e) => crud.leads.setStatus(lead.id, e.target.value)}
          >
            {LEAD_STATUSES.map((s) => (
              <option key={s.value} value={s.value}>
                {s.label}
              </option>
            ))}
          </Select>
        </>
      }
    >
      <Panel
        title="Lead information"
        action={
          <GhostButton onClick={() => setLeadInfoOpen(true)}>
            <Pencil className="size-4" /> Edit
          </GhostButton>
        }
      >
        <div className="flex flex-wrap items-start gap-6">
          <Avatar initials={initialsOf(lead.company?.trim() || name)} className="size-14 text-base" />
          <dl className="grid flex-1 gap-x-8 gap-y-4 sm:grid-cols-2 lg:grid-cols-3">
            {[
              { label: "Company name", value: lead.company || "—", icon: Building2 },
              { label: "Client name", value: name, icon: User2 },
              { label: "Email", value: lead.email || "—", icon: Mail },
              { label: "WhatsApp", value: lead.whatsapp || "—", icon: Phone },
              { label: "Website", value: lead.website || "—", icon: Globe },
              { label: "Source", value: lead.source || "Direct", icon: Globe },
              { label: "Middleman", value: lead.middleman_name || "—", icon: User2 },
              { label: "Assigned to", value: lead.assigned_user || "Unassigned", icon: User2 },
              {
                label: "Stage",
                value: titleCase(lead.status),
                icon: CalendarCheck2
              },
              {
                label: "Probability",
                value: (
                  <Chip tone={leadTemperatureTone(leadTemperature(lead))} dot>
                    {leadTemperature(lead)}
                  </Chip>
                ),
                icon: CalendarCheck2
              }
            ].map((f) => (
              <div key={f.label}>
                <dt className="text-[11px] font-bold uppercase tracking-[0.12em] text-muted-foreground">
                  {f.label}
                </dt>
                <dd className="mt-1 flex items-center gap-2 text-sm font-semibold">
                  <f.icon className="size-3.5 text-muted-foreground" /> {f.value}
                </dd>
              </div>
            ))}
          </dl>
        </div>
        {lead.first_call_notes ? (
          <div className="mt-5 rounded-xl border border-border bg-muted/30 p-4">
            <h3 className="text-sm font-bold">First call discussion</h3>
            <p className="mt-1 whitespace-pre-wrap text-sm text-muted-foreground">{lead.first_call_notes}</p>
          </div>
        ) : null}
        {lead.notes ? (
          <p className="mt-5 border-t border-border pt-4 text-sm text-muted-foreground">
            {lead.notes}
          </p>
        ) : null}
      </Panel>

      <Panel title="Lead locations"><LeadLocationSummary lead={lead}/></Panel>

      <LeadInfoForm
        open={leadInfoOpen}
        lead={lead}
        sources={sources}
        onClose={() => setLeadInfoOpen(false)}
      />

      <Section
        title="Follow-ups"
        description={`${followUps.length} logged`}
        action={<AddButton onClick={() => setTouchForm({ kind: "follow-up" })}>Schedule Follow-up</AddButton>}
      >
        {followUps.length === 0 ? (
          <Panel>
            <p className="text-sm text-muted-foreground">No follow-ups yet for this lead.</p>
          </Panel>
        ) : (
          followUps.map((row) => (
            <TouchCard
              key={row.id}
              row={row}
              onEdit={(r) => setTouchForm({ kind: "follow-up", row: r })}
              onComplete={setComplete}
              onCancel={(r) => crud.followUps.cancel(r.id)}
            />
          ))
        )}
      </Section>

      <Section
        title="Meetings"
        description={`${meetings.length} scheduled`}
        action={<AddButton onClick={() => setTouchForm({ kind: "meeting" })}>Schedule Meeting</AddButton>}
      >
        {meetings.length === 0 ? (
          <Panel>
            <p className="text-sm text-muted-foreground">No meetings or demos booked yet.</p>
          </Panel>
        ) : (
          meetings.map((row) => (
            <TouchCard
              key={row.id}
              row={row}
              onEdit={(r) => setTouchForm({ kind: "meeting", row: r })}
              onComplete={setComplete}
              onCancel={(r) => crud.followUps.cancel(r.id)}
            />
          ))
        )}
      </Section>

      <Section
        title="Quotation / Deal"
        description={`${deals.length} linked`}
        action={
          <div className="flex items-center gap-2">
            <AddButton onClick={() => setQuotationBuilderOpen(true)}>
              New Quotation
            </AddButton>
          </div>
        }
      >
        {quotations.length === 0 ? (
          <Panel>
            <p className="text-sm text-muted-foreground">
              No quotation raised yet. Create one when the lead is qualified.
            </p>
          </Panel>
        ) : (
          quotations.map((quotation) => (
            <QuotationRecordCard
              key={quotation.id}
              quotation={quotation}
              onShare={async (row) => {
                await shareQuotationPdf(row);
              }}
              onSendEmail={async (row) => {
                const recipient = row.customer_email || row.client_details?.email;
                if (!recipient) {
                  throw new Error("Add an email address to this lead before sending the quotation.");
                }
                const doc = buildDynamicQuotationPdf(row);
                await crud.quotations.sendEmail(row.id, {
                  pdf_base64: doc.output("datauristring"),
                  recipient_email: recipient
                });
              }}
              onConvert={async (row) => {
                if (row.status === "ACCEPTED") return;
                if (!window.confirm(`Mark quotation #${row.quotation_number} as accepted? It will then appear in the Invoices tab.`)) {
                  return;
                }
                await crud.quotations.accept(row.id);
              }}
              onDelete={async (quotationId) => {
                await crud.quotations.remove(quotationId);
              }}
            />
          ))
        )}
      </Section>

      <TouchForm
        open={Boolean(touchForm)}
        leadId={id}
        kind={touchForm?.kind}
        row={touchForm?.row}
        users={assignable}
        onClose={() => setTouchForm(null)}
      />
      <CompleteForm
        open={Boolean(complete)}
        row={complete}
        outcomes={outcomes}
        onClose={() => setComplete(null)}
      />
      <DealForm
        open={Boolean(dealForm)}
        leadId={id}
        deal={dealForm?.id ? dealForm : null}
        users={assignable}
        onClose={() => setDealForm(null)}
      />
      <LostForm open={Boolean(lost)} deal={lost} onClose={() => setLost(null)} />
      <QuotationBuilderModal
        key={`lead-${id}`}
        open={quotationBuilderOpen}
        initialLeadId={id}
        onClose={() => setQuotationBuilderOpen(false)}
        onSaved={() => setQuotationBuilderOpen(false)}
      />
    </AppShell>
  );
}
