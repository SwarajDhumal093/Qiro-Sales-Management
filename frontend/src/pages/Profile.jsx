import { Mail, Phone, MapPin, LogOut, Award } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import { AppShell, GhostButton } from "../components/crm/AppShell";
import { Avatar, Chip, LoadingDots, Panel, StatCard } from "../components/crm/ui-bits";
import { currency } from "../lib/crm-data";
import { useAuth } from "../lib/auth";
import { titleCase, useMySalary } from "../lib/crm-store";
import { AccountDetails, buildFields, ProfileIdentity } from "../components/crm/AdminProfile";
function CompensationSnapshot() {
  const { data: p, loading } = useMySalary();
  if (loading) return <div className="grid gap-4 sm:grid-cols-3"><StatCard label="Compensation" value={<LoadingDots label="" size="sm" />} /></div>;
  if (!p) return (
    <div className="grid gap-4 sm:grid-cols-3">
      <StatCard label="Base pay" value="—" hint="Not set yet" />
      <StatCard label="Target" value="—" />
      <StatCard label="Incentive" value="—" />
    </div>
  );
  const comp = p.target?.completionRate || 0;
  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard label="Base pay" value={currency(p.salary?.netBaseSalary || 0)} hint="Base salary + allowances − deductions" />
        <StatCard
          label="Sales target progress"
          value={`${comp}%`}
          delta={currency(p.target?.achievedSales || 0)}
          trend={comp >= 100 ? "up" : "down"}
          hint={`of ${currency(p.target?.targetAmount || 0)} target`}
        />
        <StatCard
          label="Expected monthly pay"
          value={currency(p.totalProjectedPayout || 0)}
          delta={p.target?.earnedBonus > 0 ? `+${currency(p.target.earnedBonus)} incentive` : "Base only"}
          trend="up"
        />
      </div>
      <Link
        to="/compensation"
        className="inline-flex items-center gap-2 text-xs font-semibold text-primary hover:underline"
      >
        <Award className="size-3.5" /> View pay and sales target details →
      </Link>
    </div>
  );
}
export default function Profile() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const name = user?.name ?? "—";
  const roleLabel = titleCase(user?.role) || "—";
  const initials = name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0])
    .join("")
    .toUpperCase();

  const fields = buildFields(user, roleLabel);

  const signOut = async () => {
    await logout();
    navigate("/login", { replace: true });
  };

  if (String(user?.role).toUpperCase() === "ADMIN") {
    return <AppShell title="My profile">
      <div className="grid items-start gap-6 xl:grid-cols-[minmax(18rem,1fr)_1.4fr]">
        <section className="panel overflow-hidden"><ProfileIdentity user={user} />
          <div className="p-5"><AccountDetails fields={fields} /></div>
        </section>
        <CompensationSnapshot />
      </div>
    </AppShell>;
  }
  return <AppShell
    title="My profile"
    subtitle="Your details, targets and preferences"
    actions={<>
          {String(user?.role ?? "").toUpperCase() === "SALES_PERSON" ? <Link to="/calendar?request=1"><GhostButton>Leave requests</GhostButton></Link> : null}
          <GhostButton onClick={signOut}>
            <LogOut className="size-4" /> Sign out
          </GhostButton>
        </>}
  >
      <div className="grid gap-6 xl:grid-cols-[1fr_1.4fr]">
        <Panel>
          <div className="flex flex-col items-center text-center">
            <Avatar initials={initials || "?"} className="size-20 font-display text-2xl" />
            <p className="mt-4 font-display text-xl font-extrabold">{name}</p>
            <p className="text-sm text-muted-foreground">{roleLabel}</p>
            <Chip tone="success" dot className="mt-3">
              Active
            </Chip>
            <div className="mt-6 w-full space-y-2.5 border-t border-border pt-5 text-left text-sm text-muted-foreground">
              <p className="flex items-center gap-2">
                <Mail className="size-3.5" /> {user?.email ?? "—"}
              </p>
              <p className="numeric flex items-center gap-2">
                <Phone className="size-3.5" /> {user?.phone ?? "—"}
              </p>
              <p className="flex items-center gap-2">
                <MapPin className="size-3.5" /> Maharashtra
              </p>
            </div>
          </div>
        </Panel>

        <div className="space-y-6">
          <CompensationSnapshot />

          <Panel title="Account details" description="Managed by your administrator">
            <dl className="grid gap-x-8 gap-y-4 sm:grid-cols-2">
              {fields.map((f) => <div key={f.label}>
                  <dt className="text-xs font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                    {f.label}
                  </dt>
                  <dd className="mt-1 text-sm font-semibold">{f.value}</dd>
                </div>)}
            </dl>
          </Panel>

        </div>
      </div>
    </AppShell>;
}
