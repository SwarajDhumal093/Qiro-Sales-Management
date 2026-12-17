import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Activity, CheckCircle2, Circle, Clock, Eye, Plus, RefreshCw } from "lucide-react";
import { AppShell, GhostButton, TableShell, Td, Th } from "../components/crm/AppShell";
import { leadTemperature } from "../components/crm/ui-bits";
import { SalespersonFilter } from "../components/crm/SalespersonFilter";
import {
  EmptyRow,
  Field,
  FilterPills,
  Input,
  Modal,
  PrimaryButton,
  SearchField,
  Select,
  SubtleButton
} from "../components/crm/form";
import { currency } from "../lib/crm-data";
import {
  crud,
  invalidate,
  useLeadDeals,
  useLeadFollowUps,
  useLeadQuotations,
  useLeadSales,
  useLookups,
  usePipeline,
  useProformas
} from "../lib/crm-store";
import { filterBySalesperson, getSalespeople } from "../lib/salespeople";
import { LeadForm } from "./Leads";
import { useAuth } from "../lib/auth";

const STAGE_OPTIONS = [
  { key: "New", code: "NEW", badge: "bg-sky-50 text-sky-700 ring-sky-600/20" },
  { key: "Forwarded", code: "FORWARDED", badge: "bg-emerald-50 text-emerald-700 ring-emerald-600/20" },
  { key: "In Progress", code: "IN_PROGRESS", badge: "bg-indigo-50 text-indigo-700 ring-indigo-600/20" },
  { key: "Quotation Sent", code: "QUOTATION_SENT", badge: "bg-violet-50 text-violet-700 ring-violet-600/20" },
  { key: "PO from Client", code: "PO_RECEIVED", badge: "bg-teal-50 text-teal-700 ring-teal-600/20" },
  { key: "Order Confirmed", code: "ORDER_CONFIRMED", badge: "bg-amber-50 text-amber-700 ring-amber-600/20" },
  { key: "Dispatched", code: "DISPATCHED", badge: "bg-cyan-50 text-cyan-700 ring-cyan-600/20" },
  { key: "Completed", code: "COMPLETED", badge: "bg-green-50 text-green-700 ring-green-600/20" },
  { key: "Cancelled", code: "CANCELLED", badge: "bg-rose-50 text-rose-700 ring-rose-600/20" }
];

const PIPELINE_FILTERS = ["All", ...STAGE_OPTIONS.map((s) => s.key)];

const TEMP_BADGE = {
  Hot: "bg-rose-50 text-rose-700 ring-rose-600/20",
  Warm: "bg-amber-50 text-amber-700 ring-amber-600/20",
  Cold: "bg-blue-50 text-blue-700 ring-blue-600/20"
};

const fmtDateTime = (iso) => {
  if (!iso) return "";
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return "";
  return dt.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit"
  });
};

function LeadLifecycleTimeline({ lead }) {
  const {user}=useAuth();
  const isSales = user?.role === "SALES_PERSON";
  const leadId = lead?.id;
  const { data: followUps } = useLeadFollowUps(leadId);
  const { data: deals } = useLeadDeals(leadId);
  const { data: quotations } = useLeadQuotations(leadId);
  const { data: sales } = useLeadSales(leadId);
  const { data: allProformas } = useProformas();

  const proformas = useMemo(
    () => allProformas.filter((p) => String(p.lead_id) === String(leadId)),
    [allProformas, leadId]
  );

  const raw = lead?.raw ?? {};
  const completedFu = followUps.find(f => String(f.status).toUpperCase() === "COMPLETED");
  const latestFu = completedFu || followUps[0];
  const fullyPaid = sales.length > 0 && sales.every(s => String(s.payment_status).toUpperCase() === "PAID" && Number(s.amount_paid) >= Number(s.final_amount));
  const latestQuote = quotations[0];
  const latestProforma = proformas[0];
  const latestDeal = deals[0];
  const latestSale = sales[0];
  const stage = lead?.stage || "New";

  const steps = [
    {
      title: "1. Lead Received",
      done: true,
      time: raw.created_at,
      detail: `${lead?.name}${lead?.company && lead.company !== "—" ? ` (${lead.company})` : ""} · Source: ${lead?.source || "Direct"}`
    },
    {
      title: "2. Assigned to Sales Executive",
      done: Boolean(raw.assigned_to || (lead?.owner && lead.owner !== "Unassigned")),
      time: raw.updated_at,
      detail: lead?.owner && lead.owner !== "Unassigned" ? `Assigned to ${lead.owner}` : "Pending assignment"
    },
    {
      title: "3. Client Call & Follow-up",
      done: Boolean(completedFu),
      inProgress: !completedFu && followUps.some(f => String(f.status).toUpperCase() !== "CANCELLED"),
      time: completedFu?.completed_at || latestFu?.scheduled_at,
      detail: latestFu
        ? `${latestFu.follow_up_type} — ${latestFu.notes || latestFu.outcome || "Scheduled"}`
        : raw.first_call_notes || "No follow-up logged yet"
    },
    {
      title: "4. Quotation Generated & Sent",
      done: quotations.some((q) => ["SENT", "ACCEPTED"].includes(String(q.status).toUpperCase())),
      inProgress: quotations.length > 0 && !quotations.some((q) => ["SENT", "ACCEPTED"].includes(String(q.status).toUpperCase())),
      time: latestQuote?.sent_at || latestQuote?.created_at,
      detail: latestQuote
        ? `${latestQuote.quotation_number} · ${currency(Number(latestQuote.total_amount || 0))} · Status: ${latestQuote.status}`
        : "No quotation created yet"
    },
    {
      title: "5. Order Confirmation & Optional Proforma",
      done:
        ["PO from Client", "Order Confirmed", "Dispatched", "Completed"].includes(stage) ||
        sales.length > 0 ||
        proformas.length > 0 ||
        Boolean(latestDeal),
      time: latestProforma?.created_at || latestSale?.sale_date || latestSale?.created_at || latestDeal?.updated_at,
      detail: latestProforma
        ? `Proforma ${latestProforma.proforma_number} · ${currency(Number(latestProforma.payable_amount || 0))} (${latestProforma.status})`
        : sales.length > 0
          ? "Optional proforma skipped · Order confirmed & invoice issued"
          : latestDeal
            ? `${latestDeal.title} · Stage: ${latestDeal.stage}`
            : "Optional proforma or awaiting order confirmation"
    },
    {
      title: "6. Invoice Issued & Payment",
      done: fullyPaid,
      inProgress: sales.length > 0 && !fullyPaid,
      time: latestSale?.sale_date || latestSale?.created_at,
      detail: latestSale
        ? `${latestSale.invoice_number} · ${currency(Number(latestSale.final_amount || 0) + Number(latestSale.advance_credit || 0))} (${latestSale.payment_status})`
        : "No invoice generated yet"
    },
    {
      title: "7. Deal Completed",
      done: stage === "Completed",
      time: stage === "Completed" ? raw.updated_at : null,
      detail: stage === "Completed" ? "Full payment recorded and deal closed" : "Pending closure"
    }
  ];

  return (
    <ol className="relative space-y-3 border-l-2 border-[#CBD5E1] pl-6">
      {steps.filter((step,i) => !isSales || i !== 1).map((step,index) => (
        <li key={step.title} className="relative">
          <span
            className={`absolute -left-[33px] flex h-6 w-6 items-center justify-center rounded-full border-2 bg-white ${
              step.done
                ? "border-emerald-500 text-emerald-600"
                : step.inProgress
                  ? "border-violet-600 text-violet-600"
                  : "border-slate-300 text-slate-300"
            }`}
          >
            {step.done ? (
              <CheckCircle2 className="h-4 w-4" />
            ) : step.inProgress ? (
              <Clock className="h-3.5 w-3.5" />
            ) : (
              <Circle className="h-3 w-3" />
            )}
          </span>
          <div
            className={`rounded-xl border p-3 ${
              step.done
                ? "border-emerald-200 bg-emerald-50/40"
                : step.inProgress
                  ? "border-violet-200 bg-violet-50/40"
                  : "border-[#E2E8F0] bg-[#F8FAFC]"
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold text-[#0F172A]">{isSales ? `${index+1}. ${step.title.replace(/^\d+\. /,"")}` : step.title}</span>
              {step.time && (
                <span className="text-[11px] text-[#64748B]">{fmtDateTime(step.time)}</span>
              )}
            </div>
            <p className="mt-1 text-xs text-[#64748B]">{step.detail}</p>
          </div>
        </li>
      ))}
    </ol>
  );
}

function ViewStatusModal({ lead, onClose, onSaved }) {
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  if (!lead) return null;

  const currentCode = STAGE_OPTIONS.find((s) => s.key === lead.stage)?.code || String(lead.raw?.status || "NEW").toUpperCase();

  const applyStage = async (stageCode) => {
    setBusy(true);
    setError("");
    try {
      await crud.leads.setStatus(lead.id, stageCode);
      onSaved?.(`Updated ${lead.name} to ${STAGE_OPTIONS.find((s) => s.code === stageCode)?.key || stageCode}.`);
    } catch (err) {
      setError(err.message || "Failed to update status");
    } finally {
      setBusy(false);
    }
  };

  const saveRemark = async (e) => {
    e.preventDefault();
    if (!note.trim()) return;
    setBusy(true);
    setError("");
    try {
      await crud.activities.create({
        lead_id: lead.id,
        activity_type: "NOTE",
        subject: `Status Note (${lead.stage})`,
        description: note.trim()
      });
      setNote("");
      onSaved?.(`Remark saved for ${lead.name}.`);
    } catch (err) {
      setError(err.message || "Failed to save remark");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={Boolean(lead)}
      wide
      title={`Lead Status — ${lead.name}`}
      onClose={onClose}
      footer={
        <>
          <Link to={`/leads/${lead.id}`}>
            <SubtleButton type="button">Open Full Lead Page</SubtleButton>
          </Link>
          <PrimaryButton type="button" onClick={onClose}>
            Close
          </PrimaryButton>
        </>
      }
    >
      <div className="space-y-5">
        {error && (
          <p className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">
            {error}
          </p>
        )}

        <div>
          <p className="mb-2.5 text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
            Change Lead Stage / Status
          </p>
          <div className="flex flex-wrap gap-2">
            {STAGE_OPTIONS.map((st) => {
              const active = currentCode === st.code || lead.stage === st.key;
              return (
                <button
                  key={st.code}
                  type="button"
                  disabled={busy}
                  onClick={() => applyStage(st.code)}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-all ${
                    active
                      ? "border-[#18476C] bg-[#18476C] text-white shadow-xs"
                      : "border-[#CBD5E1] bg-[#F8FAFC] text-[#334155] hover:border-[#18476C] hover:bg-white"
                  }`}
                >
                  {active && <CheckCircle2 className="size-3.5" />}
                  {st.key}
                </button>
              );
            })}
          </div>
        </div>

        <form onSubmit={saveRemark} className="flex flex-col gap-2 sm:flex-row">
          <Input
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Status note"
            className="flex-1"
          />
          <PrimaryButton type="submit" busy={busy} disabled={!note.trim()}>
            Save Remark
          </PrimaryButton>
        </form>

        <div>
          <p className="mb-3 text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
            Deal Lifecycle Milestones
          </p>
          <LeadLifecycleTimeline lead={lead} />
        </div>
      </div>
    </Modal>
  );
}

function QuickUpdateModal({ open, leads, onClose, onSaved }) {
  const [leadId, setLeadId] = useState(leads[0]?.id ? String(leads[0].id) : "");
  const [statusCode, setStatusCode] = useState("IN_PROGRESS");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  if (!open) return null;

  const targetLead = leads.find((l) => String(l.id) === String(leadId)) || leads[0];

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!targetLead) return;
    setBusy(true);
    setError("");
    try {
      await crud.leads.setStatus(targetLead.id, statusCode);
      if (note.trim()) {
        await crud.activities.create({
          lead_id: targetLead.id,
          activity_type: "NOTE",
          subject: `Status Update (${statusCode})`,
          description: note.trim()
        });
      }
      setNote("");
      onSaved?.(`Updated ${targetLead.name} status.`);
      onClose();
    } catch (err) {
      setError(err.message || "Failed to update status");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open={open} title="Update Lead Status" onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <p className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">
            {error}
          </p>
        )}
        <Field label="Select Lead" required>
          <Select value={targetLead?.id ?? ""} onChange={(e) => setLeadId(e.target.value)} required>
            {leads.map((l) => (
              <option key={l.id} value={l.id}>
                {l.name} {l.company && l.company !== "—" ? `· ${l.company}` : ""} ({l.stage})
              </option>
            ))}
          </Select>
        </Field>
        <Field label="New Status" required>
          <Select value={statusCode} onChange={(e) => setStatusCode(e.target.value)} required>
            {STAGE_OPTIONS.map((st) => (
              <option key={st.code} value={st.code}>
                {st.key}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Remark (optional)">
          <Input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Add a status note…" />
        </Field>
        <div className="flex justify-end gap-2 border-t border-border pt-4">
          <SubtleButton type="button" onClick={onClose}>
            Cancel
          </SubtleButton>
          <PrimaryButton type="submit" busy={busy}>
            Save Status
          </PrimaryButton>
        </div>
      </form>
    </Modal>
  );
}

export default function Pipeline() {
  const { leads, loading } = usePipeline();
  const { users, sources } = useLookups();
  const { user } = useAuth();
  const [createOpen, setCreateOpen] = useState(false);
  const [updateModalOpen, setUpdateModalOpen] = useState(false);
  const [viewedLeadId, setViewedLeadId] = useState(null);
  const [stageFilter, setStageFilter] = useState("All");
  const [query, setQuery] = useState("");
  const [selectedSalespersonId, setSelectedSalespersonId] = useState("");
  const [toast, setToast] = useState("");

  const isAdmin = String(user?.role ?? "").toUpperCase() === "ADMIN";
  const salespeople = useMemo(() => getSalespeople(users), [users]);
  const selectedSalesperson = salespeople.find(
    (person) => String(person.id) === selectedSalespersonId
  );

  const visibleLeads = useMemo(() => {
    const q = query.trim().toLowerCase();
    const assignedLeads = isAdmin ? filterBySalesperson(leads, selectedSalesperson) : leads;
    return assignedLeads.filter(
      (lead) =>
        (!q ||
          [lead.name, lead.company, lead.email, lead.phone, lead.owner, lead.source, lead.stage]
            .join(" ")
            .toLowerCase()
            .includes(q)) &&
        (stageFilter === "All" || lead.stage === stageFilter)
    );
  }, [leads, query, stageFilter, selectedSalesperson, isAdmin]);

  const viewedLead = useMemo(
    () => leads.find((l) => l.id === viewedLeadId) || null,
    [leads, viewedLeadId]
  );

  const assignable = users.filter((u) =>
    ["SALES_PERSON", "SALES_MANAGER"].includes(String(u.role).toUpperCase().replace(/\s+/g, "_"))
  );

  return (
    <AppShell
      title="Pipeline"
      actions={
        <div className="qiro-filter-bar flex w-full flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-white p-3.5 shadow-2xs">
          <div className="flex flex-wrap items-center gap-3">
            <SearchField
              value={query}
              onChange={setQuery}
              placeholder="Search"
              className="w-full sm:w-64"
            />
            {isAdmin && (
              <SalespersonFilter
                users={users}
                value={selectedSalespersonId}
                onChange={setSelectedSalespersonId}
              />
            )}
            <FilterPills
              options={PIPELINE_FILTERS}
              value={stageFilter}
              onChange={setStageFilter}
              label="Filter by status"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <GhostButton onClick={() => invalidate()}>
              <RefreshCw className="size-4" /> Refresh
            </GhostButton>
            <button
              type="button"
              onClick={() => setCreateOpen(true)}
              className="inline-flex h-10 items-center gap-2 rounded-xl border border-[#18476C]/30 bg-[#E7EEF4] px-4 text-sm font-semibold text-[#18476C] transition-colors hover:bg-[#DCE7F0]"
            >
              <Plus className="size-4" /> New lead
            </button>
            <button
              type="button"
              disabled={visibleLeads.length === 0}
              onClick={() => setUpdateModalOpen(true)}
              className="brand-surface inline-flex h-10 items-center gap-2 rounded-xl px-4 text-sm font-semibold text-primary-foreground disabled:opacity-50"
            >
              <Activity className="size-4" /> Update Lead Status
            </button>
          </div>
        </div>
      }
    >
      {toast && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-semibold text-emerald-800">
          {toast}
        </div>
      )}

      <TableShell>
        <thead>
          <tr>
            <Th>Lead ID</Th>
            <Th>Client</Th>
            <Th>Salesperson</Th>
            <Th>Priority</Th>
            <Th>Current Status</Th>
            <Th className="text-right">Value</Th>
            <Th className="text-right">Action</Th>
          </tr>
        </thead>
        <tbody>
          {visibleLeads.length === 0 ? (
            <EmptyRow
              colSpan={7}
              message={loading ? "Loading pipeline…" : "No leads match the selected filters."}
            />
          ) : (
            visibleLeads.map((l) => {
              const stageCfg = STAGE_OPTIONS.find((s) => s.key === l.stage) || STAGE_OPTIONS[0];
              const temp = leadTemperature(l);
              const tempCls = TEMP_BADGE[temp] || TEMP_BADGE.Warm;
              return (
                <tr key={l.id} className="transition-colors hover:bg-[#F8FAFC]">
                  <Td>
                    <p className="numeric font-bold text-[#18476C]">LD-{String(l.id).padStart(4, "0")}</p>
                    <p className="text-[11px] text-[#64748B]">{fmtDateTime(l.raw?.created_at || l.updatedAt)}</p>
                  </Td>
                  <Td>
                    <p className="font-semibold text-[#0F172A]">{l.name}</p>
                    <p className="text-xs text-[#64748B]">
                      {l.email !== "—" ? l.email : l.phone}
                      {l.company && l.company !== "—" ? ` • ${l.company}` : ""}
                    </p>
                  </Td>
                  <Td className="text-sm font-medium text-[#334155]">{l.owner}</Td>
                  <Td>
                    <span className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-0.5 text-[11px] font-semibold ring-1 ring-inset ${tempCls}`}>
                      <span className="h-1.5 w-1.5 rounded-full bg-current" />
                      {temp}
                    </span>
                  </Td>
                  <Td>
                    <span className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-0.5 text-[11px] font-semibold ring-1 ring-inset ${stageCfg.badge}`}>
                      <span className="h-1.5 w-1.5 rounded-full bg-current" />
                      {l.stage}
                    </span>
                  </Td>
                  <Td className="numeric text-right font-bold text-[#0F172A]">{currency(l.value)}</Td>
                  <Td className="text-right">
                    <button
                      type="button"
                      onClick={() => setViewedLeadId(l.id)}
                      className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#18476C] px-3 text-xs font-semibold text-white shadow-2xs transition-colors hover:bg-[#123954]"
                    >
                      <Eye className="size-3.5" /> View Status
                    </button>
                  </Td>
                </tr>
              );
            })
          )}
        </tbody>
      </TableShell>

      <ViewStatusModal
        lead={viewedLead}
        onClose={() => setViewedLeadId(null)}
        onSaved={(msg) => setToast(msg)}
      />

      <QuickUpdateModal
        open={updateModalOpen}
        leads={visibleLeads}
        onClose={() => setUpdateModalOpen(false)}
        onSaved={(msg) => setToast(msg)}
      />

      <LeadForm
        open={createOpen}
        mode="create"
        lead={null}
        users={assignable}
        sources={sources}
        currentUser={user}
        defaultStatus="NEW"
        onClose={() => setCreateOpen(false)}
      />
    </AppShell>
  );
}
