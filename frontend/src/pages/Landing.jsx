import { ArrowRight, BarChart3, CheckCircle2, UsersRound } from "lucide-react";
import { Link } from "react-router-dom";

const highlights = [
  { icon: UsersRound, title: "Keep every relationship in view", detail: "Leads, follow-ups, and ownership in one workspace." },
  { icon: BarChart3, title: "Understand your sales", detail: "Track your pipeline and team results clearly." },
  { icon: CheckCircle2, title: "Help your team stay on track", detail: "A shared place for schedules, quotations, and sales targets." }
];

export default function Landing() {
  return (
    <main className="min-h-screen bg-background text-foreground">
      <header className="border-b border-border bg-card/90">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-5 py-4 sm:px-8">
          <Link to="/" aria-label="Qiro CRM home" className="inline-flex items-center">
            <img src="/qiro_tech_logo.png" alt="QIRO TECH Innovation Pvt. Ltd." className="h-10 w-auto object-contain" />
          </Link>
          <nav className="flex items-center gap-2 sm:gap-3" aria-label="Staff access">
            <Link
              to="/login"
              className="inline-flex h-10 items-center rounded-xl px-3 text-sm font-semibold text-foreground transition-colors hover:bg-muted sm:px-4"
            >
              Staff Login
            </Link>
            <Link
              to="/staff-signup"
              className="brand-surface inline-flex h-10 items-center gap-2 rounded-xl px-3 text-sm font-semibold text-primary-foreground sm:px-4"
            >
              Staff Sign Up <ArrowRight className="size-4" />
            </Link>
          </nav>
        </div>
      </header>

      <section className="relative isolate overflow-hidden">
        <div className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(ellipse_at_80%_12%,color-mix(in_oklab,var(--primary)_12%,transparent),transparent_42%)]" />
        <div className="mx-auto grid max-w-7xl items-center gap-12 px-5 py-16 sm:px-8 sm:py-24 lg:grid-cols-[1.05fr_0.95fr] lg:py-28">
          <div>
            <span className="inline-flex items-center gap-2 rounded-full border border-primary/20 bg-primary-soft px-3 py-1.5 text-xs font-bold uppercase tracking-[0.14em] text-primary">
              Qiro CRM · Sales workspace
            </span>
            <h1 className="mt-6 max-w-3xl font-display text-4xl font-extrabold leading-tight tracking-tight text-foreground sm:text-5xl lg:text-6xl">
              Build stronger relationships.{" "}
              <span className="text-primary">Move every opportunity forward.</span>
            </h1>
            <p className="mt-6 max-w-2xl text-base leading-7 text-muted-foreground sm:text-lg">
              Bring your leads, sales conversations, quotations, and team activity together in one clear,
              easy-to-use workspace.
            </p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <Link
                to="/login"
                className="brand-surface inline-flex h-12 items-center justify-center gap-2 rounded-xl px-6 text-sm font-bold text-primary-foreground"
              >
                Staff Login <ArrowRight className="size-4" />
              </Link>
              <Link
                to="/staff-signup"
                className="inline-flex h-12 items-center justify-center rounded-xl border border-border bg-card px-6 text-sm font-bold text-foreground transition-colors hover:bg-muted"
              >
                Request Staff Access
              </Link>
            </div>
            <p className="mt-4 text-xs text-muted-foreground">
              New salesperson accounts are activated after administrator approval.
            </p>
          </div>

          <div className="panel relative p-5 sm:p-7">
            <div className="absolute -right-3 -top-3 size-20 rounded-full bg-primary/10 blur-xl" />
            <div className="relative">
              <div className="flex items-center justify-between border-b border-border pb-4">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-[0.12em] text-muted-foreground">Sales overview</p>
                  <h2 className="mt-1 font-display text-xl font-extrabold">Everything in one view</h2>
                </div>
                <span className="rounded-full bg-primary-soft px-3 py-1 text-xs font-bold text-primary">Live workspace</span>
              </div>
              <div className="mt-5 grid grid-cols-2 gap-3">
                {[
                  ["Lead progress", "Organized"],
                  ["Team follow-ups", "On schedule"],
                  ["Quotations", "Connected"],
                  ["Sales reports", "Actionable"]
                ].map(([label, value]) => (
                  <div key={label} className="rounded-xl border border-border bg-muted/40 p-4">
                    <p className="text-xs font-semibold text-muted-foreground">{label}</p>
                    <p className="mt-2 font-display text-base font-extrabold text-primary">{value}</p>
                  </div>
                ))}
              </div>
              <div className="mt-4 rounded-xl bg-primary p-5 text-primary-foreground">
                <p className="text-xs font-semibold uppercase tracking-[0.12em] text-primary-foreground/75">A simpler way to sell</p>
                <p className="mt-2 font-display text-lg font-bold">Clear next steps for every lead and every teammate.</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="border-t border-border bg-card/70">
        <div className="mx-auto grid max-w-7xl gap-4 px-5 py-12 sm:px-8 md:grid-cols-3">
          {highlights.map(({ icon: Icon, title, detail }) => (
            <article key={title} className="rounded-2xl border border-border bg-card p-5">
              <span className="grid size-10 place-items-center rounded-xl bg-primary-soft text-primary">
                <Icon className="size-5" />
              </span>
              <h2 className="mt-4 font-display text-base font-extrabold">{title}</h2>
              <p className="mt-2 text-sm leading-6 text-muted-foreground">{detail}</p>
            </article>
          ))}
        </div>
      </section>

      <footer className="border-t border-border px-5 py-6 text-center text-xs text-muted-foreground">
        Qiro CRM · Customer relationships, made simple.
      </footer>
    </main>
  );
}
