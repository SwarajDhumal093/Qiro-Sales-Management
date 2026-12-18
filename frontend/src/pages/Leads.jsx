import { useStaffFilter, filterBySalesperson } from "../components/crm/useStaffFilter";
import { useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Filter, Download, Plus, Upload } from "lucide-react";
import { AppShell, GhostButton, TableShell, Td, Th } from "../components/crm/AppShell";
import {
  Avatar,
  Chip,
  initialsOf,
  interestStatusLabel,
  interestStatusTone,
  leadTemperature,
  leadTemperatureTone,
  stageTone
} from "../components/crm/ui-bits";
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
  formValues
} from "../components/crm/form";
import { currency } from "../lib/crm-data";
import { BulkBar, SelectTd, SelectTh, useSelection } from "../components/crm/bulk";
import { crud, useLeads, useLookups } from "../lib/crm-store";
import { useAuth } from "../lib/auth";
import InsertLeads from "./InsertLeads";
import {captureLeadOnSave} from "../lib/leadLocationConsent";
import { LeadLocationFields, readLocationFields } from "../components/crm/LeadLocationFields";

const NEW_LEAD_STATUSES = [
  { value: "NEW", label: "New" },
  { value: "REFERENCED", label: "Referenced" },
  { value: "ADMIN", label: "Admin" }
];

const ALL_STATUSES = [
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

const filters = ["All leads", "Unassigned", "New", "In Progress", "Quotation Sent", "Completed", "Cancelled"];

const csvEscape = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;

export function LeadForm({ open, mode, lead, users, sources, defaultStatus, currentUser, onClose }) {
  const raw = lead?.raw ?? {};
  const savedContact = raw.contact_status || "New";
  const [contactStatus, setContactStatus] = useState(["New", "Existing Contact"].includes(savedContact) ? savedContact : "Other");
  useEffect(() => {
    setContactStatus(["New", "Existing Contact"].includes(savedContact) ? savedContact : "Other");
  }, [savedContact, open]);
  const [sourceId, setSourceId] = useState(String(raw.source_id ?? ""));
  useEffect(() => {
    setSourceId(String(raw.source_id ?? ""));
  }, [raw.source_id, open]);
  const initialStatus = mode === "create"
    ? (NEW_LEAD_STATUSES.some((s) => s.value === defaultStatus) ? defaultStatus : "NEW")
    : (raw.status ?? defaultStatus ?? "NEW");
  const statusOptions = mode === "create" ? NEW_LEAD_STATUSES : ALL_STATUSES;
  const isAdmin = String(currentUser?.role ?? "").toUpperCase().replace(/\s+/g, "_") === "ADMIN";
  const selectedSource = sources.find((source) => String(source.id) === sourceId);
  const sourceName = selectedSource?.name ?? selectedSource?.source_name ?? "";
  const needsMiddlemanName = /^(middleman|referral)$/i.test(sourceName.trim());

  const submit = async (fd) => {
    const body = readLocationFields(fd, formValues(fd));
    if (mode === "create" || body.contact_choice) {
      body.contact_status = body.contact_choice === "Other" ? body.custom_contact_status : body.contact_choice;
      delete body.contact_choice;
      delete body.custom_contact_status;
    }
    if (body.source_id) body.source_id = Number(body.source_id);
    if (body.assigned_to) body.assigned_to = Number(body.assigned_to);
    if (mode === "edit") {
      const stage = body.status;
      await crud.leads.update(lead.id, body);
      if (stage && stage !== raw.status) await crud.leads.setStatus(lead.id, stage);
    }
    else {
      const location = await captureLeadOnSave(currentUser);
      if (location) body.salesperson_location = location;
      await crud.leads.create(body);
    }
  };

  return (
    <FormModal
      key={`${mode}-${lead?.id ?? "new"}-${open}`}
      open={open}
      wide
      title={mode === "edit" ? "Edit lead" : "New lead"}
      submitLabel={mode === "edit" ? "Save changes" : "Create lead"}
      onClose={onClose}
      onSubmit={submit}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Company name">
          <Input name="company" defaultValue={raw.company ?? ""} autoFocus />
        </Field>
        <Field label="Client name" required>
          <Input
            name="full_name"
            defaultValue={[raw.first_name, raw.last_name].filter(Boolean).join(" ")}
            required
          />
        </Field>
        <Field label="Email">
          <Input type="email" name="email" defaultValue={raw.email ?? ""} />
        </Field>
        {mode === "edit" && <Field label="Mobile number"><Input name="phone" defaultValue={raw.phone ?? ""} /></Field>}
        <Field label="WhatsApp number">
          <Input name="whatsapp" defaultValue={raw.whatsapp ?? ""} />
        </Field>
        <Field label="Website">
          <Input name="website" defaultValue={raw.website ?? ""} />
        </Field>
        <Field label="Source">
          <Select
            name="source_id"
            value={sourceId}
            onChange={(event) => setSourceId(event.target.value)}
          >
            <option value="">Not set</option>
            {sources.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name ?? s.source_name ?? `Source ${s.id}`}
              </option>
            ))}
          </Select>
        </Field>
        {needsMiddlemanName ? (
          <Field label="Middleman name" required>
            <Input name="middleman_name" defaultValue={raw.middleman_name ?? ""} required />
          </Field>
        ) : null}
        <Field label="Status">
          <Select name="contact_choice" value={contactStatus} onChange={(e) => setContactStatus(e.target.value)}>
            <option>New</option><option>Existing Contact</option><option>Other</option>
          </Select>
        </Field>
        {contactStatus === "Other" && <Field label="Specify status" required>
          <Input name="custom_contact_status" defaultValue={["New", "Existing Contact"].includes(savedContact) ? "" : savedContact} maxLength={120} required />
        </Field>}
        {mode === "create" ? <input type="hidden" name="status" value={initialStatus} /> : <Field label="Pipeline stage">
          <Select name="status" defaultValue={initialStatus}>
            {statusOptions.map((s) => (
              <option key={s.value} value={s.value}>
                {s.label}
              </option>
            ))}
          </Select>
        </Field>}
        <Field label="Interest status">
          <Select name="engagement_status" defaultValue={raw.engagement_status ?? ""} required>
            <option value="" disabled>Select interest status</option>
            {mode === "edit" && ["LEAD_PROGRESS", "QUOTED"].includes(raw.engagement_status) && <option value={raw.engagement_status}>Previous status</option>}
            <option value="INTERESTED">Interested</option>
            <option value="LEAST_INTERESTED">Least Interested</option>
            <option value="NOT_INTERESTED">Not Interested</option>
            <option value="NOT_CONNECTED">Not Connected</option>
          </Select>
        </Field>
        <Field label="Lead interest" required>
          <Select
            name="temperature"
            defaultValue={
              raw.temperature
                ? String(raw.temperature).toUpperCase()
                : mode === "edit"
                  ? leadTemperature(lead).toUpperCase()
                  : ""
            }
            required
          >
            <option value="" disabled>Select lead interest</option>
            <option value="HOT">Hot</option>
            <option value="WARM">Warm</option>
            <option value="COLD">Cold</option>
          </Select>
        </Field>
        {mode === "create" && isAdmin ? (
          <Field label="Assigned to">
            <Select name="assigned_to" defaultValue={raw.assigned_to ?? ""}>
              <option value="">Unassigned</option>
              {users.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name} · {u.role}
                </option>
              ))}
            </Select>
          </Field>
        ) : null}
        {open && <LeadLocationFields key={`${mode}-${lead?.id ?? "new"}`} value={raw.client_location} currentUser={currentUser} edit={mode==="edit"} employee={["SALES_PERSON","SALES_MANAGER"].includes(String(currentUser?.role).toUpperCase())}/>}
        <Field label="First call discussion" className="sm:col-span-2">
          <Textarea
            name="first_call_notes"
            defaultValue={raw.first_call_notes ?? ""}
            placeholder="Summary of the initial discovery call…"
          />
        </Field>
      </div>
    </FormModal>
  );
}

function AssignModal({ open, lead, users, onClose }) {
  return (
    <FormModal
      key={`assign-${lead?.id}-${open}`}
      open={open}
      title="Assign lead"
      description={lead ? `Reassign ${lead.name}` : ""}
      submitLabel="Assign"
      onClose={onClose}
      onSubmit={async (fd) => {
        const id = fd.get("assigned_to");
        if (!id) throw new Error("Pick a teammate");
        await crud.leads.assign(lead.id, Number(id));
      }}
    >
      <Field label="Assigned to" required>
        <Select name="assigned_to" defaultValue={lead?.raw?.assigned_to ?? ""} required>
          <option value="">Select teammate</option>
          {users.map((u) => (
            <option key={u.id} value={u.id}>
              {u.name} · {u.role}
            </option>
          ))}
        </Select>
      </Field>
    </FormModal>
  );
}

export default function Leads() {
  const staff = useStaffFilter();
  const { data: leads, loading } = useLeads();
  const { users, sources } = useLookups();
  const { user } = useAuth();
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const [query, setQuery] = useState(params.get("q") ?? "");
  const [pill, setPill] = useState(filters[0]);
  const [form, setForm] = useState(null); // {mode, lead}
  const [assign, setAssign] = useState(null);
  const [importOpen,setImportOpen]=useState(false);
  const [remove, setRemove] = useState(null);

  useEffect(() => {
    if (params.get("new") === "1") {
      setForm({ mode: "create" });
      setParams({}, { replace: true });
    }
    const q = params.get("q");
    if (q) {
      setQuery(q);
      setParams({}, { replace: true });
    }
  }, [params, setParams]);

  const isAdmin = String(user?.role ?? "").toUpperCase().replace(/\s+/g, "_") === "ADMIN";
  const assignable = users.filter((u) =>
    ["SALES_PERSON", "SALES_MANAGER"].includes(String(u.role).toUpperCase().replace(/\s+/g, "_"))
  );

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return filterBySalesperson(leads, staff.person).filter((l) => {
      const matchQ =
        !q ||
        [
          l.name,
          l.company,
          l.email,
          l.phone,
          l.owner,
          l.source,
          interestStatusLabel(l.raw?.engagement_status),
          l.raw?.client_location?.city,
          l.raw?.client_location?.state,
          l.raw?.client_location?.pincode
        ]
          .join(" ")
          .toLowerCase()
          .includes(q);
      const matchPill =
        pill === "All leads" ||
        (pill === "Unassigned" && l.owner === "Unassigned") ||
        l.stage === pill;
      return matchQ && matchPill;
    });
  }, [leads, query, pill, staff.person]);

  const sel = useSelection(rows.map((l) => l.id));

  const bulkAssign = async (userId) => {
    for (const id of sel.selected) await crud.leads.assign(id, userId);
  };

  const exportCsv = () => {
    const header = ["Name", "Company", "Email", "Phone", "Stage", "Interest Status", "Value", "Source"];
    if (isAdmin) header.push("Assigned to");
    const body = rows.map((l) =>
      [
        l.name,
        l.company,
        l.email,
        l.phone,
        l.stage,
        interestStatusLabel(l.raw?.engagement_status),
        l.value,
        l.source,
        ...(isAdmin ? [l.owner] : [])
      ].map(csvEscape).join(",")
    );
    const blob = new Blob([[header.join(","), ...body].join("\n")], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "leads.csv";
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <AppShell
      title="Capture leads"
      actions={
        <>
          {user?.role==="SALES_PERSON" && <GhostButton onClick={()=>setImportOpen(true)}><Upload className="size-4"/> Insert Leads</GhostButton>}
          <GhostButton onClick={exportCsv}>
            <Download className="size-4" /> Export
          </GhostButton>
          <button
            onClick={() => setForm({ mode: "create" })}
            className="brand-surface inline-flex h-10 items-center gap-2 rounded-xl px-4 text-sm font-semibold text-primary-foreground"
          >
            <Plus className="size-4" /> New lead
          </button>
        </>
      }
    >
      {importOpen && <InsertLeads open={importOpen} onClose={()=>{setImportOpen(false);setQuery("");setPill(filters[0]);}} sources={sources}/>}
      <div className="flex flex-wrap items-center gap-3">
        {isAdmin ? staff.control : <FilterPills options={filters} value={pill} onChange={setPill} />}
        <SearchField
          value={query}
          onChange={setQuery}
          placeholder="Search company, client, email…"
          className="ml-auto w-full sm:w-72"
        />
        <GhostButton onClick={() => { setQuery(""); setPill(filters[0]); staff.reset(); }}>
          <Filter className="size-4" /> Reset
        </GhostButton>
      </div>

      {isAdmin ? (
        <BulkBar
          count={sel.selected.length}
          users={assignable}
          noun="lead"
          onAssign={bulkAssign}
          onClear={sel.clear}
        />
      ) : null}

      {rows.some(l => l.raw?.client_location?.provider === "geoapify" || (isAdmin && l.raw?.salesperson_location?.provider === "geoapify")) && <p className="text-xs text-muted-foreground">Geocoding: <a className="underline" href="https://www.geoapify.com/" target="_blank" rel="noopener noreferrer">Geoapify</a> · <a className="underline" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap contributors</a></p>}
      {rows.some(l => l.raw?.client_location?.provider === "google" || (isAdmin && l.raw?.salesperson_location?.provider === "google")) && <p className="text-xs text-muted-foreground">Geocoding by Google Maps</p>}
      <TableShell>
        <thead>
          <tr>
            <SelectTh
              checked={sel.allChecked}
              indeterminate={sel.someChecked}
              onChange={sel.toggleAll}
            />
            <Th>Lead</Th>
            <Th>Stage</Th>
            <Th>Interest Status</Th>
            <Th>Probability</Th>
            <Th className="text-right">Value</Th>
            <Th>Source</Th>
            {isAdmin ? <><Th>Assigned to</Th><Th>Salesperson Location</Th></> : null}
            <Th>Updated</Th>
            <Th />
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 ? (
            <EmptyRow
              colSpan={isAdmin ? 11 : 9}
              message={loading ? "Loading leads…" : "No leads match this view"}
            />
          ) : (
            rows.map((l) => (
              <tr
                key={l.id}
                onClick={() => navigate(`/leads/${l.id}`)}
                className="cursor-pointer transition-colors hover:bg-muted/50"
              >
                <SelectTd checked={sel.isSelected(l.id)} onChange={() => sel.toggle(l.id)} />
                <Td>
                  <div className="flex items-center gap-3">
                    <Avatar initials={initialsOf(l.company && l.company !== "—" ? l.company : l.name)} />
                    <div>
                      <p className="font-semibold text-primary hover:underline">
                        {l.company && l.company !== "—" ? l.company : l.name}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {[l.company && l.company !== "—" && l.name !== l.company ? l.name : null, l.raw?.client_location?.city || l.city].filter(v => v && v !== "—").join(" · ")}
                      </p>
                    </div>
                  </div>
                </Td>
                <Td>
                  <Chip tone={stageTone(l.stage)} dot>
                    {l.stage}
                  </Chip>
                </Td>
                <Td>
                  <Chip tone={interestStatusTone(l.raw?.engagement_status)} dot>
                    {interestStatusLabel(l.raw?.engagement_status)}
                  </Chip>
                </Td>
                <Td>
                  <Chip tone={leadTemperatureTone(leadTemperature(l))} dot>
                    {leadTemperature(l)}
                  </Chip>
                </Td>
                <Td className="numeric text-right font-bold">{currency(l.value)}</Td>
                <Td>
                  {/instagram/i.test(l.source) ? (
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-500/10 px-2.5 py-0.5 text-xs font-semibold text-rose-600 dark:text-rose-400 border border-rose-500/20">
                      <span className="size-1.5 rounded-full bg-rose-500" />
                      {l.source}
                    </span>
                  ) : /facebook|meta/i.test(l.source) ? (
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-500/10 px-2.5 py-0.5 text-xs font-semibold text-blue-600 dark:text-blue-400 border border-blue-500/20">
                      <span className="size-1.5 rounded-full bg-blue-500" />
                      {l.source}
                    </span>
                  ) : /linkedin/i.test(l.source) ? (
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-sky-500/10 px-2.5 py-0.5 text-xs font-semibold text-sky-600 dark:text-sky-400 border border-sky-500/20">
                      <span className="size-1.5 rounded-full bg-sky-500" />
                      {l.source}
                    </span>
                  ) : (
                    <span className="text-muted-foreground">{l.source}</span>
                  )}
                </Td>
                {isAdmin ? (
                  <Td onClick={(e) => e.stopPropagation()}>
                    {l.owner === "Unassigned" ? (
                      <button onClick={() => setAssign(l)}>
                        <Chip tone="warning">Unassigned</Chip>
                      </button>
                    ) : (
                      <span className="text-sm">{l.owner}</span>
                    )}
                  </Td>
                ) : null}
                {isAdmin && <Td>
                  {l.raw?.salesperson_location && Number.isFinite(l.raw.salesperson_location.latitude) && Number.isFinite(l.raw.salesperson_location.longitude) ? (
                    <div className="min-w-[135px] space-y-1">
                      <p className="font-semibold text-sm">{[l.raw.salesperson_location.city,l.raw.salesperson_location.state].filter(Boolean).join(", ") || "City/state not resolved"}</p>
                      <p className="text-[11px] text-muted-foreground tabular-nums">{l.raw.salesperson_location.latitude.toFixed(3)}, {l.raw.salesperson_location.longitude.toFixed(3)}{l.raw.salesperson_location.area_source ? " · estimated area" : ""}</p>
                      <p className="text-[11px] text-muted-foreground">At lead creation{String(l.raw.salesperson_location.captured_by) !== String(l.raw.assigned_to) ? " · previous creator" : ""}</p>
                      <p className="text-[11px] text-muted-foreground">{new Date(l.raw.salesperson_location.captured_at).toLocaleString()}</p>
                    </div>
                  ) : <span className="text-xs text-muted-foreground">Not recorded</span>}
                </Td>}
                <Td className="text-xs text-muted-foreground">{l.updated}</Td>
                <Td className="text-right" onClick={(e) => e.stopPropagation()}>
                  <RowMenu
                    items={[
                      { label: "Open lead", onSelect: () => navigate(`/leads/${l.id}`) },
                      { label: "Edit lead", onSelect: () => setForm({ mode: "edit", lead: l }) },
                      ...(isAdmin ? [{ label: "Change assignment", onSelect: () => setAssign(l) }] : []),
                      { label: "Delete lead", danger: true, onSelect: () => setRemove(l) }
                    ]}
                  />
                </Td>
              </tr>
            ))
          )}
        </tbody>
      </TableShell>

      <LeadForm
        open={Boolean(form)}
        mode={form?.mode}
        lead={form?.lead}
        users={assignable}
        sources={sources}
        currentUser={user}
        onClose={() => setForm(null)}
      />
      {isAdmin ? (
        <AssignModal
          open={Boolean(assign)}
          lead={assign}
          users={assignable}
          onClose={() => setAssign(null)}
        />
      ) : null}
      <ConfirmModal
        open={Boolean(remove)}
        title="Delete lead"
        message={remove ? `${remove.name} and their history will be removed. This cannot be undone.` : ""}
        onClose={() => setRemove(null)}
        onConfirm={() => crud.leads.remove(remove.id)}
      />
    </AppShell>
  );
}
