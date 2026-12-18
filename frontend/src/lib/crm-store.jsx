import { useEffect, useMemo, useState } from "react";
import { api, getStoredUser } from "./api";
import * as demo from "./crm-data";
import { filterBySalesperson } from "./salespeople";

/* ---------- helpers ---------- */

const num = (v) => (v === null || v === undefined || v === "" ? 0 : Number(v));

const titleCase = (v) =>
  String(v ?? "")
    .toLowerCase()
    .replace(/_/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());

const fullName = (first, last) => [first, last].filter(Boolean).join(" ").trim();

const relative = (iso) => {
  if (!iso) return "—";
  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) return "—";
  const mins = Math.round((Date.now() - then) / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins} min ago`;
  const hrs = Math.round(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.round(hrs / 24);
  if (days === 1) return "Yesterday";
  if (days < 30) return `${days}d ago`;
  return new Date(iso).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
};

const dateLabel = (iso) =>
  iso
    ? new Date(iso).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" })
    : "—";

const dateTimeLabel = (iso) =>
  iso
    ? new Date(iso).toLocaleString("en-IN", {
        day: "2-digit",
        month: "short",
        hour: "2-digit",
        minute: "2-digit"
      })
    : "—";

/* ---------- refresh bus: any mutation refetches every list ---------- */

let version = 0;
const subscribers = new Set();
const notificationSubscribers = new Set();
let notificationVersion = 0;
const isNotificationResource = path => path === "/notifications" || path === "/users/staff-requests";

export function refreshNotifications() {
  notificationVersion += 1;
  for (const key of requestCache.keys()) { if (key.includes(":/notifications") || key.includes(":/users/staff-requests")) requestCache.delete(key); }
  notificationSubscribers.forEach(fn => fn(notificationVersion));
}
const requestCache = new Map();
const inflight = new Map();

function fetchCached(path, cacheKey = path) {
  const user = getStoredUser();
  const scopedCacheKey = `${user?.id ?? "anonymous"}:${user?.role ?? ""}:${cacheKey}${user?.role==="SALES_PERSON" && /^\/leads\?limit=/.test(path) ? ":"+version : ""}`;
  if (requestCache.has(scopedCacheKey)) return Promise.resolve(requestCache.get(scopedCacheKey));
  if (inflight.has(scopedCacheKey)) return inflight.get(scopedCacheKey);

  const fetchVersion = version;
  const fetchNoticeVersion = notificationVersion;
  const fetchData = async () => {
    const res = await api.get(path);
    if (user?.role !== "SALES_PERSON" || !/^\/leads\?limit=/.test(path)) return res;
    const pages=Number(res?.data?.pagination?.totalPages||1);
    const leads=[...(res?.data?.leads||[])];
    for(let page=2;page<=pages;page++){const next=await api.get(path+"&page="+page);leads.push(...(next?.data?.leads||[]));}
    return {...res,data:{...res.data,leads:[...new Map(leads.map(l=>[l.id,l])).values()]}};
  };
  const request = fetchData()
    .then((res) => {
      if (fetchVersion === version && (!isNotificationResource(path) || fetchNoticeVersion === notificationVersion)) requestCache.set(scopedCacheKey, res);
      inflight.delete(scopedCacheKey);
      return res;
    })
    .catch((error) => {
      inflight.delete(scopedCacheKey);
      throw error;
    });

  inflight.set(scopedCacheKey, request);
  return request;
}

/** Call after any create/update/delete so every open list refetches. */
export function invalidate() {
  version += 1;
  requestCache.clear();
  subscribers.forEach((fn) => fn(version));
}

/** Fetches on mount and after any mutation; demo rows only if the call fails. */
function useApi(path, mapper, fallback, cacheKey = path, enabled = true) {
  const [noticeVersion, setNoticeVersion] = useState(notificationVersion);
  useEffect(() => {
    if (!isNotificationResource(path)) return;
    notificationSubscribers.add(setNoticeVersion);
    setNoticeVersion(notificationVersion);
    return () => notificationSubscribers.delete(setNoticeVersion);
  }, [path]);
  const [state, setState] = useState({ data: [], loading: true, error: null, live: false });
  const [v, setV] = useState(version);
  const user = getStoredUser();
  const viewer = `${user?.id ?? "anonymous"}:${user?.role ?? ""}`;

  useEffect(() => {
    const fn = (n) => setV(n);
    subscribers.add(fn);
    return () => subscribers.delete(fn);
  }, []);

  useEffect(() => {
    let alive = true;
    if (!enabled) {
      setState({ data: fallback, loading: false, error: null, live: false });
      return () => {
        alive = false;
      };
    }
    setState((prev) => ({ ...prev, loading: true }));
    fetchCached(path, `${viewer}:${cacheKey}${isNotificationResource(path) ? `:${noticeVersion}:${v}` : ""}`)
      .then((res) => {
        if (!alive) return;
        setState({ data: mapper(res), loading: false, error: null, live: true });
      })
      .catch((error) => {
        if (!alive) return;
        console.warn(`[crm] ${path} failed: ${error.message} — using fallback data`);
        setState({ data: fallback, loading: false, error, live: false });
      });
    return () => {
      alive = false;
    };
  }, [path, v, cacheKey, viewer, enabled, noticeVersion]);

  return { ...state, refresh: invalidate };
}

/* ---------- mappers ---------- */

const STAGE_FROM_STATUS = {
  NEW: "New",
  REFERENCED: "New",
  ADMIN: "New",
  FORWARDED: "Forwarded",
  CONTACTED: "In Progress",
  IN_PROGRESS: "In Progress",
  QUALIFIED: "In Progress",
  QUOTATION_SENT: "Quotation Sent",
  PROPOSAL: "Quotation Sent",
  PO_RECEIVED: "PO from Client",
  NEGOTIATION: "PO from Client",
  ORDER_CONFIRMED: "Order Confirmed",
  DISPATCHED: "Dispatched",
  COMPLETED: "Completed",
  CONVERTED: "Completed",
  WON: "Completed",
  CANCELLED: "Cancelled",
  LOST: "Cancelled"
};

const mapLeads = (res) =>
  (res?.data?.leads ?? []).map((l) => ({
    id: l.id,
    name: fullName(l.first_name, l.last_name) || l.email || `Lead ${l.id}`,
    company: l.company || "—",
    city: l.designation || l.city || "—",
    email: l.email || "—",
    phone: l.phone || "—",
    stage: STAGE_FROM_STATUS[l.status] ?? titleCase(l.status) ?? "New",
    value: num(l.amount ?? l.value),
    source: l.source || "Direct",
    owner: l.assigned_user || "Unassigned",
    score: l.score == null ? null : Number(l.score),
    updatedAt: l.updated_at || l.created_at || null,
    updated: relative(l.updated_at || l.created_at),
    raw: l
  }));

const DEAL_STAGE = {
  QUALIFIED: "Qualified",
  DEMO: "Demo",
  PROPOSAL: "Proposal",
  NEGOTIATION: "Negotiation",
  CLOSED_WON: "Deal done",
  CLOSED_LOST: "Lost"
};

const mapDeals = (res) =>
  (res?.data?.deals ?? []).map((d) => ({
    id: `D-${d.id}`,
    title: d.title || "Untitled deal",
    customer:
      fullName(d.lead_first_name, d.lead_last_name) ||
      fullName(d.contact_first_name, d.contact_last_name) ||
      "—",
    value: num(d.amount),
    stage: DEAL_STAGE[d.stage] ?? titleCase(d.stage),
    probability: Number(d.probability ?? 0),
    close: dateLabel(d.actual_close_date || d.expected_close_date),
    owner: d.assigned_user || "Unassigned",
    raw: d
  }));

const mapCustomers = (res) =>
  (res?.data?.customers ?? []).map((c) => ({
    id: c.id,
    company: c.deal_title || fullName(c.lead_first_name, c.lead_last_name) || c.customer_code,
    contact:
      fullName(c.lead_first_name, c.lead_last_name) ||
      fullName(c.contact_first_name, c.contact_last_name) ||
      "—",
    industry: titleCase(c.customer_type) || "—",
    since: dateLabel(c.converted_at || c.created_at),
    health: c.status === "ACTIVE" ? "Healthy" : titleCase(c.status),
    owner: c.assigned_user || "Unassigned",
    raw: c
  }));

const mapContacts = (res) =>
  (res?.data?.contacts ?? []).map((c) => ({
    id: c.id,
    name: fullName(c.first_name, c.last_name) || c.email,
    title: c.designation || "—",
    company: c.company || "—",
    email: c.email || "—",
    phone: c.phone || "—",
    type: [c.city, c.state].filter(Boolean).join(", ") || "Contact",
    raw: c
  }));

const FU_STATUS = {
  PENDING: "Upcoming",
  SCHEDULED: "Upcoming",
  COMPLETED: "Done",
  CANCELLED: "Cancelled"
};

const mapFollowUps = (res) =>
  (res?.data?.followUps ?? []).map((f) => {
    const scheduled = f.scheduled_at ? new Date(f.scheduled_at) : null;
    const isPast = scheduled ? scheduled.getTime() < Date.now() : false;
    const isToday =
      scheduled && scheduled.toDateString() === new Date().toDateString() ? true : false;
    let status = FU_STATUS[f.status] ?? titleCase(f.status);
    if (f.status !== "COMPLETED" && f.status !== "CANCELLED") {
      status = isToday ? "Today" : isPast ? "Overdue" : "Upcoming";
    }
    return {
      id: f.id,
      leadId: f.lead_id,
      lead:
        fullName(f.lead_first_name, f.lead_last_name) ||
        fullName(f.contact_first_name, f.contact_last_name) ||
        "—",
      company: f.outcome_name || titleCase(f.outcome) || "—",
      channel: titleCase(f.follow_up_type) || "Task",
      outcome: f.outcome_name || titleCase(f.outcome) || "—",
      due: dateTimeLabel(f.scheduled_at),
      status,
      owner: f.assigned_user || "Unassigned",
      note: f.notes || "No notes yet",
      firstCallNotes: f.first_call_notes || "",
      raw: f
    };
  });

const mapActivities = (res) =>
  (res?.data ?? []).map((a) => ({
    id: a.id,
    type: titleCase(a.activity_type),
    actor: a.performed_by_name || "System",
    subject:
      fullName(a.lead_first_name, a.lead_last_name) ||
      fullName(a.contact_first_name, a.contact_last_name) ||
      a.subject ||
      "—",
    detail: a.description || a.subject || "—",
    when: relative(a.activity_at || a.created_at),
    raw: a
  }));

const mapUsers = (res) =>
  (res?.data?.users ?? []).map((u) => ({
    id: u.id,
    name: u.name,
    email: u.email,
    username: u.username,
    phone: u.phone,
    role: titleCase(u.role),
    status: titleCase(u.status),
    lastSeen: relative(u.updated_at || u.created_at),
    raw: u
  }));

const mapSales = (res) =>
  (res?.data?.sales ?? []).map((s) => {
    const paidWithGst = ["CANCELLED", "REFUNDED"].includes(String(s.payment_status ?? "").toUpperCase())
      ? 0
      : num(s.amount_paid) + num(s.advance_credit);
    const gstModeUpper = String(s.gst_mode ?? "").toUpperCase();
    const gstRateNum = num(s.gst_rate);
    const finalAmtNum = num(s.final_amount);
    const taxNum = num(s.tax);
    const collectedExclGst =
      paidWithGst <= 0
        ? 0
        : ["EXCLUSIVE", "INCLUSIVE"].includes(gstModeUpper) && gstRateNum > 0
          ? Math.round((paidWithGst / (1 + gstRateNum / 100)) * 100) / 100
          : finalAmtNum > 0 && taxNum > 0
            ? Math.round(((paidWithGst * Math.max(0, finalAmtNum - taxNum)) / finalAmtNum) * 100) / 100
            : paidWithGst;
    return {
      id: s.invoice_number || `INV-${s.id}`,
      customer:
        fullName(s.lead_first_name, s.lead_last_name) ||
        s.lead_company ||
        s.deal_title ||
        s.customer_code ||
        "—",
      company: s.lead_company || "",
      amount: num(s.final_amount ?? s.sale_amount),
      amountPaid: num(s.amount_paid),
      advanceCredit: num(s.advance_credit),
      totalCollected: paidWithGst,
      collectedExclGst,
      totalBilled: num(s.final_amount ?? s.sale_amount) + num(s.advance_credit),
      balanceDue: num(s.balance_due ?? Math.max(Number(s.final_amount ?? 0) - Number(s.amount_paid ?? 0), 0)),
      date: dateLabel(s.sale_date || s.created_at),
      status: titleCase(
        s.payment_status === "PENDING"
          ? "UNPAID"
          : s.payment_status === "CANCELLED"
            ? "REFUNDED"
            : s.payment_status
      ),
      owner: s.assigned_user || "Unassigned",
      raw: s
    };
  });

const mapNotifications = (res) =>
  (res?.data ?? []).map((n) => ({
    id: n.id,
    title: n.title || titleCase(n.type) || "Notification",
    body: n.message || n.body || "—",
    when: relative(n.created_at),
    unread: !(n.is_read ?? n.read),
    raw: n
  }));

/* ---------- resource hooks ---------- */

export const useLeads = () => useApi("/leads?limit=100", mapLeads, []);
export const useDeals = () => useApi("/deals?limit=100", mapDeals, demo.deals);
export const useCustomers = () => useApi("/customers?limit=100", mapCustomers, demo.customers);
export const useContacts = () => useApi("/contacts?limit=100", mapContacts, demo.contacts);
export const useFollowUps = () => useApi("/follow-ups?limit=100", mapFollowUps, demo.followUps);
export const useActivities = () => useApi("/activities", mapActivities, demo.activities);
export const useUsers = () => useApi("/users?limit=100", mapUsers, demo.users);
export const useStaffRequests = () =>
  useApi("/users/staff-requests", (res) => res?.data?.requests ?? [], []);
export const useSales = () => useApi("/sales?limit=100", mapSales, []);
export const useNotifications = () =>
  useApi("/notifications", mapNotifications, []);
export const useSalaries = (enabled = true) =>
  useApi("/salaries", (res) => res?.data ?? [], [], "/salaries", enabled);
export const useMySalary = (enabled = true) =>
  useApi("/salaries/my", (res) => res?.data ?? null, null, "/salaries/my", enabled);
export const useQuotations = () => useApi("/quotations", (res) => res?.data ?? [], []);
export const useProformas = () => useApi("/proformas", (res) => res?.data ?? [], []);
const emptySalespersonDashboard = {
  period: "weekly",
  kpis: {
    monthlyTarget: 0,
    achievedTarget: 0,
    pendingTarget: 0,
    currentSalary: 0,
    activeLeads: 0,
    quotedCount: 0,
    quotedValue: 0
  },
  leadTrends: [],
  temperatureBreakdown: [
    { temperature: "Hot", count: 0, percentage: 0 },
    { temperature: "Warm", count: 0, percentage: 0 },
    { temperature: "Cold", count: 0, percentage: 0 }
  ]
};
export const useSalespersonDashboard = (period = "weekly", userId = "") =>
  useApi(
    `/dashboard/salesperson?period=${period}`,
    (res) => ({
      ...emptySalespersonDashboard,
      ...res?.data,
      kpis: { ...emptySalespersonDashboard.kpis, ...res?.data?.kpis },
      leadTrends: Array.isArray(res?.data?.leadTrends) ? res.data.leadTrends : [],
      temperatureBreakdown: Array.isArray(res?.data?.temperatureBreakdown)
        ? res.data.temperatureBreakdown
        : emptySalespersonDashboard.temperatureBreakdown
    }),
    emptySalespersonDashboard,
    `/dashboard/salesperson?period=${period}&user=${userId}`
  );

/* ---------- derived views ---------- */

const inr = (n) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0
  }).format(n);

export function useDashboard(selectedSalesperson = null) {
  const leads = useLeads();
  const deals = useDeals();
  const followUps = useFollowUps();
  const sales = useSales();

  return useMemo(() => {
    const leadRows = filterBySalesperson(leads.data, selectedSalesperson);
    const dealRows = filterBySalesperson(deals.data, selectedSalesperson);
    const fuRows = filterBySalesperson(followUps.data, selectedSalesperson);
    const saleRows = filterBySalesperson(
      sales.data.filter((sale) => sale.status !== "Refunded"),
      selectedSalesperson
    );

    const open = dealRows.filter((d) => d.stage !== "Deal done" && d.stage !== "Lost");
    const won = dealRows.filter((d) => d.stage === "Deal done");
    const collected = saleRows.reduce((sum, sale) => sum + sale.amountPaid, 0);
    const overdue = fuRows.filter((f) => f.status === "Overdue").length;
    const activeLeads = leadRows.filter((l) => l.stage !== "Completed" && l.stage !== "Cancelled").length;
    const unassigned = leadRows.filter((l) => l.owner === "Unassigned").length;

    const kpis = [
      {
        label: "Revenue",
        value: inr(collected),
        delta: `${saleRows.length} invoices`,
        trend: "up"
      },
      {
        label: "Deals completed",
        value: String(won.length),
        delta: `${won.length} closed`,
        trend: "up"
      },
      {
        label: "Open leads",
        value: String(activeLeads),
        delta: `${unassigned} unassigned`,
        trend: "up"
      },
      {
        label: "Late follow-ups",
        value: String(overdue),
        delta: `${fuRows.length} scheduled`,
        trend: overdue > 0 ? "down" : "up"
      }
    ];

    const bySource = new Map();
    leadRows.forEach((l) => bySource.set(l.source, (bySource.get(l.source) ?? 0) + 1));
    const sourceSplit = [...bySource.entries()]
      .map(([source, value]) => ({ source, value }))
      .sort((a, b) => b.value - a.value)
      .slice(0, 6);

    const stageOrder = [
      "New",
      "Forwarded",
      "In Progress",
      "Quotation Sent",
      "PO from Client",
      "Order Confirmed",
      "Dispatched",
      "Completed"
    ];
    const stageFunnel = stageOrder.map((stage) => {
      const rows = leadRows.filter((l) => l.stage === stage);
      const dealRowsForStage = dealRows.filter((d) => d.stage === stage);
      return {
        stage,
        count: rows.length || dealRowsForStage.length,
        value: dealRowsForStage.reduce((s, d) => s + d.value, 0)
      };
    });

    const trend = new Map();
    const monthInfo = (value) => {
      const parsed = new Date(value);
      if (Number.isNaN(parsed.getTime())) return { key: "—", label: "—" };
      return {
        key: `${parsed.getFullYear()}-${String(parsed.getMonth() + 1).padStart(2, "0")}`,
        label: parsed.toLocaleDateString("en-IN", { month: "short", year: "2-digit" })
      };
    };
    dealRows.filter((d) => open.includes(d)).forEach((deal) => {
      const month = monthInfo(deal.raw.expected_close_date || deal.raw.actual_close_date);
      if (month.key === "—") return;
      const row = trend.get(month.key) ?? { month: month.label, won: 0, pipeline: 0 };
      row.pipeline += deal.value / 1e5;
      trend.set(month.key, row);
    });
    saleRows.forEach((sale) => {
      const month = monthInfo(sale.raw.sale_date || sale.raw.created_at);
      if (month.key === "—") return;
      const row = trend.get(month.key) ?? { month: month.label, won: 0, pipeline: 0 };
      row.won += sale.amountPaid / 1e5;
      trend.set(month.key, row);
    });
    const revenueTrend = [...trend.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([, row]) => row);

    const repMap = new Map();
    saleRows.forEach((sale) => {
      const row = repMap.get(sale.owner) ?? { rep: sale.owner, collected: 0 };
      row.collected += sale.amountPaid / 1e5;
      repMap.set(sale.owner, row);
    });
    const repPerformance = [...repMap.values()]
      .sort((a, b) => b.collected - a.collected)
      .slice(0, 6);
    const allRepRevenue = [...repMap.values()];
    const totalRepRevenue = allRepRevenue.reduce((sum, row) => sum + row.collected, 0);
    const repRevenueShares = allRepRevenue
      .map((row) => ({
        ...row,
        percent: totalRepRevenue > 0 ? (row.collected / totalRepRevenue) * 100 : 0
      }))
      .sort((a, b) => b.percent - a.percent);

    return {
      loading: leads.loading || deals.loading || followUps.loading || sales.loading,
      live: leads.live || deals.live || followUps.live || sales.live,
      leads: leadRows,
      deals: dealRows,
      followUps: fuRows,
      sales: saleRows,
      kpis,
      sourceSplit,
      stageFunnel,
      revenueTrend,
      invoiceRevenue: collected,
      followUpLive: followUps.live,
      sourceLive: leads.live,
      revenueLive: sales.live,
      repPerformance,
      repRevenueShares
    };
  }, [leads, deals, followUps, sales, selectedSalesperson]);
}

export function usePipeline() {
  const leads = useLeads();
  return useMemo(() => {
    const stages = [
      "New",
      "Forwarded",
      "In Progress",
      "Quotation Sent",
      "PO from Client",
      "Order Confirmed",
      "Dispatched",
      "Completed",
      "Cancelled"
    ];
    return {
      loading: leads.loading,
      live: leads.live,
      leads: leads.data,
      pipelineStages: stages.map((stage) => ({
        stage,
        leadIds: leads.data
          .filter((l) => l.stage === stage)
          .map((l) => l.id)
      }))
    };
  }, [leads]);
}

export function useAgenda() {
  const followUps = useFollowUps();
  return useMemo(() => {
    const tones = ["primary", "info", "warning", "muted"];
    const agenda = followUps.data
      .filter((f) => f.status === "Today" || f.status === "Upcoming" || f.status === "Overdue")
      .slice(0, 8)
      .map((f, i) => ({
        time: (f.due.split(", ")[1] ?? f.due).slice(0, 5),
        title: `${f.channel} — ${f.lead}`,
        meta: f.note,
        tone: tones[i % tones.length]
      }));
    return {
      loading: followUps.loading,
      live: followUps.live,
      followUps: followUps.data,
      agenda
    };
  }, [followUps]);
}

/* ---------- lookups for form selects ---------- */

const LOOKUPS = [
  ["users", "/users?limit=200", (r) => r?.data?.users ?? []],
  ["roles", "/users/roles", (r) => r?.data?.roles ?? []],
  ["sources", "/lead-sources?limit=200", (r) => r?.data?.leadSources ?? r?.data?.sources ?? r?.data ?? []],
  ["leadRows", "/leads?limit=200", (r) => r?.data?.leads ?? []],
  ["contactRows", "/contacts?limit=200", (r) => r?.data?.contacts ?? []],
  ["dealRows", "/deals?limit=200", (r) => r?.data?.deals ?? []],
  ["customerRows", "/customers?limit=200", (r) => r?.data?.customers ?? []],
  ["outcomes", "/follow-up-outcomes?limit=200", (r) => r?.data?.outcomes ?? r?.data ?? []]
];

/** Reference data used by the create/edit forms. Never throws. */
export function useLookups() {
  const [state, setState] = useState({
    users: [],
    roles: [],
    sources: [],
    leadRows: [],
    contactRows: [],
    dealRows: [],
    customerRows: [],
    outcomes: [],
    loading: true
  });
  const [v, setV] = useState(version);

  useEffect(() => {
    const fn = (n) => setV(n);
    subscribers.add(fn);
    return () => subscribers.delete(fn);
  }, []);

  useEffect(() => {
    let alive = true;
    Promise.all(
      LOOKUPS.map(([key, path, pick]) =>
        fetchCached(path)
          .then((res) => [key, pick(res)])
          .catch(() => [key, []])
      )
    ).then((entries) => {
      if (!alive) return;
      const next = { loading: false };
      entries.forEach(([key, rows]) => {
        next[key] = Array.isArray(rows) ? rows : [];
      });
      setState((prev) => ({ ...prev, ...next }));
    });
    return () => {
      alive = false;
    };
  }, [v]);

  return state;
}

/* ---------- single-lead detail hooks ---------- */

function useRaw(path, pick, empty) {
  const [state, setState] = useState({ data: empty, loading: true, error: null });
  const [v, setV] = useState(version);
  const user = getStoredUser();
  const viewer = `${user?.id ?? "anonymous"}:${user?.role ?? ""}`;

  useEffect(() => {
    const fn = (n) => setV(n);
    subscribers.add(fn);
    return () => subscribers.delete(fn);
  }, []);

  useEffect(() => {
    if (!path) return undefined;
    let alive = true;
    setState((prev) => ({ ...prev, loading: true }));
    fetchCached(path, `${viewer}:${path}`)
      .then((res) => alive && setState({ data: pick(res), loading: false, error: null }))
      .catch((error) => alive && setState({ data: empty, loading: false, error }));
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [path, v, viewer]);

  return state;
}

export const useLeadRecord = (id) =>
  useRaw(id ? `/leads/${id}` : null, (r) => r?.data?.lead ?? null, null);

export const useLeadFollowUps = (id) =>
  useRaw(
    id ? `/follow-ups?lead_id=${id}&limit=100` : null,
    (r) => r?.data?.followUps ?? [],
    []
  );

export const useLeadDeals = (id) =>
  useRaw(id ? `/deals?lead_id=${id}&limit=100` : null, (r) => r?.data?.deals ?? [], []);

export const useLeadQuotations = (id) =>
  useRaw(id ? `/quotations?lead_id=${id}` : null, (r) => r?.data ?? [], []);

export const useLeadSales = (id) =>
  useRaw(id ? `/sales?lead_id=${id}&limit=100` : null, (r) => r?.data?.sales ?? [], []);

export const personLabel = (row) =>
  [row?.first_name, row?.last_name].filter(Boolean).join(" ").trim() ||
  row?.email ||
  row?.company ||
  `#${row?.id}`;

/* ---------- mutations ---------- */

const run = (promise) =>
  promise.then((res) => {
    invalidate();
    return res;
  });

export const crud = {
  leads: {
    create: (body) => run(api.post("/leads", body)),
    update: (id, body) => run(api.put(`/leads/${id}`, body)),
    remove: (id) => run(api.del(`/leads/${id}`)),
    setStatus: (id, status) => run(api.patch(`/leads/${id}/status`, { status })),
    assign: (id, assigned_to) => run(api.patch(`/leads/${id}/assign`, { assigned_to }))
  },
  deals: {
    create: (body) => run(api.post("/deals", body)),
    update: (id, body) => run(api.put(`/deals/${id}`, body)),
    setStage: (id, stage, extra) => run(api.put(`/deals/${id}`, { stage, ...(extra ?? {}) })),
    remove: (id) => run(api.del(`/deals/${id}`))
  },
  contacts: {
    create: (body) => run(api.post("/contacts", body)),
    update: (id, body) => run(api.put(`/contacts/${id}`, body)),
    remove: (id) => run(api.del(`/contacts/${id}`)),
    assign: (id, owner_id) => run(api.patch(`/contacts/${id}/assign`, { owner_id }))
  },
  followUps: {
    create: (body) => run(api.post("/follow-ups", body)),
    update: (id, body) => run(api.put(`/follow-ups/${id}`, body)),
    complete: (id, body) => run(api.patch(`/follow-ups/${id}/complete`, body)),
    cancel: (id, body) => run(api.patch(`/follow-ups/${id}/cancel`, body ?? {}))
  },
  activities: {
    create: (body) => run(api.post("/activities", body)),
    update: (id, body) => run(api.put(`/activities/${id}`, body)),
    remove: (id) => run(api.del(`/activities/${id}`))
  },
  customers: {
    convert: (dealId, body) => run(api.post(`/customers/convert/${dealId}`, body ?? {})),
    update: (id, body) => run(api.put(`/customers/${id}`, body))
  },
  sales: {
    create: (body) => run(api.post("/sales", body)),
    update: (id, body) => run(api.put(`/sales/${id}`, body)),
    remove: (id) => run(api.del(`/sales/${id}`)),
    convertQuotation: (id, body) => run(api.post(`/sales/from-quotation/${id}`, body ?? {}))
  },
  users: {
    create: (body) => run(api.post("/users", body)),
    approveStaffRequest: (id) => run(api.post(`/users/staff-requests/${id}/approve`, {})),
    rejectStaffRequest: (id) => run(api.post(`/users/staff-requests/${id}/reject`, {})),
    update: (id, body) => run(api.put(`/users/${id}`, body)),
    setStatus: (id, status) => run(api.patch(`/users/${id}/status`, { status })),
    setRole: (id, role) => run(api.patch(`/users/${id}/role`, { role })),
    removeCustomerAccounts: () => run(api.del("/users/customer-accounts")),
    remove: (id) => run(api.del(`/users/${id}`))
  },
  salaries: {
    update: (userId, body) => run(api.put(`/salaries/${userId}`, body))
  },
  quotations: {
    create: (body) => run(api.post("/quotations", body)),
    update: (id, body) => run(api.put(`/quotations/${id}`, body)),
    remove: (id) => run(api.del(`/quotations/${id}`)),
    accept: (id) => run(api.patch(`/quotations/${id}/accept`, {})),
    sendEmail: (id, body) => run(api.post(`/quotations/${id}/send-email`, body))
  },
  proformas: {
    create: (body) => run(api.post("/proformas", body)),
    updateStatus: (id, status) => run(api.patch(`/proformas/${id}/status`, { status })),
    remove: (id) => run(api.del(`/proformas/${id}`))
  },
  notifications: {
    markRead: (id) => run(api.put(`/notifications/${id}/read`)),
    markAllRead: () => run(api.put("/notifications/read-all")),
    remove: (id) => run(api.del(`/notifications/${id}`))
  }
};

export { relative, dateLabel, dateTimeLabel, titleCase };
