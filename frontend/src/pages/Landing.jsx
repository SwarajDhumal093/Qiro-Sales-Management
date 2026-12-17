import { ArrowRight, BarChart3, CheckCircle2, UsersRound } from "lucide-react";
import { Link } from "react-router-dom";



export default function Landing() {
  return (
    <main className="min-h-screen bg-background text-foreground">
      <header className="border-b border-border bg-card/90">
        <div className="mx-auto flex h-20 sm:h-[86px] max-w-7xl items-center justify-between gap-4 px-5 sm:px-8">
          <Link to="/" aria-label="Qiro CRM home" className="inline-flex items-center bg-transparent">
            <img
              src="/qiro_tech_logo.png"
              alt="QIRO TECH Innovation Pvt. Ltd."
              className="h-14 sm:h-20 w-auto object-contain bg-transparent mix-blend-multiply scale-125 origin-left"
            />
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
        <div className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(ellipse_at_75%_15%,color-mix(in_oklab,var(--primary)_12%,transparent),transparent_48%)]" />
        {/* Animated "Q" Background Watermark */}
        <img
          src="/qiro_logo.png"
          alt=""
          aria-hidden="true"
          className="qiro-bg-float pointer-events-none select-none absolute -right-10 -bottom-10 sm:right-6 sm:top-8 -z-10 w-[300px] sm:w-[420px] lg:w-[480px] object-contain opacity-[0.07]"
        />

        <div className="mx-auto max-w-4xl px-5 py-20 sm:px-8 sm:py-28 lg:py-32 text-center flex flex-col items-center">
          <span className="inline-flex items-center gap-2 rounded-full border border-primary/20 bg-primary-soft px-3.5 py-1.5 text-xs font-bold uppercase tracking-[0.14em] text-primary">
            Qiro CRM · Sales workspace
          </span>
          <h1 className="mt-6 max-w-3xl font-display text-4xl font-extrabold leading-tight tracking-tight text-foreground sm:text-5xl lg:text-6xl">
            Build stronger relationships.{" "}
            <span className="text-primary">Move every opportunity forward.</span>
          </h1>
          <div className="mt-9 flex flex-col gap-3 sm:flex-row">
            <Link
              to="/login"
              className="brand-surface inline-flex h-12 items-center justify-center gap-2 rounded-xl px-7 text-sm font-bold text-primary-foreground shadow-md"
            >
              Staff Login <ArrowRight className="size-4" />
            </Link>
            <Link
              to="/staff-signup"
              className="inline-flex h-12 items-center justify-center rounded-xl border border-border bg-card px-7 text-sm font-bold text-foreground transition-colors hover:bg-muted"
            >
              Request Staff Access
            </Link>
          </div>

        </div>
      </section>



      <footer className="border-t border-border px-5 py-6 text-center text-xs text-muted-foreground">
        Qiro CRM · Customer relationships, made simple.
      </footer>
    </main>
  );
}
