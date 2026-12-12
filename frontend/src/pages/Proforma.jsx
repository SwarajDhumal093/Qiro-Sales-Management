import { useStaffFilter, filterBySalesperson } from "../components/crm/useStaffFilter";
import { useMemo, useState } from "react";
import { Download, FileText, Plus, Share2, Trash2 } from "lucide-react";
import { AppShell, GhostButton, TableShell, Td, Th } from "../components/crm/AppShell";
import { StatCard } from "../components/crm/ui-bits";
import {
  ConfirmModal,
  EmptyRow,
  Field,
  FilterPills,
  FormModal,
  Modal,
  Input,
  SearchField,
  Select,
  Textarea,
  formValues
} from "../components/crm/form";
import ProformaModal from "../components/crm/ProformaModal";
import { currency } from "../lib/crm-data";
import { crud, useLookups, useProformas, useQuotations } from "../lib/crm-store";
import { downloadProformaPdf, shareProformaPdf } from "../lib/proforma";

const STATUS_FILTERS = ["All", "DRAFT", "SENT", "PAID", "CANCELLED"];

const clientOf = (q) =>
  q.customer_name ||
  q.client_details?.name ||
  [q.lead_first_name, q.lead_last_name].filter(Boolean).join(" ") ||
  q.lead_company ||
  "Customer";

const formatDate = (value) =>
  value
    ? new Date(value).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" })
    : "—";

const toQuotationShape = (p) => ({
  id: p.id,
  proforma_number: p.proforma_number,
  quotation_number: p.quotation_number || p.proforma_number,
  created_at: p.created_at,
  customer_name: p.customer_name,
  product_service: p.project_title,
  quotation_type: p.project_title,
  subtotal: Number(p.subtotal || 0),
  discount: Number(p.discount || 0),
  gst_mode: p.gst_mode || "EXCLUSIVE",
  total_amount: Number(p.total_amount || 0),
  client_details: {
    name: p.customer_name,
    company: p.customer_company || "—",
    email: p.customer_email || "",
    phone: p.customer_phone || "",
    city: p.billing_city || "Pune, Maharashtra"
  },
  items: Array.isArray(p.items) ? p.items : [],
  pricing_breakdown: {
    subtotal: Number(p.subtotal || 0),
    discount: Number(p.discount || 0),
    gst_mode: p.gst_mode || "EXCLUSIVE",
    tax_rate: Number(p.gst_rate ?? 18),
    tax_amount: Number(p.tax_amount || 0),
    grand_total: Number(p.total_amount || 0)
  }
});

function CreateProformaModal({ open, leads, onClose, onCreated }) {
  const [selectedLeadId, setSelectedLeadId] = useState("");
  const [customerName, setCustomerName] = useState("");
  const [customerCompany, setCustomerCompany] = useState("");
  const [customerEmail, setCustomerEmail] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [items, setItems] = useState([{ description: "", quantity: 1, unit_price: "" }]);

  const handleLeadPick = (leadId) => {
    setSelectedLeadId(leadId);
    const lead = leads.find((l) => String(l.id) === String(leadId));
    if (lead) {
      setCustomerName([lead.first_name, lead.last_name].filter(Boolean).join(" ").trim() || lead.company || "");
      setCustomerCompany(lead.company || "");
      setCustomerEmail(lead.email || "");
      setCustomerPhone(lead.phone || lead.whatsapp || "");
    }
  };

  const addItem = () => setItems((prev) => [...prev, { description: "", quantity: 1, unit_price: "" }]);
  const removeItem = (idx) => setItems((prev) => (prev.length > 1 ? prev.filter((_, i) => i !== idx) : prev));
  const updateItem = (idx, key, value) =>
    setItems((prev) => prev.map((it, i) => (i === idx ? { ...it, [key]: value } : it)));

  const submit = async (fd) => {
    const body = formValues(fd);
    const validItems = items
      .filter((it) => it.description.trim() && Number(it.unit_price) >= 0)
      .map((it) => ({
        description: it.description.trim(),
        quantity: Math.max(1, Number(it.quantity) || 1),
        unit_price: Math.max(0, Number(it.unit_price) || 0)
      }));
    if (validItems.length === 0) {
      throw new Error("Add at least one line item with description and rate");
    }

    const res = await crud.proformas.create({
      lead_id: selectedLeadId ? Number(selectedLeadId) : undefined,
      customer_name: customerName.trim(),
      customer_company: customerCompany.trim(),
      customer_email: customerEmail.trim(),
      customer_phone: customerPhone.trim(),
      billing_city: body.billing_city || "Pune, Maharashtra",
      project_title: body.project_title || validItems[0].description,
      gst_mode: body.gst_mode || "EXCLUSIVE",
      gst_rate: Number(body.gst_rate ?? 18),
      billing_percent: Number(body.billing_percent ?? 100),
      discount: Number(body.discount ?? 0),
      due_date: body.due_date || undefined,
      payment_terms: body.payment_terms || undefined,
      notes: body.notes || undefined,
      items: validItems
    });
    const created = res?.data;
    if (created) {
      downloadProformaPdf(toQuotationShape(created), {
        proformaNumber: created.proforma_number,
        percent: Number(created.billing_percent || 100),
        paymentTitle: created.payment_terms
      });
    }
    onCreated?.(created);
  };

  return (
    <FormModal
      key={`create-pi-${open}`}
      open={open}
      wide
      title="New Proforma Invoice"
      submitLabel="Create & Download Proforma Invoice"
      onClose={onClose}
      onSubmit={submit}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Link Lead (optional)" className="sm:col-span-2">
          <Select value={selectedLeadId} onChange={(e) => handleLeadPick(e.target.value)}>
            <option value="">Standalone client / manual entry</option>
            {leads.map((l) => (
              <option key={l.id} value={l.id}>
                {[l.first_name, l.last_name].filter(Boolean).join(" ")} {l.company ? `· ${l.company}` : ""}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Client Name" required>
          <Input value={customerName} onChange={(e) => setCustomerName(e.target.value)} required />
        </Field>
        <Field label="Company">
          <Input value={customerCompany} onChange={(e) => setCustomerCompany(e.target.value)} />
        </Field>
        <Field label="Email">
          <Input type="email" value={customerEmail} onChange={(e) => setCustomerEmail(e.target.value)} />
        </Field>
        <Field label="Phone">
          <Input value={customerPhone} onChange={(e) => setCustomerPhone(e.target.value)} />
        </Field>
        <Field label="Project / Service Title" required>
          <Input name="project_title" placeholder="e.g. CRM & Digital Marketing" required />
        </Field>
        <Field label="Billing City">
          <Input name="billing_city" defaultValue="Pune, Maharashtra" />
        </Field>
        <Field label="GST Mode">
          <Select name="gst_mode" defaultValue="EXCLUSIVE">
            <option value="EXCLUSIVE">GST Exclusive (18%)</option>
            <option value="INCLUSIVE">GST Inclusive</option>
            <option value="NONE">No GST</option>
          </Select>
        </Field>
        <Field label="Billing Percentage (%)">
          <Input type="number" name="billing_percent" min="1" max="100" step="1" defaultValue="100" />
        </Field>
        <Field label="Discount (₹)">
          <Input type="number" name="discount" min="0" step="1" defaultValue="0" />
        </Field>
        <Field label="Due Date">
          <Input type="date" name="due_date" />
        </Field>

        <div className="space-y-2 sm:col-span-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wide text-muted-foreground">Line Items</span>
            <button
              type="button"
              onClick={addItem}
              className="inline-flex items-center gap-1 rounded-lg border border-border px-2.5 py-1 text-xs font-semibold text-primary hover:bg-muted"
            >
              <Plus className="size-3.5" /> Add item
            </button>
          </div>
          {items.map((item, idx) => (
            <div key={idx} className="grid gap-2 sm:grid-cols-[1fr_90px_130px_auto]">
              <Input
                placeholder="Item / service description"
                value={item.description}
                onChange={(e) => updateItem(idx, "description", e.target.value)}
                required
              />
              <Input
                type="number"
                min="1"
                placeholder="Qty"
                value={item.quantity}
                onChange={(e) => updateItem(idx, "quantity", e.target.value)}
                required
              />
              <Input
                type="number"
                min="0"
                step="0.01"
                placeholder="Rate (₹)"
                value={item.unit_price}
                onChange={(e) => updateItem(idx, "unit_price", e.target.value)}
                required
              />
              {items.length > 1 && (
                <button
                  type="button"
                  onClick={() => removeItem(idx)}
                  className="grid size-10 place-items-center rounded-xl border border-border text-destructive hover:bg-destructive/10"
                >
                  <Trash2 className="size-4" />
                </button>
              )}
            </div>
          ))}
        </div>

        <Field label="Payment Terms" className="sm:col-span-2">
          <Input name="payment_terms" placeholder="e.g. 50% Advance on Proforma, 50% on Delivery" />
        </Field>
        <Field label="Notes" className="sm:col-span-2">
          <Textarea name="notes" placeholder="Optional billing instructions…" />
        </Field>
      </div>
    </FormModal>
  );
}

export default function Proforma() {
  const staff = useStaffFilter();
  const { data: all_proformas, loading: proformasLoading } = useProformas();
  const proformas = useMemo(() => filterBySalesperson(all_proformas, staff.person), [all_proformas, staff.person]);
  const { data: all_quotations, loading: quotationsLoading } = useQuotations();
  const quotations = useMemo(() => filterBySalesperson(all_quotations, staff.person), [all_quotations, staff.person]);
  const { leadRows } = useLookups();
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("All");
  const [selectedQuotation, setSelectedQuotation] = useState(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [chooseOpen, setChooseOpen] = useState(false);
  const [quotationId, setQuotationId] = useState("");
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [feedback, setFeedback] = useState(null);

  const filteredProformas = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return proformas.filter((p) => {
      const matchStatus = statusFilter === "All" || String(p.status).toUpperCase() === statusFilter;
      const matchQuery =
        !needle ||
        [p.proforma_number, p.quotation_number, p.customer_name, p.customer_company, p.project_title]
          .join(" ")
          .toLowerCase()
          .includes(needle);
      return matchStatus && matchQuery;
    });
  }, [proformas, query, statusFilter]);


  const totalPayable = proformas.reduce((sum, p) => sum + Number(p.payable_amount || 0), 0);
  const paidTotal = proformas
    .filter((p) => String(p.status).toUpperCase() === "PAID")
    .reduce((sum, p) => sum + Number(p.payable_amount || 0), 0);

  return (
    <AppShell
      title="Proforma Invoice"
      actions={
        <>
          {staff.control}
          <GhostButton onClick={() => { setQuery(""); setStatusFilter("All"); staff.reset(); }}>Clear filter</GhostButton>
          <button
            type="button"
            onClick={() => { setQuotationId(""); setChooseOpen(true); }}
            className="brand-surface inline-flex h-10 items-center gap-2 rounded-xl px-4 text-sm font-semibold text-primary-foreground"
          >
            <Plus className="size-4" /> Create Proforma Invoice
          </button>
        </>
      }
    >
      {feedback && (
        <p className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3.5 text-xs font-semibold text-emerald-700">
          {feedback}
        </p>
      )}

      <div className="qiro-stagger grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <StatCard label="Total Proformas" value={String(proformas.length)} accentClass="border-l-[#18476C]" />
        <StatCard label="Proforma Value" value={currency(totalPayable)} accentClass="border-l-[#2563EB]" />
        <StatCard label="Paid Proformas" value={currency(paidTotal)} accentClass="border-l-[#16A34A]" valueClass="text-emerald-700" />
      </div>

      <div className="qiro-filter-bar flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-white p-3.5 shadow-2xs">
        <SearchField value={query} onChange={setQuery} placeholder="Search proforma invoices…" className="w-full sm:w-64" />
        <FilterPills options={STATUS_FILTERS} value={statusFilter} onChange={setStatusFilter} />
      </div>

        <TableShell>
          <thead>
            <tr>
              <Th>Proforma #</Th>
              <Th>Client</Th>
              <Th>Project</Th>
              <Th>Billing %</Th>
              <Th className="text-right">Payable</Th>
              <Th>Status</Th>
              <Th>Date</Th>
              <Th className="text-right">Actions</Th>
            </tr>
          </thead>
          <tbody>
            {filteredProformas.length === 0 ? (
              <EmptyRow
                colSpan={8}
                message={proformasLoading ? "Loading proforma invoices…" : "No proforma invoices created yet."}
              />
            ) : (
              filteredProformas.map((p) => {
                const shape = toQuotationShape(p);
                return (
                  <tr key={p.id} className="transition-colors hover:bg-muted/50">
                    <Td className="numeric font-bold text-[#18476C]">{p.proforma_number}</Td>
                    <Td>
                      <p className="font-semibold">{p.customer_name}</p>
                      <p className="text-xs text-muted-foreground">{p.customer_company || "—"}</p>
                    </Td>
                    <Td className="text-sm">{p.project_title || "Services"}</Td>
                    <Td className="numeric text-xs font-semibold">{Number(p.billing_percent || 100)}%</Td>
                    <Td className="numeric text-right font-bold">{currency(Number(p.payable_amount || 0))}</Td>
                    <Td>
                      <select
                        value={String(p.status || "DRAFT").toUpperCase()}
                        onChange={(e) => crud.proformas.updateStatus(p.id, e.target.value)}
                        className="h-8 rounded-lg border border-border bg-white px-2 text-xs font-semibold"
                      >
                        {["DRAFT", "SENT", "PAID", "CANCELLED"].map((st) => (
                          <option key={st} value={st}>
                            {st}
                          </option>
                        ))}
                      </select>
                    </Td>
                    <Td className="numeric text-xs text-muted-foreground">{formatDate(p.created_at)}</Td>
                    <Td className="text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <GhostButton
                          onClick={() =>
                            downloadProformaPdf(shape, {
                              proformaNumber: p.proforma_number,
                              percent: Number(p.billing_percent || 100),
                              paymentTitle: p.payment_terms
                            })
                          }
                        >
                          <Download className="size-3.5" /> PDF
                        </GhostButton>
                        <GhostButton
                          onClick={() =>
                            shareProformaPdf(shape, {
                              proformaNumber: p.proforma_number,
                              percent: Number(p.billing_percent || 100),
                              paymentTitle: p.payment_terms
                            })
                          }
                        >
                          <Share2 className="size-3.5" />
                        </GhostButton>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(p)}
                          className="grid size-9 place-items-center rounded-xl border border-border text-destructive hover:bg-destructive/10"
                          aria-label="Delete proforma invoice"
                        >
                          <Trash2 className="size-4" />
                        </button>
                      </div>
                    </Td>
                  </tr>
                );
              })
            )}
          </tbody>
        </TableShell>
      <Modal open={chooseOpen} title="Create Proforma Invoice" onClose={() => setChooseOpen(false)} wide>
        <div className="space-y-5">
          <div className="rounded-xl border border-border p-4 space-y-3">
            <Field label="Select existing quotation">
              <Select value={quotationId} onChange={(e) => setQuotationId(e.target.value)}>
                <option value="">{quotationsLoading ? "Loading quotations…" : "Choose quotation"}</option>
                {quotations.map((q) => <option key={q.id} value={q.id}>{q.quotation_number} · {clientOf(q)} · {currency(Number(q.total_amount || 0))}</option>)}
              </Select>
            </Field>
            <button type="button" disabled={!quotations.some((q) => String(q.id) === quotationId)}
              className="brand-surface inline-flex h-10 items-center gap-2 rounded-xl px-4 text-sm font-semibold text-primary-foreground disabled:opacity-50"
              onClick={() => { setSelectedQuotation(quotations.find((q) => String(q.id) === quotationId)); setChooseOpen(false); }}>
              <FileText className="size-4" /> Continue from quotation
            </button>
          </div>
          <div className="rounded-xl border border-border p-4 space-y-3">
            <p className="text-sm font-semibold">Create a standalone proforma invoice</p>
            <GhostButton onClick={() => { setChooseOpen(false); setCreateOpen(true); }}><Plus className="size-4" /> Create manually</GhostButton>
          </div>
        </div>
      </Modal>

      <ProformaModal
        key={selectedQuotation?.id ?? "none"}
        quotation={selectedQuotation}
        onClose={() => setSelectedQuotation(null)}
        onConfirm={async (percent) => {
          const res = await crud.proformas.create({
            quotation_id: selectedQuotation.id,
            billing_percent: percent,
            status: "SENT"
          });
          const saved = res?.data;
          downloadProformaPdf(selectedQuotation, {
            percent,
            proformaNumber: saved?.proforma_number
          });
          setFeedback(
            `Proforma invoice ${saved?.proforma_number || ""} (${percent}%) for quotation #${selectedQuotation.quotation_number} created and downloaded.`
          );
          setSelectedQuotation(null);
        }}
        onShare={async (percent) => {
          const result = await shareProformaPdf(selectedQuotation, { percent });
          setFeedback(result === "shared" ? "Proforma invoice shared." : "Proforma invoice downloaded.");
        }}
      />

      <CreateProformaModal
        key={String(createOpen)}
        open={createOpen}
        leads={leadRows}
        onClose={() => setCreateOpen(false)}
        onCreated={(created) => {
          setFeedback(`Proforma invoice ${created?.proforma_number || ""} created and downloaded.`);
        }}
      />

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Delete Proforma Invoice"
        message={deleteTarget ? `Delete proforma invoice ${deleteTarget.proforma_number}?` : ""}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => crud.proformas.remove(deleteTarget.id)}
      />
    </AppShell>
  );
}
