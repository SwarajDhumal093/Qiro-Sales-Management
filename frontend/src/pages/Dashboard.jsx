import { AttendanceControls } from "./Attendance";
import { Link, useNavigate } from "react-router-dom";
import { useEffect, useMemo, useState } from "react";
import { useAuth } from "../lib/auth";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  Cell,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from "recharts";
import {
  ArrowRight,
  Phone,
  Mail,
  CalendarCheck2,
  StickyNote,
  GitBranch,
  MessageCircle,
  Activity as ActivityIcon,
  CalendarDays,
  Users,
  ClipboardList,
  Briefcase,
  IndianRupee
} from "lucide-react";
import { AppShell } from "../components/crm/AppShell";
import { SalespersonFilter } from "../components/crm/SalespersonFilter";
import { Chip, LoadingDots, Panel, StatCard, leadTemperature, stageTone, statusTone, Avatar, initialsOf } from "../components/crm/ui-bits";
import { currency } from "../lib/crm-data";
import { useAgenda, useActivities, useDashboard, useSalespersonDashboard, useUsers } from "../lib/crm-store";
import { filterBySalesperson, getSalespeople } from "../lib/salespeople";
const activityIcon = {
  Call: Phone,
  Email: Mail,
  Meeting: CalendarCheck2,
  Note: StickyNote,
  Whatsapp: MessageCircle,
  Sms: MessageCircle,
  "Stage change": GitBranch
};
const toneRing = {
  primary: "bg-primary-soft text-accent-foreground",
  info: "bg-info-soft text-info",
  warning: "bg-warning-soft text-warning-foreground",
  muted: "bg-muted text-muted-foreground"
};

const temperatureColors = {
  Hot: "var(--color-primary)",
  Warm: "color-mix(in oklab, var(--color-primary) 78%, white)",
  Cold: "color-mix(in oklab, var(--color-primary) 56%, white)"
};

const boundsForPeriod = (days) => {
  const end = new Date();
  end.setHours(23, 59, 59, 999);
  const start = new Date(end);
  start.setHours(0, 0, 0, 0);
  start.setDate(start.getDate() - days + 1);
  return { start, end };
};

const inPeriodRange = (value, bounds) => {
  if (!value) return false;
  const date = new Date(value);
  return !Number.isNaN(date.getTime()) && date >= bounds.start && date <= bounds.end;
};

function useChartPeriod(globalPeriod) {
  const [period, setPeriod] = useState(globalPeriod);
  useEffect(() => {
    setPeriod(globalPeriod);
  }, [globalPeriod]);
  return [period, setPeriod];
}

function ChartPeriodSelect({ value, onChange, label }) {
  return (
    <div className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-[#F8FAFC] px-2.5 py-1 shadow-2xs">
      <CalendarDays className="size-3.5 shrink-0 text-[#18476C]" aria-hidden="true" />
      <select
        aria-label={label}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="h-6 cursor-pointer bg-transparent pr-1 text-xs font-semibold text-foreground outline-none"
      >
        <option value={7}>Last 7 days</option>
        <option value={30}>Last 30 days</option>
        <option value={60}>Last 60 days</option>
        <option value={90}>Last 90 days</option>
      </select>
    </div>
  );
}

function SalespersonDashboard({
  userId,
  sales,
  leads,
  periodDays,
  revenueLive,
  sourceLive
}) {
  const navigate = useNavigate();
  const [trendPeriod, setTrendPeriod] = useChartPeriod(periodDays);
  const [interestPeriod, setInterestPeriod] = useChartPeriod(periodDays);
  const [revenuePeriod, setRevenuePeriod] = useChartPeriod(periodDays);
  const [sourcePeriod, setSourcePeriod] = useChartPeriod(periodDays);

  const revenueTrend = useMemo(() => {
    const bounds = boundsForPeriod(revenuePeriod);
    const buckets = new Map();
    const key = (d) => {
      const x = new Date(d);
      x.setHours(0, 0, 0, 0);
      if (revenuePeriod > 30) x.setDate(x.getDate() - ((x.getDay() + 6) % 7));
      return x.getTime();
    };
    for (const d = new Date(bounds.start); d <= bounds.end; d.setDate(d.getDate() + 1)) {
      const k = key(d);
      if (!buckets.has(k)) buckets.set(k, { month: d.toLocaleDateString("en-IN", { day: "numeric", month: "short" }), won: 0 });
    }
    sales
      .filter((x) => inPeriodRange(x.raw.sale_date || x.raw.created_at, bounds))
      .forEach((x) => {
        const row = buckets.get(key(x.raw.sale_date || x.raw.created_at));
        if (row) row.won += x.totalCollected ?? x.amountPaid;
      });
    return [...buckets.values()];
  }, [sales, revenuePeriod]);

  const sourceSplit = useMemo(() => {
    const bounds = boundsForPeriod(sourcePeriod);
    const sources = new Map();
    leads
      .filter((x) => inPeriodRange(x.raw.created_at, bounds))
      .forEach((x) => sources.set(x.source, (sources.get(x.source) || 0) + 1));
    return [...sources].map(([source, value]) => ({ source, value }));
  }, [leads, sourcePeriod]);

  const { data, loading, error } = useSalespersonDashboard(String(periodDays), userId);
  const { data: trendData } = useSalespersonDashboard(String(trendPeriod), userId);
  const kpis = data?.kpis ?? {
    monthlyTarget: 0,
    achievedTarget: 0,
    pendingTarget: 0,
    currentSalary: 0,
    activeLeads: 0,
    quotedCount: 0,
    quotedValue: 0
  };
  const leadTrends = Array.isArray(trendData?.leadTrends) ? trendData.leadTrends : [];
  const temperatureBreakdown = useMemo(() => {
    const bounds = boundsForPeriod(interestPeriod);
    const scoped = leads.filter((lead) => inPeriodRange(lead.raw?.created_at, bounds));
    const counts = { Hot: 0, Warm: 0, Cold: 0 };
    scoped.forEach((lead) => {
      const temp = leadTemperature(lead);
      if (counts[temp] !== undefined) counts[temp] += 1;
    });
    const total = scoped.length;
    return ["Hot", "Warm", "Cold"].map((temperature) => ({
      temperature,
      count: counts[temperature],
      percentage: total > 0 ? Math.round((counts[temperature] / total) * 100) : 0
    }));
  }, [leads, interestPeriod]);
  const stats = [
    { label: "Monthly Target", value: currency(kpis.monthlyTarget), accentClass: "border-l-[#18476C]", onClick: () => navigate("/target") },
    { label: "Achieved Target", value: currency(kpis.achievedTarget), accentClass: "border-l-[#16A34A]", valueClass: "text-emerald-700", onClick: () => navigate("/target") },
    { label: "Pending Target", value: currency(kpis.pendingTarget), accentClass: "border-l-[#D97706]", valueClass: "text-amber-700", onClick: () => navigate("/target") },
    { label: "Current Salary", value: currency(kpis.currentSalary), accentClass: "border-l-[#7C3AED]", onClick: () => navigate("/target") },
    { label: "Open leads", value: String(kpis.activeLeads), accentClass: "border-l-[#2563EB]", onClick: () => navigate("/leads") },
    {
      label: "Quoted",
      value: String(kpis.quotedCount),
      accentClass: "border-l-[#0D9488]",
      onClick: () => navigate("/quotations")
    }
  ];
  const hasTrendData = leadTrends.some((row) =>
    row.leadProgress || row.quoted || row.interested || row.notInterested
  );
  const hasTemperatureData = temperatureBreakdown.some((row) => row.count > 0);
  const hasSourceData = sourceSplit.some((row) => row.value > 0);

  return (
    <div className="space-y-6">
      {error && (
        <p role="status" className="rounded-xl border border-info/30 bg-info-soft px-4 py-3 text-sm text-info">
          Dashboard data is unavailable. Showing zero values until the service reconnects.
        </p>
      )}
      <div
        className="qiro-stagger"
        role="region"
        aria-label="Salesperson key figures"
        tabIndex={0}
        style={{
          display: "grid",
          gridAutoFlow: "column",
          gridAutoColumns: "minmax(8rem, 1fr)",
          gridTemplateRows: "auto",
          gap: "0.75rem",
          minWidth: 0,
          overflowX: "auto",
          paddingBlock: "0.25rem"
        }}
      >
        {stats.map((stat) => <StatCard key={stat.label} {...stat} />)}
      </div>
      {loading && (
        <p role="status" className="text-sm text-muted-foreground">
          <LoadingDots label="Loading your sales dashboard" />
        </p>
      )}

      <div className="grid gap-6 xl:grid-cols-2">
        <Panel
          title="Lead updates over time"
          action={<ChartPeriodSelect value={trendPeriod} onChange={setTrendPeriod} label="Lead updates over time period" />}
        >
          {hasTrendData ? (
            <div className="h-[280px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={leadTrends} margin={{ top: 8, right: 12, bottom: 4, left: -18 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" vertical={false} />
                  <XAxis
                    dataKey="label"
                    tickLine={false}
                    axisLine={false}
                    tick={{ fontSize: 11, fill: "var(--color-muted-foreground)" }}
                  />
                  <YAxis
                    allowDecimals={false}
                    tickLine={false}
                    axisLine={false}
                    tick={{ fontSize: 11, fill: "var(--color-muted-foreground)" }}
                  />
                  <Tooltip
                    contentStyle={{
                      borderRadius: 12,
                      border: "1px solid var(--color-border)",
                      background: "var(--color-card)",
                      fontSize: 12
                    }}
                  />
                  <Legend />
                  <Line type="monotone" dataKey="leadProgress" name="Lead Progress" stroke="var(--color-chart-1)" strokeWidth={2.5} dot={{ r: 3, strokeWidth: 2, fill: "#fff" }} />
                  <Line type="monotone" dataKey="quoted" name="Quoted" stroke="var(--color-chart-2)" strokeWidth={2.5} dot={{ r: 3, strokeWidth: 2, fill: "#fff" }} />
                  <Line type="monotone" dataKey="interested" name="Interested" stroke="var(--color-chart-3)" strokeWidth={2.5} dot={{ r: 3, strokeWidth: 2, fill: "#fff" }} />
                  <Line type="monotone" dataKey="notInterested" name="Not Interested" stroke="var(--color-chart-4)" strokeWidth={2.5} dot={{ r: 3, strokeWidth: 2, fill: "#fff" }} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="grid h-[280px] place-items-center text-sm text-muted-foreground">
              No lead activity for this period yet.
            </div>
          )}
        </Panel>

        <Panel
          title="Lead interest"
          action={<ChartPeriodSelect value={interestPeriod} onChange={setInterestPeriod} label="Lead interest period" />}
        >
          {hasTemperatureData ? (
            <div className="h-[280px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={temperatureBreakdown}
                    dataKey="count"
                    nameKey="temperature"
                    cx="50%"
                    cy="48%"
                    outerRadius="72%"
                    label={({ name, payload }) =>
                      payload.count > 0 ? `${name}: ${payload.percentage}%` : null
                    }
                    labelLine={false}
                  >
                    {temperatureBreakdown.map((entry) => (
                      <Cell key={entry.temperature} fill={temperatureColors[entry.temperature]} />
                    ))}
                  </Pie>
                  <Tooltip
                    formatter={(value, name, item) => [
                      `${value} (${item.payload.percentage}%)`,
                      name
                    ]}
                    contentStyle={{
                      borderRadius: 12,
                      border: "1px solid var(--color-border)",
                      background: "var(--color-card)",
                      fontSize: 12
                    }}
                  />
                  <Legend />
                </PieChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="grid h-[280px] place-items-center text-sm text-muted-foreground">
              No assigned leads to categorize yet.
            </div>
          )}
          <div className="mt-2 flex flex-wrap justify-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
            {temperatureBreakdown.map((row) => (
              <span key={row.temperature}>{row.temperature}: {row.count} ({row.percentage}%)</span>
            ))}
          </div>
        </Panel>
      </div>

      <div className="grid gap-6 xl:grid-cols-2">
        <Panel
          title="Revenue over time"
          action={
            <div className="flex flex-wrap items-center gap-3 text-xs font-semibold">
              <span className="flex items-center gap-1.5 text-muted-foreground">
                <span className="size-2 rounded-full bg-chart-3" /> Money received
              </span>
              <ChartPeriodSelect value={revenuePeriod} onChange={setRevenuePeriod} label="Revenue over time period" />
            </div>
          }
          bodyClassName="pl-1 pr-3"
        >
          {revenueLive && revenueTrend.length > 0 ? (
            <div className="h-[260px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={revenueTrend} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" vertical={false} />
                  <XAxis
                    dataKey="month"
                    tickLine={false}
                    axisLine={false}
                    tick={{ fontSize: 12, fill: "var(--color-muted-foreground)" }}
                  />
                  <YAxis
                    tickLine={false}
                    axisLine={false}
                    width={80}
                    tickFormatter={currency}
                    tick={{ fontSize: 12, fill: "var(--color-muted-foreground)" }}
                  />
                  <Tooltip
                    formatter={(value, name) => [currency(Number(value)), name]}
                    contentStyle={{
                      borderRadius: 12,
                      border: "1px solid var(--color-border)",
                      background: "var(--color-card)",
                      fontSize: 12,
                      boxShadow: "var(--shadow-float)"
                    }}
                  />
                  <Line
                    type="monotone"
                    dataKey="won"
                    name="Money received"
                    stroke="var(--color-chart-3)"
                    strokeWidth={2.4}
                    dot={{ r: 4, fill: "#fff", strokeWidth: 2 }}
                    activeDot={{ r: 6 }}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="grid h-[260px] place-items-center text-sm text-muted-foreground">
              {revenueLive ? "No revenue activity yet." : "Revenue data is unavailable."}
            </div>
          )}
        </Panel>

        <Panel
          title="Lead Source"
          action={<ChartPeriodSelect value={sourcePeriod} onChange={setSourcePeriod} label="Lead source period" />}
          bodyClassName="px-2 pb-4"
        >
          {sourceLive && hasSourceData ? (
            <div className="h-[260px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={sourceSplit} margin={{ top: 8, right: 12, bottom: 0, left: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" vertical={false} />
                  <XAxis
                    dataKey="source"
                    tickLine={false}
                    axisLine={false}
                    tick={{ fontSize: 11, fill: "var(--color-muted-foreground)" }}
                  />
                  <YAxis hide />
                  <Tooltip
                    cursor={{ fill: "var(--color-muted)" }}
                    contentStyle={{
                      borderRadius: 12,
                      border: "1px solid var(--color-border)",
                      background: "var(--color-card)",
                      fontSize: 12
                    }}
                  />
                  <Bar dataKey="value" name="Leads" radius={[8, 8, 0, 0]} fill="var(--color-chart-2)" barSize={26} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="grid h-[260px] place-items-center text-sm text-muted-foreground">
              {sourceLive ? "No lead source activity yet." : "Lead source data is unavailable."}
            </div>
          )}
        </Panel>
      </div>
    </div>
  );
}

function AdminDashboard({
  leads,
  followUps,
  sales,
  users,
  usersLoading,
  selectedSalesperson,
  periodDays,
  revenueLive,
  followUpLive
}) {
  const navigate = useNavigate();
  const salespeople = useMemo(() => getSalespeople(users), [users]);
  const scopedLeads = useMemo(
    () => filterBySalesperson(leads, selectedSalesperson),
    [leads, selectedSalesperson]
  );
  const scopedFollowUps = useMemo(
    () => filterBySalesperson(followUps, selectedSalesperson),
    [followUps, selectedSalesperson]
  );
  const scopedSales = useMemo(
    () => filterBySalesperson(sales, selectedSalesperson),
    [sales, selectedSalesperson]
  );
  const [closedPeriod, setClosedPeriod] = useChartPeriod(periodDays);
  const [revenueByRepPeriod, setRevenueByRepPeriod] = useChartPeriod(periodDays);
  const [followUpPeriod, setFollowUpPeriod] = useChartPeriod(periodDays);
  const [paymentTrendPeriod, setPaymentTrendPeriod] = useChartPeriod(periodDays);
  const [leadSourcePeriod, setLeadSourcePeriod] = useChartPeriod(periodDays);
  const [leadStagePeriod, setLeadStagePeriod] = useChartPeriod(periodDays);

  const periodBounds = useMemo(() => boundsForPeriod(periodDays), [periodDays]);
  const periodSales = useMemo(
    () => scopedSales.filter((sale) => inPeriodRange(sale.raw.sale_date || sale.raw.created_at, periodBounds)),
    [scopedSales, periodBounds]
  );
  const periodFollowUps = useMemo(() => {
    const bounds = boundsForPeriod(followUpPeriod);
    return scopedFollowUps.filter((row) => inPeriodRange(row.raw.created_at || row.raw.scheduled_at, bounds));
  }, [scopedFollowUps, followUpPeriod]);
  const periodPaymentTrend = useMemo(() => {
    const bounds = boundsForPeriod(paymentTrendPeriod);
    const daily = paymentTrendPeriod <= 30;
    const buckets = new Map();
    const bucketDate = (value) => {
      const date = new Date(value);
      date.setHours(0, 0, 0, 0);
      if (!daily) date.setDate(date.getDate() - ((date.getDay() + 6) % 7));
      return date;
    };
    const keyFor = (date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
    const cursor = bucketDate(bounds.start);
    while (cursor <= bounds.end) {
      const labelDate = cursor < bounds.start ? bounds.start : cursor;
      buckets.set(keyFor(cursor), {
        week: labelDate.toLocaleDateString("en-IN", { day: "numeric", month: "short" }),
        collected: 0
      });
      cursor.setDate(cursor.getDate() + (daily ? 1 : 7));
    }
    scopedSales
      .filter((sale) => inPeriodRange(sale.raw.sale_date || sale.raw.created_at, bounds))
      .forEach((sale) => {
        const date = bucketDate(sale.raw.sale_date || sale.raw.created_at);
        if (Number.isNaN(date.getTime())) return;
        const row = buckets.get(keyFor(date));
        if (row) row.collected += sale.totalCollected ?? sale.amountPaid;
      });
    return [...buckets.values()];
  }, [scopedSales, paymentTrendPeriod]);
  const periodLeadSources = useMemo(() => {
    const bounds = boundsForPeriod(leadSourcePeriod);
    const sources = new Map();
    scopedLeads.filter((lead) => inPeriodRange(lead.raw.created_at, bounds)).forEach((lead) => {
      const source = lead.source || "Other";
      sources.set(source, (sources.get(source) ?? 0) + 1);
    });
    return [...sources.entries()]
      .map(([source, count]) => ({ source, count }))
      .sort((first, second) => second.count - first.count);
  }, [scopedLeads, leadSourcePeriod]);
  const leadStages = useMemo(() => {
    const bounds = boundsForPeriod(leadStagePeriod);
    const stages = new Map();
    scopedLeads
      .filter((lead) => inPeriodRange(lead.raw.created_at, bounds))
      .forEach((lead) => {
        const stage = lead.stage || "New";
        stages.set(stage, (stages.get(stage) ?? 0) + 1);
      });
    return [...stages.entries()]
      .map(([stage, count]) => ({ stage, count }))
      .sort((first, second) => second.count - first.count);
  }, [scopedLeads, leadStagePeriod]);
  const todayStart = new Date();
  todayStart.setHours(0, 0, 0, 0);
  const tomorrowStart = new Date(todayStart);
  tomorrowStart.setDate(tomorrowStart.getDate() + 1);
  const todayLeads = scopedLeads.filter((lead) => {
    const createdAt = new Date(lead.raw.created_at);
    return !Number.isNaN(createdAt.getTime()) &&
      createdAt >= todayStart &&
      createdAt < tomorrowStart;
  }).length;
  const activeLeads = scopedLeads.filter((lead) => lead.stage !== "Completed" && lead.stage !== "Cancelled").length;
  const completedLeadBreakdown = useMemo(() => {
    const bounds = boundsForPeriod(closedPeriod);
    const reps = new Map(
      salespeople.map((person) => [person.name.trim().toLowerCase(), { rep: person.name, count: 0 }])
    );
    scopedLeads.forEach((lead) => {
      if (
        lead.stage !== "Completed" ||
        !lead.owner ||
        lead.owner === "Unassigned" ||
        !inPeriodRange(lead.raw.converted_at || lead.raw.updated_at || lead.raw.created_at, bounds)
      ) return;
      const key = lead.owner.trim().toLowerCase();
      if (reps.has(key)) reps.get(key).count += 1;
    });
    return [...reps.values()].filter((row) => row.count > 0).sort((a, b) => b.count - a.count);
  }, [scopedLeads, salespeople, closedPeriod]);
  const periodRevenueByRep = useMemo(() => {
    const bounds = boundsForPeriod(revenueByRepPeriod);
    const byRep = new Map();
    scopedSales
      .filter((sale) => inPeriodRange(sale.raw.sale_date || sale.raw.created_at, bounds))
      .forEach((sale) => {
        const row = byRep.get(sale.owner) ?? { rep: sale.owner, collected: 0 };
        row.collected += sale.totalCollected ?? sale.amountPaid;
        byRep.set(sale.owner, row);
      });
    const total = [...byRep.values()].reduce((sum, row) => sum + row.collected, 0);
    return [...byRep.values()]
      .filter((row) => row.collected > 0)
      .map((row) => ({ ...row, percent: total > 0 ? (row.collected / total) * 100 : 0 }))
      .sort((a, b) => b.percent - a.percent);
  }, [scopedSales, revenueByRepPeriod]);
  const invoiceRevenue = periodSales.reduce((sum, sale) => sum + (sale.totalCollected ?? sale.amountPaid), 0);
  const revenueTotal = periodRevenueByRep.reduce((sum, row) => sum + row.collected, 0);
  const agendaBreakdown = [
    { status: "Late", count: periodFollowUps.filter((row) => row.status === "Overdue").length },
    { status: "Today", count: periodFollowUps.filter((row) => row.status === "Today").length },
    { status: "Upcoming", count: periodFollowUps.filter((row) => row.status === "Upcoming").length },
    { status: "Completed", count: periodFollowUps.filter((row) => row.status === "Done").length }
  ];
  const pieColors = [
    "var(--color-chart-1)",
    "var(--color-chart-2)",
    "var(--color-chart-3)",
    "var(--color-chart-4)",
    "var(--color-chart-5)",
  ];
  const followUpColors = {
    Late: "#B91C1C",
    Today: "#B45309",
    Upcoming: "#18476C",
    Completed: "#15803D",
  };
  const stats = [
    {
      label: selectedSalesperson ? "Selected Salesperson" : "Salespeople",
      value: selectedSalesperson ? selectedSalesperson.name : (usersLoading ? "…" : String(salespeople.length)),
      icon: Users,
      iconClass: "bg-violet-100 text-violet-700",
      accentClass: "border-l-[#7C3AED]",
      onClick: () => navigate("/users")
    },
    {
      label: "Today's Leads",
      value: String(todayLeads),
      icon: ClipboardList,
      iconClass: "bg-blue-100 text-blue-700",
      accentClass: "border-l-[#2563EB]",
      onClick: () => navigate("/leads")
    },
    {
      label: "Open leads",
      value: String(activeLeads),
      icon: Briefcase,
      iconClass: "bg-teal-100 text-teal-700",
      accentClass: "border-l-[#0D9488]",
      onClick: () => navigate("/leads")
    },
    {
      label: "Revenue",
      value: currency(invoiceRevenue),
      icon: IndianRupee,
      iconClass: "bg-primary-soft text-primary",
      accentClass: "border-l-[#18476C]",
      valueClass: "text-[#18476C]",
      onClick: () => navigate("/invoices")
    }
  ];

  return (
    <div className="space-y-6">
      <div className="admin-metrics qiro-stagger grid gap-3.5">
        {stats.map((stat) => <StatCard key={stat.label} {...stat} />)}
      </div>

      <div className="admin-dashboard-charts">
        <Panel
          title="Leads closed by salesperson"
          action={<ChartPeriodSelect value={closedPeriod} onChange={setClosedPeriod} label="Leads closed by salesperson period" />}
        >
          {completedLeadBreakdown.length > 0 ? (
            <div className="h-[300px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={completedLeadBreakdown}
                    dataKey="count"
                    nameKey="rep"
                    innerRadius={62}
                    outerRadius={100}
                    paddingAngle={3}
                    stroke="var(--color-card)"
                    strokeWidth={3}
                  >
                    {completedLeadBreakdown.map((row, index) => (
                      <Cell key={row.rep} fill={pieColors[index % pieColors.length]} />
                    ))}
                  </Pie>
                  <Tooltip
                    formatter={(value) => [`${value} leads`, "Completed"]}
                    contentStyle={{
                      borderRadius: 12,
                      border: "1px solid var(--color-border)",
                      background: "var(--color-card)",
                      fontSize: 12
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                </PieChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="grid h-[300px] place-items-center text-sm text-muted-foreground">
              No closed leads yet.
            </div>
          )}
        </Panel>

        <Panel
          title="Revenue by salesperson"
          action={<ChartPeriodSelect value={revenueByRepPeriod} onChange={setRevenueByRepPeriod} label="Revenue by salesperson period" />}
        >
          {revenueTotal > 0 ? (
            <div className="h-[300px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={periodRevenueByRep} margin={{ top: 12, right: 12, bottom: 38, left: 20 }}>
                  <CartesianGrid strokeDasharray="3 6" stroke="var(--color-border)" vertical={false} />
                  <XAxis
                    dataKey="rep"
                    tickLine={false}
                    axisLine={false}
                    interval={0}
                    angle={-20}
                    textAnchor="end"
                    height={56}
                    label={{ value: "Salesperson", position: "insideBottom", offset: -30, fill: "var(--color-muted-foreground)", fontSize: 11 }}
                    tick={{ fontSize: 11, fill: "var(--color-muted-foreground)" }}
                  />
                  <YAxis
                    domain={[0, 100]}
                    tickFormatter={(value) => `${value}%`}
                    tickLine={false}
                    axisLine={false}
                    width={54}
                    label={{ value: "Percent of total", angle: -90, position: "insideLeft", fill: "var(--color-muted-foreground)", fontSize: 11 }}
                    tick={{ fontSize: 11, fill: "var(--color-muted-foreground)" }}
                  />
                  <Tooltip
                    formatter={(value) => [`${Number(value).toFixed(1)}%`, "Percent of total"]}
                    contentStyle={{
                      borderRadius: 12,
                      border: "1px solid var(--color-border)",
                      background: "var(--color-card)",
                      fontSize: 12
                    }}
                  />
                  <Bar dataKey="percent" name="Revenue share" radius={[8, 8, 0, 0]} fill="var(--color-chart-3)" barSize={28} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="grid h-[300px] place-items-center text-sm text-muted-foreground">
              {revenueLive ? "No payments received yet." : "Payment data is unavailable."}
            </div>
          )}
        </Panel>

        <Panel
          title="Follow-up status"
          action={<ChartPeriodSelect value={followUpPeriod} onChange={setFollowUpPeriod} label="Follow-up status period" />}
        >
          {periodFollowUps.length > 0 ? (
            <div className="h-[220px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={agendaBreakdown} margin={{ top: 12, right: 16, bottom: 4, left: 0 }}>
                  <CartesianGrid strokeDasharray="3 6" stroke="var(--color-border)" vertical={false} />
                  <XAxis
                    dataKey="status"
                    tickLine={false}
                    axisLine={false}
                    tick={{ fontSize: 12, fill: "var(--color-muted-foreground)" }}
                  />
                  <YAxis
                    allowDecimals={false}
                    tickLine={false}
                    axisLine={false}
                    width={36}
                    tick={{ fontSize: 11, fill: "var(--color-muted-foreground)" }}
                  />
                  <Tooltip
                    formatter={(value) => [`${value} follow-ups`, "Follow-ups"]}
                    cursor={{ fill: "var(--color-muted)" }}
                    contentStyle={{
                      borderRadius: 12,
                      border: "1px solid var(--color-border)",
                      background: "var(--color-card)",
                      fontSize: 12
                    }}
                  />
                  <Bar dataKey="count" name="Follow-ups" radius={[8, 8, 0, 0]} barSize={30}>
                    {agendaBreakdown.map((row, index) => (
                      <Cell
                        key={index}
                        fill={followUpColors[row.status] || "#64748B"}
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="grid h-[220px] place-items-center text-sm text-muted-foreground">
              {followUpLive ? `No follow-ups in the last ${periodDays} days.` : "Follow-up data is unavailable."}
            </div>
          )}
        </Panel>

        <Panel
          title="Revenue over time"
          action={<ChartPeriodSelect value={paymentTrendPeriod} onChange={setPaymentTrendPeriod} label="Revenue over time period" />}
        >
          {revenueLive && periodPaymentTrend.length > 0 ? (
            <div className="h-[220px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={periodPaymentTrend} margin={{ top: 15, right: 22, bottom: 8, left: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" vertical={false} />
                  <XAxis dataKey="week" tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: "var(--color-muted-foreground)" }} />
                  <YAxis tickFormatter={(value) => currency(value)} tickLine={false} axisLine={false} width={72} tick={{ fontSize: 10, fill: "var(--color-muted-foreground)" }} />
                  <Tooltip
                    formatter={(value) => [currency(value), "Payments received"]}
                    cursor={{ stroke: "#94A3B8", strokeDasharray: "4 4" }}
                    contentStyle={{
                      borderRadius: 12,
                      border: "1px solid var(--color-border)",
                      background: "var(--color-card)",
                      fontSize: 12
                    }}
                  />
                  <Line
                    type="monotone"
                    dataKey="collected"
                    name="Payments received"
                    stroke="#18476C"
                    strokeWidth={2.8}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    dot={{ r: 4, fill: "var(--color-card)", stroke: "#18476C", strokeWidth: 2 }}
                    activeDot={{ r: 6, fill: "#18476C", stroke: "var(--color-card)", strokeWidth: 2 }}
                    animationDuration={700}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="grid h-[220px] place-items-center text-sm text-muted-foreground">
              {revenueLive ? "No payments received in this period yet." : "Revenue data is unavailable."}
            </div>
          )}
        </Panel>

        <Panel
          title="Leads by source"
          action={<ChartPeriodSelect value={leadSourcePeriod} onChange={setLeadSourcePeriod} label="Leads by source period" />}
        >
          {periodLeadSources.length > 0 ? (
            <div className="h-[220px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={periodLeadSources} margin={{ top: 8, right: 12, bottom: 0, left: 0 }}>
                  <CartesianGrid strokeDasharray="3 6" stroke="var(--color-border)" vertical={false} />
                  <XAxis dataKey="source" tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: "var(--color-muted-foreground)" }} />
                  <YAxis allowDecimals={false} tickLine={false} axisLine={false} width={32} tick={{ fontSize: 11, fill: "var(--color-muted-foreground)" }} />
                  <Tooltip
                    formatter={(value) => [`${value} leads`, "Leads"]}
                    cursor={{ fill: "var(--color-muted)" }}
                    contentStyle={{
                      borderRadius: 12,
                      border: "1px solid var(--color-border)",
                      background: "var(--color-card)",
                      fontSize: 12
                    }}
                  />
                  <Bar dataKey="count" name="Leads" radius={[8, 8, 0, 0]} fill="var(--color-chart-2)" barSize={28} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="grid h-[220px] place-items-center text-sm text-muted-foreground">
              No leads were created in this period.
            </div>
          )}
        </Panel>

        <Panel
          title="Leads by stage"
          action={<ChartPeriodSelect value={leadStagePeriod} onChange={setLeadStagePeriod} label="Leads by stage period" />}
        >
          {leadStages.length > 0 ? (
            <div className="h-[220px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={leadStages} margin={{ top: 8, right: 12, bottom: 0, left: 0 }}>
                  <CartesianGrid strokeDasharray="3 6" stroke="var(--color-border)" vertical={false} />
                  <XAxis dataKey="stage" tickLine={false} axisLine={false} tick={{ fontSize: 10, fill: "var(--color-muted-foreground)" }} />
                  <YAxis allowDecimals={false} tickLine={false} axisLine={false} width={32} tick={{ fontSize: 11, fill: "var(--color-muted-foreground)" }} />
                  <Tooltip
                    formatter={(value) => [`${value} leads`, "Leads"]}
                    cursor={{ fill: "var(--color-muted)" }}
                    contentStyle={{
                      borderRadius: 12,
                      border: "1px solid var(--color-border)",
                      background: "var(--color-card)",
                      fontSize: 12
                    }}
                  />
                  <Bar dataKey="count" name="Leads" radius={[8, 8, 0, 0]} fill="var(--color-chart-1)" barSize={28} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="grid h-[220px] place-items-center text-sm text-muted-foreground">
              No leads to show yet.
            </div>
          )}
        </Panel>
      </div>
    </div>
  );
}

export default function Dashboard() {
  const { user } = useAuth();
  const {
    kpis,
    leads,
    followUps,
    revenueTrend,
    sourceSplit,
    sourceLive,
    revenueLive,
    stageFunnel,
    sales,
    followUpLive
  } = useDashboard();
  const { data: activities } = useActivities();
  const { data: users, loading: usersLoading } = useUsers();
  const { agenda } = useAgenda();
  const isSalesPerson = String(user?.role ?? "").toUpperCase() === "SALES_PERSON";
  const isAdmin = String(user?.role ?? "").toUpperCase() === "ADMIN";
  const [periodDays, setPeriodDays] = useState(30);
  const [selectedSalespersonId, setSelectedSalespersonId] = useState("");
  const salespeople = useMemo(() => getSalespeople(users), [users]);
  const selectedSalesperson = salespeople.find(
    (person) => String(person.id) === selectedSalespersonId
  );

  const maxSource = Math.max(0, ...sourceSplit.map((s) => s.value));
  const topStageCount = stageFunnel[0]?.count ?? 1;
  const [dashboardDate,setDashboardDate]=useState(()=>new Date());
  useEffect(()=>{const timer=setInterval(()=>setDashboardDate(new Date()),30000);return ()=>clearInterval(timer);},[]);
  return <AppShell
    title="Dashboard"
    dashboardAttendance={isSalesPerson?<AttendanceControls/>:null}
    dashboardDate={dashboardDate.toLocaleDateString("en-IN",{timeZone:"Asia/Kolkata",weekday:"long",day:"numeric",month:"long",year:"numeric"})}
    actions={
      <div className="qiro-filter-bar flex w-full flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-white p-3.5 shadow-2xs">
        <div className="flex flex-wrap items-center gap-3">
          {isAdmin && (
            <SalespersonFilter
              users={users}
              value={selectedSalespersonId}
              onChange={setSelectedSalespersonId}
            />
          )}
          {(isAdmin || isSalesPerson) && (
            <div className="qiro-filter-bar inline-flex items-center gap-2 rounded-xl border border-border bg-white px-3 py-1.5 shadow-2xs">
              <span className="text-xs font-bold uppercase tracking-wide text-[#64748B]">Period</span>
              <select
                aria-label="Dashboard date range"
                value={periodDays}
                onChange={(e) => setPeriodDays(Number(e.target.value))}
                className="h-7 cursor-pointer bg-transparent pr-2 text-sm font-semibold text-foreground outline-none"
              >
                <option value={7}>Last 7 days</option>
                <option value={30}>Last 30 days</option>
                <option value={60}>Last 60 days</option>
                <option value={90}>Last 90 days</option>
              </select>
            </div>
          )}
        </div>
        {!isSalesPerson && <Link
          to="/pipeline"
          className="brand-surface inline-flex h-10 items-center gap-2 rounded-xl px-4 text-sm font-semibold text-primary-foreground"
        >
          View pipeline <ArrowRight className="size-4" />
        </Link>}
      </div>
    }
  >
    {isSalesPerson ? (
      <SalespersonDashboard
        userId={user?.id}
        sales={sales}
        leads={leads}
        periodDays={periodDays}
        revenueLive={revenueLive}
        sourceLive={sourceLive}
      />
    ) : isAdmin ? (
      <AdminDashboard
        leads={leads}
        followUps={followUps}
        sales={sales}
        users={users}
        usersLoading={usersLoading}
        selectedSalesperson={selectedSalesperson}
        periodDays={periodDays}
        revenueLive={revenueLive}
        followUpLive={followUpLive}
      />
    ) : <>
      <div className="qiro-stagger grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {kpis.map((k) => <StatCard key={k.label} {...k} />)}
      </div>

      <div className="grid gap-6 xl:grid-cols-[1.6fr_1fr]">
        <Panel
          title="Revenue and expected sales"
          action={<div className="flex items-center gap-3 text-xs font-semibold">
            <span className="flex items-center gap-1.5 text-muted-foreground">
              <span className="size-2 rounded-full bg-chart-1" /> Expected sales
            </span>
            <span className="flex items-center gap-1.5 text-muted-foreground">
              <span className="size-2 rounded-full bg-chart-3" /> Collected
            </span>
          </div>}
          bodyClassName="pl-1 pr-3"
        >
          <div className="h-[260px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={revenueTrend} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
                <defs>
                  <linearGradient id="pipeFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="var(--color-chart-1)" stopOpacity={0.32} />
                    <stop offset="100%" stopColor="var(--color-chart-1)" stopOpacity={0.02} />
                  </linearGradient>
                  <linearGradient id="wonFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="var(--color-chart-3)" stopOpacity={0.34} />
                    <stop offset="100%" stopColor="var(--color-chart-3)" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 6" stroke="var(--color-border)" vertical={false} />
                <XAxis
                  dataKey="month"
                  tickLine={false}
                  axisLine={false}
                  tick={{ fontSize: 12, fill: "var(--color-muted-foreground)" }}
                />
                <YAxis
                  tickLine={false}
                  axisLine={false}
                  width={34}
                  tick={{ fontSize: 12, fill: "var(--color-muted-foreground)" }}
                />
                <Tooltip
                  formatter={(value, name) => [currency(Number(value) * 100000), name]}
                  contentStyle={{
                    borderRadius: 12,
                    border: "1px solid var(--color-border)",
                    background: "var(--color-card)",
                    fontSize: 12,
                    boxShadow: "var(--shadow-float)"
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="pipeline"
                  name="Expected sales"
                  stroke="var(--color-chart-1)"
                  strokeWidth={2.4}
                  fill="url(#pipeFill)"
                />
                <Area
                  type="monotone"
                  dataKey="won"
                  name="Money received"
                  stroke="var(--color-chart-3)"
                  strokeWidth={2.4}
                  fill="url(#wonFill)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </Panel>

        <Panel title="Today's schedule">
          <ol className="space-y-3">
            {agenda.map((item) => <li key={item.time} className="flex gap-3">
              <span className="numeric w-12 pt-1 text-xs font-bold text-muted-foreground">
                {item.time}
              </span>
              <div
                className={`flex-1 rounded-xl px-3 py-2.5 ${toneRing[item.tone]}`}
              >
                <p className="text-sm font-semibold">{item.title}</p>
                <p className="text-xs opacity-80">{item.meta}</p>
              </div>
            </li>)}
          </ol>
        </Panel>
      </div>

      <div className="grid gap-6 xl:grid-cols-[1fr_1fr_1fr]">
        <Panel title="Leads by stage">
          <ul className="space-y-3">
            {stageFunnel.map((s) => <li key={s.stage}>
              <div className="flex items-baseline justify-between text-sm">
                <span className="font-semibold">{s.stage}</span>
                <span className="numeric text-xs text-muted-foreground">
                  {s.count} · {currency(s.value)}
                </span>
              </div>
              <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-muted">
                <div
                  className="brand-surface h-full rounded-full"
                  style={{ width: `${s.count / topStageCount * 100}%` }}
                />
              </div>
            </li>)}
          </ul>
        </Panel>

        <Panel title="Where leads come from" bodyClassName="px-2 pb-4">
          <div className="h-[212px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={sourceSplit} margin={{ top: 8, right: 12, bottom: 0, left: 0 }}>
                <CartesianGrid strokeDasharray="3 6" stroke="var(--color-border)" vertical={false} />
                <XAxis
                  dataKey="source"
                  tickLine={false}
                  axisLine={false}
                  tick={{ fontSize: 11, fill: "var(--color-muted-foreground)" }}
                />
                <YAxis hide domain={[0, maxSource + 12]} />
                <Tooltip
                  cursor={{ fill: "var(--color-muted)" }}
                  contentStyle={{
                    borderRadius: 12,
                    border: "1px solid var(--color-border)",
                    background: "var(--color-card)",
                    fontSize: 12
                  }}
                />
                <Bar dataKey="value" radius={[8, 8, 0, 0]} fill="var(--color-chart-2)" barSize={26} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Panel>

        <Panel
          title="Recent activity"
          action={<Link to="/follow-ups" className="text-xs font-semibold text-primary">
            View all
          </Link>}
        >
          <ol className="space-y-4">
            {activities.slice(0, 5).map((a) => {
              const Icon = activityIcon[a.type] ?? ActivityIcon;
              return <li key={a.id} className="flex gap-3">
                <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-accent text-accent-foreground">
                  <Icon className="size-4" />
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-foreground">{a.subject}</p>
                  <p className="truncate text-xs text-muted-foreground">{a.detail}</p>
                  <p className="mt-0.5 text-[11px] text-muted-foreground/80">
                    {a.actor} · {a.when}
                  </p>
                </div>
              </li>;
            })}
          </ol>
        </Panel>
      </div>

      <div className="grid gap-6 xl:grid-cols-2">
        <Panel
          title="Hot leads"
          action={<Link to="/leads" className="text-xs font-semibold text-primary">
            All leads
          </Link>}
          bodyClassName="p-0"
        >
          <ul className="divide-y divide-border">
            {leads.filter((l) => l.stage !== "Lost").sort((a, b) => b.score - a.score).slice(0, 5).map((l) => <li key={l.id} className="flex items-center gap-3 px-5 py-3.5">
              <Avatar initials={initialsOf(l.name)} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold">{l.name}</p>
                <p className="truncate text-xs text-muted-foreground">
                  {l.company} · {l.city}
                </p>
              </div>
              <Chip tone={stageTone(l.stage)}>{l.stage}</Chip>
              <span className="numeric hidden w-24 text-right text-sm font-bold sm:block">
                {currency(l.value)}
              </span>
            </li>)}
          </ul>
        </Panel>

        <Panel
          title="Recent follow-ups"
          action={<Link to="/follow-ups" className="text-xs font-semibold text-primary">
            See all
          </Link>}
          bodyClassName="p-0"
        >
          <ul className="divide-y divide-border">
            {followUps.slice(0, 5).map((f) => <li key={f.id} className="flex items-center gap-3 px-5 py-3.5">
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold">{f.lead}</p>
                <p className="truncate text-xs text-muted-foreground">{f.note}</p>
              </div>
              <span className="hidden text-xs text-muted-foreground sm:block">{f.due}</span>
              <Chip tone={statusTone(f.status)} dot>
                {f.status === "Overdue" ? "Late" : f.status}
              </Chip>
            </li>)}
          </ul>
        </Panel>
      </div>
    </>}
  </AppShell>;
}
