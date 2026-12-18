import { useMemo, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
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
import { CalendarDays, Download, IndianRupee, TrendingUp, Users as UsersIcon, Wallet } from "lucide-react";
import { jsPDF } from "jspdf";
import { AppShell, TableShell, Td, Th } from "../components/crm/AppShell";
import { SalespersonFilter } from "../components/crm/SalespersonFilter";
import { Avatar, Chip, LoadingDots, Panel, StatCard, initialsOf } from "../components/crm/ui-bits";
import { EmptyRow } from "../components/crm/form";
import { currency } from "../lib/crm-data";
import { useDashboard, useLookups, useMySalary, useQuotations, useSalaries } from "../lib/crm-store";
import { filterBySalesperson, getSalespeople } from "../lib/salespeople";
import { useAuth } from "../lib/auth";

const pieColors = [
  "var(--color-chart-1)",
  "var(--color-chart-2)",
  "var(--color-chart-3)",
  "var(--color-chart-4)",
  "var(--color-chart-5)"
];
const tooltipStyle = {
  borderRadius: 12,
  border: "1px solid var(--color-border)",
  background: "var(--color-card)",
  fontSize: 12
};

export default function Reports() {
  const { user } = useAuth();
  const { users } = useLookups();
  const isAdmin = String(user?.role ?? "").toUpperCase() === "ADMIN";
  const [selectedSalespersonId, setSelectedSalespersonId] = useState("");
  const [reportSection, setReportSection] = useState("all"); // "all" | "revenue" | "salesperson"
  const [revenuePeriod, setRevenuePeriod] = useState(30);
  const salespeople = useMemo(() => getSalespeople(users), [users]);
  const selectedSalesperson = isAdmin
    ? salespeople.find((person) => String(person.id) === selectedSalespersonId)
    : null;
  const effectiveSalesperson =
    selectedSalesperson ??
    (String(user?.role ?? "").toUpperCase() === "SALES_PERSON"
      ? { id: user.id, name: user.name }
      : null);

  const {
    leads,
    sales,
    loading: dashboardLoading,
    repPerformance,
    sourceSplit,
    stageFunnel
  } = useDashboard(effectiveSalesperson);

  const revenueTrend = useMemo(() => {
    const end = new Date();
    end.setHours(23, 59, 59, 999);
    const start = new Date(end);
    start.setHours(0, 0, 0, 0);
    start.setDate(start.getDate() - revenuePeriod + 1);
    const daily = revenuePeriod <= 30;
    const keyFor = (date) => {
      const x = new Date(date);
      x.setHours(0, 0, 0, 0);
      if (!daily) x.setDate(x.getDate() - ((x.getDay() + 6) % 7));
      return x.getTime();
    };
    const buckets = new Map();
    for (const d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
      const k = keyFor(d);
      if (!buckets.has(k)) {
        buckets.set(k, {
          label: d.toLocaleDateString("en-IN", { day: "numeric", month: "short" }),
          collected: 0
        });
      }
    }
    sales.forEach((sale) => {
      const rawDate = sale.raw?.sale_date || sale.raw?.created_at;
      if (!rawDate) return;
      const d = new Date(rawDate);
      if (Number.isNaN(d.getTime()) || d < start || d > end) return;
      const row = buckets.get(keyFor(d));
      if (row) row.collected += Number(sale.totalCollected ?? sale.amountPaid ?? 0);
    });
    return [...buckets.values()];
  }, [sales, revenuePeriod]);
  const { leads: allLeads, deals: allDeals, sales: allSales } = useDashboard(null);
  const { data: quotations, loading: quotationsLoading } = useQuotations();
  const { data: salaryProfiles, loading: salariesLoading } = useSalaries(isAdmin);
  const { data: mySalaryProfile, loading: mySalaryLoading } = useMySalary(!isAdmin);

  const sentQuotationsFor = (person) =>
    quotations.filter((quotation) => {
      const wasSent =
        String(quotation.status ?? "").toUpperCase() === "SENT" ||
        quotation.email_sent === true ||
        quotation.email_sent === "true" ||
        Boolean(quotation.sent_at || quotation.email_sent_at);
      if (!wasSent) return false;
      if (!person) return true;
      const linkedLead = allLeads.find((lead) => String(lead.raw?.id) === String(quotation.lead_id));
      const ownerIds = [
        quotation.assigned_to,
        quotation.created_by,
        linkedLead?.raw?.assigned_to
      ].filter((id) => id !== undefined && id !== null && id !== "");
      return ownerIds.some((id) => String(id) === String(person.id));
    });

  const sentQuotations = sentQuotationsFor(effectiveSalesperson);

  const reportProfiles = isAdmin
    ? salaryProfiles.filter((profile) => profile.user?.role === "SALES_PERSON")
    : mySalaryProfile
      ? [mySalaryProfile]
      : [];
  const selectedProfile = selectedSalesperson
    ? reportProfiles.find((profile) => String(profile.user?.id) === String(selectedSalesperson.id))
    : null;
  const scopedProfiles = selectedSalesperson
    ? selectedProfile
      ? [selectedProfile]
      : []
    : reportProfiles;

  const targetAmount = scopedProfiles.reduce(
    (total, profile) => total + (Number(profile.target?.targetAmount) || 0),
    0
  );
  const achievedTarget = scopedProfiles.reduce(
    (total, profile) => total + (Number(profile.target?.achievedSales) || 0),
    0
  );
  const targetCompletion = targetAmount > 0 ? (achievedTarget / targetAmount) * 100 : 0;
  const incentiveRates = scopedProfiles
    .map((profile) => Number(profile.target?.incentivePercent))
    .filter(Number.isFinite);
  const incentiveRate = selectedSalesperson
    ? incentiveRates[0]
    : incentiveRates.length
      ? incentiveRates.reduce((total, rate) => total + rate, 0) / incentiveRates.length
      : undefined;
  const profileLoading = isAdmin ? salariesLoading : mySalaryLoading;
  const percentLabel = (value) => `${Number(value.toFixed(1)).toString()}%`;

  // Individual Salesperson Report rows (for Admin overview or selected salesperson)
  const individualReports = useMemo(() => {
    const list = effectiveSalesperson
      ? [{ id: effectiveSalesperson.id, name: effectiveSalesperson.name }]
      : salespeople;

    return list.map((person) => {
      const pLeads = filterBySalesperson(allLeads, person);
      const pDeals = filterBySalesperson(allDeals, person);
      const pSales = filterBySalesperson(allSales, person);
      const pQuotes = sentQuotationsFor(person);
      const profile = reportProfiles.find((pr) => String(pr.user?.id) === String(person.id));

      const totalBilled = pSales.reduce((s, row) => s + Number(row.totalBilled ?? row.amount ?? 0), 0);
      const collectedRevenue = pSales.reduce((s, row) => s + Number(row.collectedExclGst ?? row.totalCollected ?? row.amountPaid ?? 0), 0);
      const collectedExclGst = pSales.reduce((s, row) => s + Number(row.collectedExclGst ?? row.totalCollected ?? row.amountPaid ?? 0), 0);
      const pendingRevenue = pSales.reduce((s, row) => s + Number(row.balanceDue || 0), 0);
      const closedDeals = pDeals.filter((d) => d.stage === "Deal done").length;
      const targetAmt = Number(profile?.target?.targetAmount || 0);
      const incentivePct = Number(profile?.target?.incentivePercent ?? 0);
      const earnedBonus = Number(profile?.target?.earnedBonus || 0);
      const achievedForTarget = profile?.target?.achievedSales !== undefined ? Number(profile.target.achievedSales) : collectedExclGst;
      const completion = targetAmt > 0 ? Math.round((achievedForTarget / targetAmt) * 1000) / 10 : 0;

      return {
        id: person.id,
        name: person.name,
        leadsCount: pLeads.length,
        quotesSent: pQuotes.length,
        closedDeals,
        invoicesCount: pSales.length,
        targetAmount: targetAmt,
        incentivePercent: incentivePct,
        earnedBonus,
        completion,
        totalBilled,
        collectedRevenue,
        pendingRevenue
      };
    });
  }, [effectiveSalesperson, salespeople, allLeads, allDeals, allSales, quotations, reportProfiles]);

  // Total Revenue Report summary (always includes all salespeople revenue breakdown)
  const totalAllCollected = useMemo(
    () => allSales.reduce((s, row) => s + Number(row.totalCollected ?? row.amountPaid ?? 0), 0),
    [allSales]
  );

  const revenueByAllSalespeople = useMemo(() => {
    return salespeople.map((person) => {
      const pSales = filterBySalesperson(allSales, person);
      const billed = pSales.reduce((s, row) => s + Number(row.totalBilled ?? row.amount ?? 0), 0);
      const collected = pSales.reduce((s, row) => s + Number(row.totalCollected ?? row.amountPaid ?? 0), 0);
      const pending = pSales.reduce((s, row) => s + Number(row.balanceDue || 0), 0);
      const share = totalAllCollected > 0 ? Math.round((collected / totalAllCollected) * 1000) / 10 : 0;
      return {
        id: person.id,
        name: person.name,
        invoices: pSales.length,
        billed,
        collected,
        pending,
        share
      };
    });
  }, [salespeople, allSales, totalAllCollected]);

  const revenueSummary = useMemo(() => {
    const totalBilled = sales.reduce((s, row) => s + Number(row.totalBilled ?? row.amount ?? 0), 0);
    const totalCollected = sales.reduce((s, row) => s + Number(row.totalCollected ?? row.amountPaid ?? 0), 0);
    const totalCollectedExclGst = sales.reduce((s, row) => s + Number(row.collectedExclGst ?? row.totalCollected ?? row.amountPaid ?? 0), 0);
    const totalPending = sales.reduce((s, row) => s + Number(row.balanceDue || 0), 0);
    const totalGst = sales.reduce((s, row) => s + Number(row.raw?.tax || 0), 0);
    return {
      totalBilled,
      totalCollected,
      totalCollectedExclGst,
      totalPending,
      totalGst,
      invoiceCount: sales.length
    };
  }, [sales]);

  const reportCards = [
    {
      label: "Leads received",
      value: dashboardLoading ? "—" : String(leads.length),
      accentClass: "border-l-[#2563EB]"
    },
    {
      label: "Quotations sent",
      value: quotationsLoading ? "—" : String(sentQuotations.length),
      accentClass: "border-l-[#7C3AED]"
    },
    {
      label: "Target achieved",
      value: profileLoading ? "—" : scopedProfiles.length ? currency(achievedTarget) : "—",
      ...(targetAmount > 0 && {
        delta: `${percentLabel(targetCompletion)} of ${currency(targetAmount)}`,
        trend: targetCompletion >= 100 ? "up" : "down"
      }),
      accentClass: "border-l-[#16A34A]"
    },
    {
      label: "Incentive percentage",
      value: profileLoading || incentiveRate === undefined ? "—" : percentLabel(incentiveRate),
      accentClass: "border-l-[#D97706]"
    }
  ];

  const downloadReport = (singleRep = null) => {
    const doc = new jsPDF({ unit: "pt", format: "a4" });
    const margin = 44;
    const contentWidth = doc.internal.pageSize.getWidth() - margin * 2;
    const pageBottom = doc.internal.pageSize.getHeight() - margin;
    let y = margin;
    const ensureSpace = (height) => {
      if (y + height > pageBottom) {
        doc.addPage();
        y = margin;
      }
    };
    const section = (title, items) => {
      ensureSpace(34);
      doc.setFont("helvetica", "bold");
      doc.setFontSize(12);
      doc.text(title, margin, y);
      y += 20;
      items.forEach((item) => {
        const text = String(item).replace(/₹/g, "INR ");
        doc.setFont("helvetica", "normal");
        doc.setFontSize(9);
        const lines = doc.splitTextToSize(text, contentWidth);
        const height = lines.length * 13 + 5;
        ensureSpace(height);
        doc.text(lines, margin, y);
        y += height;
      });
      y += 10;
    };

    doc.setFont("helvetica", "bold");
    doc.setFontSize(18);
    doc.text(singleRep ? `Salesperson Report — ${singleRep.name}` : "Qiro CRM — Sales & Revenue Report", margin, y);
    y += 22;
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    doc.text(`Generated ${new Date().toLocaleDateString("en-IN")}`, margin, y);
    y += 25;

    if (singleRep) {
      section("Individual Salesperson Summary", [
        `Salesperson: ${singleRep.name}`,
        `Leads Assigned: ${singleRep.leadsCount}`,
        `Quotations Sent: ${singleRep.quotesSent}`,
        `Deals Closed: ${singleRep.closedDeals}`,
        `Target Sales: ${currency(singleRep.targetAmount)} (${singleRep.completion}% achieved)`,
        `Incentive Rate: ${singleRep.incentivePercent}% · Earned Bonus: ${currency(singleRep.earnedBonus)}`,
        `Total Invoiced: ${currency(singleRep.totalBilled)}`,
        `Revenue Collected (Excl. GST): ${currency(singleRep.collectedRevenue)}`,
        `Pending Receivables: ${currency(singleRep.pendingRevenue)}`
      ]);
      const repInvoices = filterBySalesperson(allSales, { id: singleRep.id, name: singleRep.name });
      section(
        "Invoices",
        repInvoices.length
          ? repInvoices.map(
            (s) => `${s.id} · ${s.customer} · Billed: ${currency(s.amount)} · Paid: ${currency(s.amountPaid)} · Status: ${s.status}`
          )
          : ["No invoices recorded."]
      );
      doc.save(`salesperson-report-${singleRep.name.toLowerCase().replace(/\s+/g, "-")}.pdf`);
      return;
    }

    section(
      "Total Revenue Report",
      [
        `Total Invoiced: ${currency(revenueSummary.totalBilled)}`,
        `Collected Revenue (Excl. GST): ${currency(revenueSummary.totalCollectedExclGst)}`,
        `Collected Revenue (With GST): ${currency(revenueSummary.totalCollected)}`,
        `Pending Receivables: ${currency(revenueSummary.totalPending)}`,
        `Total Invoices: ${revenueSummary.invoiceCount}`
      ]
    );
    section(
      "Individual Salesperson Performance",
      individualReports.map(
        (r) =>
          `${r.name} | Leads: ${r.leadsCount} | Closed: ${r.closedDeals} | Target: ${currency(r.targetAmount)} (${r.completion}%) | Collected (Excl. GST): ${currency(r.collectedRevenue)}`
      )
    );
    section(
      "Revenue by Salesperson (INR lakh)",
      repPerformance.map((item) => `${item.rep}: ${item.collected}`)
    );
    section(
      "Monthly Revenue Trend (INR lakh)",
      revenueTrend.map((item) => `${item.month}: ${item.won}`)
    );
    section("Leads by source", sourceSplit.map((item) => `${item.source}: ${item.value} leads`));
    section("Leads by stage", stageFunnel.map((item) => `${item.stage}: ${item.count} leads`));

    doc.save(`qiro-crm-report-${new Date().toISOString().slice(0, 10)}.pdf`);
  };

  return (
    <AppShell
      title="Reports"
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
            {isAdmin && <div className="qiro-filter-bar inline-flex items-center gap-2 rounded-xl border border-border bg-white px-3 py-1.5 shadow-2xs">
              <select
                aria-label="Report type"
                value={reportSection}
                onChange={(e) => setReportSection(e.target.value)}
                className="h-7 cursor-pointer bg-transparent pr-2 text-sm font-semibold text-foreground outline-none"
              >
                <option value="all">All Reports (Salesperson &amp; Revenue)</option>
                <option value="revenue">Total Revenue Report</option>
                <option value="salesperson">Salesperson Report</option>
              </select>
            </div>}
          </div>
          <button
            type="button"
            onClick={() => downloadReport(null)}
            className="brand-surface inline-flex h-10 items-center gap-2 rounded-xl px-4 text-sm font-semibold text-primary-foreground"
          >
            <Download className="size-4" /> Download PDF
          </button>
        </div>
      }
    >
      <div className="qiro-stagger grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {reportCards.map((item) => <StatCard key={item.label} {...item} />)}
      </div>

      {/* Total Revenue Report Section */}
      {(reportSection === "all" || reportSection === "revenue") && (
        <Panel title="Total Revenue Report (All Salespeople)">
          <div className="qiro-stagger grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard
              label="Total Invoiced"
              value={currency(revenueSummary.totalBilled)}
              icon={IndianRupee}
              accentClass="border-l-[#18476C]"
            />
            <StatCard
              label="Collected Revenue (Excl. GST)"
              value={currency(revenueSummary.totalCollectedExclGst)}
              icon={TrendingUp}
              accentClass="border-l-[#16A34A]"
              valueClass="text-emerald-700"
            />
            <StatCard
              label="Collected Revenue (With GST)"
              value={currency(revenueSummary.totalCollected)}
              icon={UsersIcon}
              accentClass="border-l-[#7C3AED]"
              valueClass="text-[#7C3AED]"
            />
            <StatCard
              label="Pending Receivables"
              value={currency(revenueSummary.totalPending)}
              icon={Wallet}
              accentClass="border-l-[#D97706]"
              valueClass="text-amber-700"
            />
          </div>

          {isAdmin && (
            <div className="mt-6">
              <TableShell>
                <thead>
                  <tr>
                    <Th>Salesperson</Th>
                    <Th className="text-right">Invoices</Th>
                    <Th className="text-right">Total Billed</Th>
                    <Th className="text-right">Collected Revenue</Th>
                    <Th className="text-right">Pending</Th>
                    <Th className="text-right">Revenue Share</Th>
                  </tr>
                </thead>
                <tbody>
                  {revenueByAllSalespeople.length === 0 ? (
                    <EmptyRow colSpan={6} message="No salespeople found." />
                  ) : (
                    revenueByAllSalespeople.map((row) => (
                      <tr key={row.id} className="transition-colors hover:bg-muted/50">
                        <Td className="font-semibold text-[#0F172A]">{row.name}</Td>
                        <Td className="numeric text-right">{row.invoices}</Td>
                        <Td className="numeric text-right font-semibold">{currency(row.billed)}</Td>
                        <Td className="numeric text-right font-bold text-emerald-700">{currency(row.collected)}</Td>
                        <Td className="numeric text-right font-semibold text-amber-700">{currency(row.pending)}</Td>
                        <Td className="numeric text-right font-semibold text-[#18476C]">{row.share}%</Td>
                      </tr>
                    ))
                  )}
                </tbody>
              </TableShell>
            </div>
          )}
        </Panel>
      )}

      {/* Individual Salesperson Report Table */}
      {(reportSection === "all" || reportSection === "salesperson") && (
        <Panel title="Individual Salesperson Report" bodyClassName="p-0">
          <TableShell>
            <thead>
              <tr>
                <Th>Salesperson</Th>
                <Th className="text-right">Leads</Th>
                <Th className="text-right">Quotes Sent</Th>
                <Th className="text-right">Closed Deals</Th>
                <Th className="text-right">Target Sales</Th>
                <Th className="text-right">Incentive %</Th>
                <Th className="text-right">Revenue Collected (Excl. GST)</Th>
                <Th className="text-right">Pending</Th>
                <Th className="text-right">PDF</Th>
              </tr>
            </thead>
            <tbody>
              {individualReports.length === 0 ? (
                <EmptyRow colSpan={9} message="No salesperson data available." />
              ) : (
                individualReports.map((rep) => (
                  <tr key={rep.id} className="transition-colors hover:bg-muted/50">
                    <Td>
                      <div className="flex items-center gap-2.5">
                        <Avatar initials={initialsOf(rep.name)} />
                        <span className="font-semibold text-[#0F172A]">{rep.name}</span>
                      </div>
                    </Td>
                    <Td className="numeric text-right font-semibold">{rep.leadsCount}</Td>
                    <Td className="numeric text-right">{rep.quotesSent}</Td>
                    <Td className="numeric text-right font-semibold text-[#18476C]">{rep.closedDeals}</Td>
                    <Td className="numeric text-right">
                      <div>
                        <p className="font-semibold">{currency(rep.targetAmount)}</p>
                        <p className="text-[11px] text-muted-foreground">{rep.completion}% achieved</p>
                      </div>
                    </Td>
                    <Td className="numeric text-right">
                      <Chip tone="info">{rep.incentivePercent}%</Chip>
                    </Td>
                    <Td className="numeric text-right font-bold text-emerald-700">{currency(rep.collectedRevenue)}</Td>
                    <Td className="numeric text-right font-semibold text-amber-700">{currency(rep.pendingRevenue)}</Td>
                    <Td className="text-right">
                      <button
                        type="button"
                        onClick={() => downloadReport(rep)}
                        className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-border bg-white px-2.5 text-xs font-semibold text-[#18476C] hover:bg-muted"
                      >
                        <Download className="size-3.5" /> Report
                      </button>
                    </Td>
                  </tr>
                ))
              )}
            </tbody>
          </TableShell>
        </Panel>
      )}

      <div className="grid gap-6 xl:grid-cols-[1.4fr_1fr]">
        <Panel title="Revenue collected by salesperson" bodyClassName="px-2">
          <div className="h-[280px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={repPerformance} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 6" stroke="var(--color-border)" vertical={false} />
                <XAxis dataKey="rep" tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: "var(--color-muted-foreground)" }} />
                <YAxis tickLine={false} axisLine={false} width={30} tick={{ fontSize: 11, fill: "var(--color-muted-foreground)" }} />
                <Tooltip
                  cursor={{ fill: "var(--color-muted)" }}
                  formatter={(value) => [currency(Number(value) * 100000), "Revenue"]}
                  contentStyle={tooltipStyle}
                />
                <Bar dataKey="collected" name="Collected" radius={[8, 8, 0, 0]} fill="var(--color-chart-1)" barSize={24} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Panel>

        <Panel title="Where leads come from">
          <div className="h-[280px]">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={sourceSplit}
                  dataKey="value"
                  nameKey="source"
                  innerRadius={62}
                  outerRadius={100}
                  paddingAngle={3}
                  stroke="var(--color-card)"
                  strokeWidth={3}
                >
                  {sourceSplit.map((_, i) => <Cell key={i} fill={pieColors[i % pieColors.length]} />)}
                </Pie>
                <Tooltip contentStyle={tooltipStyle} />
                <Legend wrapperStyle={{ fontSize: 12 }} />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </Panel>
      </div>

      <div className="grid gap-6 xl:grid-cols-[1fr_1fr]">
        <Panel
          title="Monthly revenue collected"
          action={
            <div className="flex flex-wrap items-center gap-3 text-xs font-semibold">
              <span className="flex items-center gap-1.5 text-muted-foreground">
                <span className="size-2 rounded-full bg-chart-3" /> Money received
              </span>
              <div className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-[#F8FAFC] px-2.5 py-1 shadow-2xs">
                <CalendarDays className="size-3.5 shrink-0 text-[#18476C]" aria-hidden="true" />
                <select
                  aria-label="Monthly revenue collected period"
                  value={revenuePeriod}
                  onChange={(e) => setRevenuePeriod(Number(e.target.value))}
                  className="h-6 cursor-pointer bg-transparent pr-1 text-xs font-semibold text-foreground outline-none"
                >
                  <option value={7}>Last 7 days</option>
                  <option value={30}>Last 30 days</option>
                  <option value={60}>Last 60 days</option>
                  <option value={90}>Last 90 days</option>
                </select>
              </div>
            </div>
          }
          bodyClassName="pl-1 pr-3"
        >
          {dashboardLoading ? (
            <div className="grid h-[260px] place-items-center text-sm text-muted-foreground">
              <LoadingDots label="Loading revenue chart" />
            </div>
          ) : revenueTrend.length > 0 ? (
            <div className="h-[260px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={revenueTrend} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" vertical={false} />
                  <XAxis
                    dataKey="label"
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
                    contentStyle={{ ...tooltipStyle, boxShadow: "var(--shadow-float)" }}
                  />
                  <Line
                    type="monotone"
                    dataKey="collected"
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
              No revenue activity yet.
            </div>
          )}
        </Panel>

        <Panel title="Leads by stage">
          <ul className="space-y-3.5">
            {stageFunnel.map((s, i) => {
              const prev = stageFunnel[i - 1];
              const rate = prev && prev.count > 0 ? Math.round((s.count / prev.count) * 100) : 100;
              return (
                <li key={s.stage} className="flex items-center gap-3">
                  <span className="w-28 truncate text-sm font-semibold">{s.stage}</span>
                  <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-muted">
                    <div className="brand-surface h-full rounded-full" style={{ width: `${Math.min(100, rate)}%` }} />
                  </div>
                  <span className="numeric w-12 text-right text-xs font-bold text-muted-foreground">
                    {s.count}
                  </span>
                </li>
              );
            })}
          </ul>
        </Panel>
      </div>

      {(reportSection === "all" || reportSection === "revenue") && (
        <Panel title="Invoice Revenue Ledger" bodyClassName="p-0">
          <TableShell>
            <thead>
              <tr>
                <Th>Invoice #</Th>
                <Th>Client</Th>
                <Th>Salesperson</Th>
                <Th className="text-right">Total Billed</Th>
                <Th className="text-right">Collected</Th>
                <Th className="text-right">Balance</Th>
                <Th>Status</Th>
                <Th>Date</Th>
              </tr>
            </thead>
            <tbody>
              {sales.length === 0 ? (
                <EmptyRow colSpan={8} message="No invoices found for the selected filter." />
              ) : (
                sales.map((s) => (
                  <tr key={s.id} className="transition-colors hover:bg-muted/50">
                    <Td className="numeric font-semibold text-[#18476C]">{s.id}</Td>
                    <Td>
                      <p className="font-semibold">{s.customer}</p>
                      {s.company && <p className="text-xs text-muted-foreground">{s.company}</p>}
                    </Td>
                    <Td className="text-sm">{s.owner}</Td>
                    <Td className="numeric text-right font-semibold">{currency(s.totalBilled ?? s.amount)}</Td>
                    <Td className="numeric text-right font-semibold text-emerald-700">{currency(s.totalCollected ?? s.amountPaid)}</Td>
                    <Td className="numeric text-right font-semibold text-amber-700">{currency(s.balanceDue)}</Td>
                    <Td>
                      <Chip tone={s.status === "Paid" ? "success" : s.status === "Partial" ? "warning" : "muted"} dot>
                        {s.status}
                      </Chip>
                    </Td>
                    <Td className="text-xs text-muted-foreground">{s.date}</Td>
                  </tr>
                ))
              )}
            </tbody>
          </TableShell>
        </Panel>
      )}
    </AppShell>
  );
}
