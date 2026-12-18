import { useStaffFilter, filterBySalesperson } from "../components/crm/useStaffFilter";
import { useMemo, useState } from "react";
import {
  Award,
  CircleDollarSign,
  TrendingUp,
  Target,
  Edit,
  CheckCircle2,
  AlertCircle,
  Zap,
  Percent,
  ShieldCheck,
  Eye,
  Users
} from "lucide-react";
import { AppShell, GhostButton, TableShell, Td, Th } from "../components/crm/AppShell";
import { Avatar, Chip, LoadingDots, Panel, StatCard, initialsOf } from "../components/crm/ui-bits";
import {
  Field,
  FormModal,
  Input,
  SearchField,
  formValues
} from "../components/crm/form";
import { currency } from "../lib/crm-data";
import { crud, useSalaries, useMySalary } from "../lib/crm-store";
import { useAuth } from "../lib/auth";

function SalaryModal({ open, profile, onClose }) {
  if (!profile) return null;
  const { user, salary, target } = profile;

  const submit = async (fd) => {
    const body = formValues(fd);
    await crud.salaries.update(user.id, {
      basic_salary: Number(body.basic_salary) || 0,
      allowances: Number(body.allowances) || 0,
      deductions: Number(body.deductions) || 0,
      target_amount: Number(body.target_amount) || 0,
      incentive_percent: Number(body.incentive_percent) || 0,
      bonus: Number(body.fixed_incentive) || 0,
      target_start_date: body.target_start_date || null,
      target_end_date: body.target_end_date || null
    });
  };

  return (
    <FormModal
      open={open}
      wide
      title={`Set pay and sales target \u2014 ${user.name}`}
      description="Set this salesperson's base pay, monthly target, and incentives."
      submitLabel="Save changes"
      onClose={onClose}
      onSubmit={submit}
    >
      <div className="space-y-4">
        <div className="rounded-xl border border-primary/20 bg-primary-soft/30 p-3.5 text-xs text-primary-foreground flex items-center gap-2.5">
          <ShieldCheck className="size-4 shrink-0 text-primary" />
          <span>
            Changes take effect right away. Salespeople will see their updated pay and targets immediately.
          </span>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2 border-b border-border pb-2">
            <h4 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Monthly base pay (₹)</h4>
          </div>

          <Field label="Base salary (₹)" required>
            <Input
              type="number"
              name="basic_salary"
              defaultValue={profile.configured === false ? "" : salary.basicSalary}
              required
              min="0"
              step="1000"
              placeholder="e.g. 25000"
            />
          </Field>

          <Field label="Allowances (₹)">
            <Input
              type="number"
              name="allowances"
              defaultValue={salary.allowances}
              min="0"
              step="500"
              placeholder="HRA, Travel, Medical, etc."
            />
          </Field>

          <Field label="Deductions (₹)">
            <Input
              type="number"
              name="deductions"
              defaultValue={salary.deductions}
              min="0"
              step="500"
              placeholder="PF, Tax, TDS, etc."
            />
          </Field>

          <Field label="Fixed incentive (₹)">
            <Input
              type="number"
              name="fixed_incentive"
              defaultValue={salary.fixedBonus}
              min="0"
              step="1000"
              placeholder="0 if performance only"
            />
          </Field>

          <div className="sm:col-span-2 border-b border-border pb-2 pt-2">
            <h4 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Monthly sales target and incentive</h4>
          </div>

          <Field label="Monthly Target (₹)" required>
            <Input
              type="number"
              name="target_amount"
              defaultValue={profile.configured === false ? "" : target.targetAmount}
              required
              min="0"
              step="10000"
              placeholder="e.g. 500000"
            />
          </Field>

          <Field label="Incentive rate (% · min 10%)" required>
            <Input
              type="number"
              name="incentive_percent"
              defaultValue={profile.configured === false ? 10 : Math.max(10, Number(target.incentivePercent) || 10)}
              required
              min="10"
              max="100"
              step="0.5"
              placeholder="10"
            />
          </Field>

          <Field label="Target start date">
            <Input
              type="date"
              name="target_start_date"
              defaultValue={target.targetStartDate ? String(target.targetStartDate).slice(0, 10) : ""}
            />
          </Field>

          <Field label="Target end date">
            <Input
              type="date"
              name="target_end_date"
              defaultValue={target.targetEndDate ? String(target.targetEndDate).slice(0, 10) : ""}
            />
          </Field>
        </div>

        <div className="rounded-xl border border-border bg-muted/30 p-3 text-xs text-muted-foreground space-y-1">
          <p className="font-semibold text-foreground">How incentives work (paid invoices excl. GST · 10% per tier):</p>
          <p>• Earn 10% incentive (minimum 10%) on the starting threshold of each ₹1,00,000 sales tier.</p>
          <p>• Tier 1 (₹1L–₹1.99L): 10% = ₹10,000 · Tier 2 (₹2L–₹2.99L): 10% = ₹20,000 · Tier 3 (₹3L–₹3.99L): 10% = ₹30,000 · Tier 4 (₹4L–₹4.99L): 10% = ₹40,000.</p>
          <p>• Below ₹1,00,000 paid invoice sales (excl. GST): ₹0 tier incentive.</p>
        </div>
      </div>
    </FormModal>
  );
}

export default function Compensation() {
  const staff = useStaffFilter();
  const { user } = useAuth();
  const isAdmin = String(user?.role ?? "").toUpperCase() === "ADMIN";

  const { data: all_adminProfiles, loading: adminLoading } = useSalaries();
  const adminProfiles = useMemo(() => staff.person ? all_adminProfiles.filter(p => String(p.user.id) === String(staff.person.id)) : all_adminProfiles, [all_adminProfiles, staff.person]);
  const { data: myProfile, loading: myLoading } = useMySalary();

  const [query, setQuery] = useState("");
  const [editProfile, setEditProfile] = useState(null);

  // Filtered rows for Admin
  const filteredProfiles = useMemo(() => {
    if (!Array.isArray(adminProfiles)) return [];
    const q = query.trim().toLowerCase();
    if (!q) return adminProfiles;
    return adminProfiles.filter((p) =>
      [p.user.name, p.user.email, p.user.role].join(" ").toLowerCase().includes(q)
    );
  }, [adminProfiles, query]);

  // Aggregate stats for Admin
  const stats = useMemo(() => {
    if (!Array.isArray(adminProfiles) || adminProfiles.length === 0) {
      return {
        totalPayroll: 0,
        totalTarget: 0,
        totalAchieved: 0,
        avgCompletion: 0,
        totalIncentive: 0
      };
    }
    let totalPayroll = 0;
    let totalTarget = 0;
    let totalAchieved = 0;
    let totalIncentive = 0;

    adminProfiles.forEach((p) => {
      totalPayroll += p.totalProjectedPayout || 0;
      totalTarget += p.target?.targetAmount || 0;
      totalAchieved += p.target?.achievedSales || 0;
      totalIncentive += p.target?.earnedBonus || 0;
    });

    const avgCompletion = totalTarget > 0 ? Math.round((totalAchieved / totalTarget) * 100) : 0;
    return { totalPayroll, totalTarget, totalAchieved, avgCompletion, totalIncentive };
  }, [adminProfiles]);

  if (!isAdmin) {
    // SALESPERSON VIEW: Clean, read-only personal dashboard
    const p = myProfile;
    const completion = p?.target?.completionRate || 0;
    const isTargetAchieved = completion >= 100;

    return (
      <AppShell
        title="My pay and sales target"
        subtitle="See your monthly pay, sales target, and earned incentives."
      >
        {myLoading ? (
          <div className="py-12 text-center text-sm text-muted-foreground">
            <LoadingDots label="Loading your pay details" className="justify-center" />
          </div>
        ) : !p ? (
          <div className="py-12 text-center text-sm text-muted-foreground">No pay details found. Please contact your admin.</div>
        ) : (
          <div className="space-y-6">
            {/* KPI STATS */}
            <div className="qiro-stagger grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <StatCard
                label="Base pay"
                value={currency(p.salary.netBaseSalary)}
                accentClass="border-l-[#18476C]"
              />
              <StatCard
                label="Monthly Sales Target"
                value={currency(p.target.targetAmount)}
                accentClass="border-l-[#2563EB]"
              />
              <StatCard
                label="Achieved Sales (Excl. GST)"
                value={currency(p.target.achievedSales)}
                delta={`${completion}%`}
                trend={completion >= 100 ? "up" : p.target.slabIncentive > 0 ? "up" : "down"}
                accentClass="border-l-[#16A34A]"
              />
              <StatCard
                label="Expected monthly pay"
                value={currency(p.totalProjectedPayout)}
                delta={
                  p.target.earnedBonus > 0
                    ? `+${currency(p.target.earnedBonus)} incentive`
                    : p.configured === false || (p.salary.netBaseSalary === 0 && p.target.targetAmount === 0)
                      ? "Not set by admin"
                      : "Base only"
                }
                trend="up"
                accentClass="border-l-[#7C3AED]"
              />
            </div>

            {/* TARGET PROGRESS CARD */}
            <Panel
              title="Sales target and incentive progress"
              description={`Progress for ${new Date().toLocaleString("en-IN", { month: "long", year: "numeric" })}`}
            >
              <div className="space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="text-2xl font-bold font-display">{completion}%</span>
                      <Chip
                        tone={isTargetAchieved ? "success" : completion >= 80 ? "warning" : "default"}
                        dot
                      >
                        {p.target.status}
                      </Chip>
                      {p.target.tier === "ACCELERATOR" && (
                        <Chip tone="success" className="font-semibold bg-emerald-500/10 text-emerald-600">
                          <Zap className="size-3 mr-1 inline" /> Extra 2.5% incentive active
                        </Chip>
                      )}
                    </div>
                    <p className="text-xs text-muted-foreground">
                      Paid invoices counted (excl. GST): {currency(p.target.achievedSales)} of {currency(p.target.targetAmount)} target
                    </p>
                  </div>

                  <div className="text-right sm:text-right">
                    <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Earned Incentive</p>
                    <p className="text-2xl font-bold font-display text-emerald-600">
                      +{currency(p.target.earnedBonus)}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {Math.max(10, Number(p.target.incentivePercent) || 10)}% incentive on sales tiers
                      {p.target.slabThreshold > 0 ? ` (₹${Number(p.target.slabThreshold).toLocaleString("en-IN")} tier)` : ""}
                    </p>
                  </div>
                </div>

                {/* VISUAL PROGRESS BAR */}
                <div className="space-y-1.5">
                  <div className="h-4 w-full overflow-hidden rounded-full bg-muted/60">
                    <div
                      className={`h-full transition-all duration-500 rounded-full ${
                        isTargetAchieved
                          ? "bg-gradient-to-r from-emerald-500 to-teal-400"
                          : completion >= 80
                          ? "bg-gradient-to-r from-amber-500 to-orange-400"
                          : "brand-surface"
                      }`}
                      style={{ width: `${Math.min(completion, 100)}%` }}
                    />
                  </div>
                  <div className="flex justify-between text-[11px] text-muted-foreground font-medium">
                    <span>₹0</span>
                    <span>50%</span>
                    <span>100% Target ({p.target.targetAmount > 0 ? `₹${(p.target.targetAmount / 1e5).toFixed(1)}L` : "Not set"})</span>
                    <span className="text-emerald-600 font-semibold">120%+ target</span>
                  </div>
                </div>

                {/* INCENTIVE DETAILS BANNER */}
                <div className="rounded-xl border border-border bg-muted/20 p-4 grid gap-3 sm:grid-cols-3">
                  <div>
                    <span className="text-xs text-muted-foreground">Incentive rate</span>
                    <p className="text-sm font-bold text-foreground mt-0.5">
                      {Math.max(10, Number(p.target.incentivePercent) || 10)}% per tier (min 10%)
                    </p>
                  </div>
                  <div>
                    <span className="text-xs text-muted-foreground">Incentive status</span>
                    <p className="text-sm font-bold text-foreground mt-0.5">
                      {p.configured === false
                        ? "Target not set by admin yet"
                        : p.target.slabIncentive > 0
                          ? `₹${Number(p.target.slabThreshold || 0).toLocaleString("en-IN")}+ tier unlocked`
                          : "Reach ₹1,00,000 paid sales (excl. GST) to qualify"}
                    </p>
                  </div>
                  <div>
                    <span className="text-xs text-muted-foreground">Incentive earned</span>
                    <p className="text-sm font-bold text-emerald-600 mt-0.5">
                      {currency(p.target.earnedBonus)}
                    </p>
                  </div>
                </div>
              </div>
            </Panel>

            {/* BREAKDOWN PANEL */}
            {(() => {
              const tierRate = Math.max(10, Number(p.target.incentivePercent) || 10);
              const tiers = [
                { label: "Tier 1", range: "₹1,00,000 – ₹1,99,000", threshold: 100000 },
                { label: "Tier 2", range: "₹2,00,000 – ₹2,99,000", threshold: 200000 },
                { label: "Tier 3", range: "₹3,00,000 – ₹3,99,000", threshold: 300000 },
                { label: "Tier 4", range: "₹4,00,000 – ₹4,99,000", threshold: 400000 }
              ];
              return (
                <div className="grid gap-6 lg:grid-cols-2 items-stretch">
                  <Panel
                    title="Monthly pay breakdown"
                    className="h-full"
                    bodyClassName="flex flex-col justify-between gap-4"
                  >
                    <dl className="divide-y divide-border/80 text-sm">
                      <div className="flex items-center justify-between gap-4 py-3 first:pt-0">
                        <dt className="text-muted-foreground">Base salary</dt>
                        <dd className="font-semibold tabular-nums text-foreground">{currency(p.salary.basicSalary)}</dd>
                      </div>
                      <div className="flex items-center justify-between gap-4 py-3">
                        <dt className="text-muted-foreground">Allowances (HRA, Travel, Special)</dt>
                        <dd className="font-semibold tabular-nums text-emerald-600">+{currency(p.salary.allowances)}</dd>
                      </div>
                      <div className="flex items-center justify-between gap-4 py-3">
                        <dt className="text-muted-foreground">Deductions (PF, Tax, Professional)</dt>
                        <dd className="font-semibold tabular-nums text-rose-500">-{currency(p.salary.deductions)}</dd>
                      </div>
                      <div className="flex items-center justify-between gap-4 py-3">
                        <dt className="font-semibold text-foreground">Base pay after deductions</dt>
                        <dd className="font-semibold tabular-nums text-foreground">{currency(p.salary.netBaseSalary)}</dd>
                      </div>
                      <div className="flex items-center justify-between gap-4 py-3 last:pb-0">
                        <dt className="text-muted-foreground">
                          Incentive earned
                          {p.target.slabThreshold > 0 && (
                            <span className="ml-1.5 text-xs text-emerald-700 font-medium">
                              ({tierRate}% on ₹{Number(p.target.slabThreshold).toLocaleString("en-IN")} tier)
                            </span>
                          )}
                        </dt>
                        <dd className="font-semibold tabular-nums text-emerald-600">+{currency(p.target.earnedBonus)}</dd>
                      </div>
                    </dl>

                    <div className="rounded-xl border border-border bg-muted/20 px-4 py-3.5 flex items-center justify-between gap-4">
                      <div>
                        <p className="text-sm font-bold text-foreground">Expected monthly pay</p>
                        <p className="text-xs text-muted-foreground">Base pay after deductions + earned incentive</p>
                      </div>
                      <p className="text-xl font-bold font-display tabular-nums text-[#18476C]">
                        {currency(p.totalProjectedPayout)}
                      </p>
                    </div>
                  </Panel>

                  <Panel
                    title="Incentive rules"
                    className="h-full"
                    bodyClassName="flex flex-col justify-between gap-4"
                  >
                    <div className="space-y-3 text-xs text-muted-foreground">
                      <p className="text-sm text-foreground">
                        Flat <strong>{tierRate}% incentive</strong> (minimum 10%) is awarded on the starting threshold of each sales tier:
                      </p>

                      <div className="space-y-2">
                        {tiers.map((tier) => {
                          const payout = Math.round((tier.threshold * tierRate) / 100);
                          const isUnlocked = Number(p.target.achievedSales || 0) >= tier.threshold;
                          return (
                            <div
                              key={tier.label}
                              className={`flex items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 ${
                                isUnlocked
                                  ? "border-emerald-200 bg-emerald-50/60"
                                  : "border-border bg-muted/20"
                              }`}
                            >
                              <div className="flex items-center gap-2.5 min-w-0">
                                <span
                                  className={`inline-flex shrink-0 items-center rounded-md px-2 py-0.5 text-[11px] font-bold ${
                                    isUnlocked
                                      ? "bg-emerald-600 text-white"
                                      : "bg-[#18476C]/10 text-[#18476C]"
                                  }`}
                                >
                                  {tier.label} · {tierRate}%
                                </span>
                                <span className="font-medium text-foreground truncate">{tier.range}</span>
                              </div>
                              <span className="shrink-0 font-bold text-sm tabular-nums text-emerald-700">
                                {currency(payout)}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    <div className="space-y-2 border-t border-border pt-3 text-xs text-muted-foreground">
                      <p className="flex items-start gap-2">
                        <CheckCircle2 className="size-4 shrink-0 text-emerald-600 mt-0.5" />
                        <span>
                          <strong className="text-foreground">Higher tiers:</strong> Every next ₹1,00,000 tier earns {tierRate}% on that tier&apos;s threshold (e.g. ₹5,00,000 tier → {currency(Math.round((500000 * tierRate) / 100))}).
                        </span>
                      </p>
                      <p className="flex items-start gap-2">
                        <AlertCircle className="size-4 shrink-0 text-muted-foreground mt-0.5" />
                        <span>
                          <strong className="text-foreground">Paid invoices only (excl. GST):</strong> Below ₹1,00,000 paid sales (excl. GST), tier incentive is ₹0. Your admin manages salary and target settings.
                        </span>
                      </p>
                    </div>
                  </Panel>
                </div>
              );
            })()}
          </div>
        )}
      </AppShell>
    );
  }

  // ADMIN VIEW: Comprehensive management table & modify controls
  return (
    <AppShell
      title="Pay and sales targets"
      subtitle={`${filteredProfiles.length} salespeople \u00b7 Set pay, monthly targets, and incentive rates.`}
      actions={
        <>{staff.control}
        <GhostButton onClick={() => { setQuery(""); staff.reset(); }}>Clear filter</GhostButton>
        </>
      }
    >
      {/* STAT CARDS */}
      <div className="qiro-stagger grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Total monthly pay"
          value={currency(stats.totalPayroll)}
          accentClass="border-l-[#18476C]"
        />
        <StatCard
          label="Total team sales target"
          value={currency(stats.totalTarget)}
          accentClass="border-l-[#2563EB]"
        />
        <StatCard
          label="Sales counted toward targets"
          value={currency(stats.totalAchieved)}
          delta={`${stats.avgCompletion}% avg`}
          trend={stats.avgCompletion >= 100 ? "up" : "down"}
          accentClass="border-l-[#16A34A]"
        />
        <StatCard
          label="Total incentives earned"
          value={currency(stats.totalIncentive)}
          trend="up"
          accentClass="border-l-[#7C3AED]"
        />
      </div>

      <SearchField
        value={query}
        onChange={setQuery}
        placeholder="Search salesperson by name or email\u2026"
        className="max-w-sm"
      />

      {/* ADMIN SALESPERSON TABLE */}
      <TableShell>
        <thead>
          <tr>
            <Th>Salesperson</Th>
            <Th>Base pay (₹)</Th>
            <Th>Monthly Target</Th>
            <Th>Sales paid (Excl. GST)</Th>
            <Th>Progress</Th>
            <Th>Incentive rate & earned</Th>
            <Th>Expected monthly pay</Th>
            <Th>Action</Th>
          </tr>
        </thead>
        <tbody>
          {adminLoading ? (
            <tr>
              <td colSpan={8} className="py-8 text-center text-sm text-muted-foreground">
                <LoadingDots label="Loading pay and target details" className="justify-center" />
              </td>
            </tr>
          ) : filteredProfiles.length === 0 ? (
            <tr>
              <td colSpan={8} className="py-8 text-center text-sm text-muted-foreground">
                No sales persons found
              </td>
            </tr>
          ) : (
            filteredProfiles.map((p) => {
              const comp = p.target.completionRate || 0;
              const isDone = comp >= 100;
              return (
                <tr key={p.user.id} className="hover:bg-muted/40 transition-colors">
                  <Td>
                    <div className="flex items-center gap-3">
                      <Avatar initials={initialsOf(p.user.name)} className="size-9 font-semibold text-xs" />
                      <div>
                        <p className="font-semibold text-foreground">{p.user.name}</p>
                        <p className="text-xs text-muted-foreground">{p.user.email}</p>
                      </div>
                    </div>
                  </Td>

                  <Td>
                    <div>
                      <p className="font-semibold text-foreground">{currency(p.salary.netBaseSalary)}</p>
                      <p className="text-[11px] text-muted-foreground">
                        Basic: {currency(p.salary.basicSalary)} +{currency(p.salary.allowances)}
                      </p>
                    </div>
                  </Td>

                  <Td>
                    <p className="font-semibold text-foreground">{currency(p.target.targetAmount)}</p>
                    <p className="text-[11px] text-muted-foreground">
                      {p.target.targetStartDate && p.target.targetEndDate
                        ? `${String(p.target.targetStartDate).slice(0, 10)} → ${String(p.target.targetEndDate).slice(0, 10)}`
                        : `Month ${p.target.month}/${p.target.year}`}
                    </p>
                  </Td>

                  <Td>
                    <p className="font-semibold text-emerald-600">{currency(p.target.achievedSales)}</p>
                    <p className="text-[11px] text-muted-foreground">Paid invoices (excl. GST)</p>
                  </Td>

                  <Td>
                    <div className="w-36 space-y-1">
                      <div className="flex justify-between items-center text-xs">
                        <span className="font-bold">{comp}%</span>
                        <span className="text-[10px] text-muted-foreground">{p.target.status}</span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-muted/60">
                        <div
                          className={`h-full rounded-full transition-all duration-300 ${
                            isDone ? "bg-emerald-500" : comp >= 80 ? "bg-amber-500" : "bg-primary"
                          }`}
                          style={{ width: `${Math.min(comp, 100)}%` }}
                        />
                      </div>
                    </div>
                  </Td>

                  <Td>
                    <div>
                      <p className="font-semibold text-emerald-600">
                        +{currency(p.target.earnedBonus)}
                      </p>
                      <p className="text-[11px] text-muted-foreground">
                        Rate: {Math.max(10, Number(p.target.incentivePercent) || 10)}% per tier
                      </p>
                    </div>
                  </Td>

                  <Td>
                    <p className="font-bold text-foreground text-sm">
                      {currency(p.totalProjectedPayout)}
                    </p>
                  </Td>

                  <Td>
                    <button
                      onClick={() => setEditProfile(p)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-card px-2.5 py-1 text-xs font-semibold text-foreground hover:bg-muted transition-colors shadow-sm"
                    >
                      <Edit className="size-3.5" /> Edit
                    </button>
                  </Td>
                </tr>
              );
            })
          )}
        </tbody>
      </TableShell>

      {/* EDIT SALARY & TARGET MODAL */}
      <SalaryModal
        open={Boolean(editProfile)}
        profile={editProfile}
        onClose={() => setEditProfile(null)}
      />
    </AppShell>
  );
}
