import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import {
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  Lock,
  Mail
} from "lucide-react";
import { useAuth } from "../lib/auth";
import { enableLeadLocationAtLogin } from "../lib/leadLocationConsent";

function BrandMark({ className = "" }) {
  return (
    <svg
      aria-hidden="true"
      className={className}
      viewBox="0 0 120 120"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
    >
      <path
        d="M75 12c-4 18-21 25-32 38-11 12-15 25-11 39 5 17 20 26 38 25 21-1 36-17 36-38 0-13-6-24-17-31 1 11-2 18-8 22 2-18-1-38-6-55Z"
        fill="currentColor"
      />
      <path
        d="M63 37c-2 13-15 21-19 34-4 13 3 26 16 28 12 2 22-6 22-18 0-9-5-15-13-19 2 12-2 17-8 18 2-15 2-29 2-43Z"
        fill="currentColor"
        opacity=".72"
      />
    </svg>
  );
}

export default function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [rememberMe, setRememberMe] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const onSubmit = async (event) => {
    event.preventDefault();
    setError("");
    setBusy(true);
    try {
      const user = await login(username.trim(), password, rememberMe);
      await enableLeadLocationAtLogin(user, true);
      navigate(location.state?.from ?? "/", { replace: true });
    } catch (err) {
      setError(err.message || "Unable to sign in");
    } finally {
      setBusy(false);
    }
  };

  const hasUsername = username.trim().length > 0;

  return (
    <main className="relative min-h-screen flex items-center justify-center overflow-hidden bg-gradient-to-br from-[#18476C] via-[#18476C] to-[#006A61] text-[#0F172A] antialiased">
      {/* Subtle Geometric Sales Grid Backdrop */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-10"
        style={{
          backgroundImage: "radial-gradient(circle at 1px 1px, #FFFFFF 1px, transparent 0)",
          backgroundSize: "28px 28px"
        }}
      />
      <BrandMark className="pointer-events-none absolute -bottom-28 -left-24 size-96 text-[#E7EEF4] opacity-10 -rotate-12" />

      {/* Centered Two-Column Content */}
      <div className="relative z-10 w-full max-w-5xl mx-auto px-6 py-12 grid grid-cols-1 lg:grid-cols-2 items-stretch justify-items-center gap-10 lg:gap-12">
        {/* Left Brand & Title (same sizes as before, aligned upward to the card's top height) */}
        <section className="w-full max-w-md flex flex-col items-center justify-start text-center lg:items-start lg:text-left gap-6 text-white">
          <div className="inline-flex items-center justify-center rounded-xl bg-white px-6 py-3.5 shadow-lg">
            <img
              src="/qiro_full_logo.png"
              alt="Qiro Tech Innovation Pvt. Ltd."
              className="h-14 sm:h-16 w-auto object-contain"
            />
          </div>

          <div className="flex flex-col gap-3">
            <h1 className="font-display text-[32px] leading-[38px] sm:text-[42px] sm:leading-[48px] font-extrabold tracking-[-0.02em] text-white">
              Sales Management
            </h1>
            <p className="text-base sm:text-lg leading-relaxed font-medium text-[#E7EEF4] text-pretty">
              Qiro CRM — Enterprise Customer Relationship &amp; Revenue Intelligence Platform
            </p>
          </div>
        </section>

        {/* Right Floating Sign-In Card */}
        <section className="w-full max-w-md rounded-[20px] bg-[#F8FAFC] p-6 sm:p-7 shadow-2xl border border-white flex flex-col gap-4">
          {/* Card Top Brand Pill */}
          <div className="mx-auto inline-flex items-center justify-center rounded-xl bg-white px-6 py-3.5 border border-[#CBD5E1] shadow-sm">
            <img src="/qiro_full_logo.png" alt="Qiro CRM" className="h-14 sm:h-16 w-auto object-contain" />
          </div>

          <header>
            <h2 className="font-display text-[24px] leading-[30px] font-bold tracking-[-0.015em] text-[#0F172A]">
              Sign In
            </h2>
          </header>

          <form className="flex flex-col gap-4" onSubmit={onSubmit}>
            {/* Work Email or Username Field */}
            <label htmlFor="username" className="flex flex-col gap-1">
              <span className="text-xs leading-4 font-semibold tracking-[0.02em] text-[#0F172A]">
                Work Email or Username
              </span>
              <div className="relative flex items-center">
                <Mail
                  className="pointer-events-none absolute left-3 size-[18px] text-[#475569]"
                  aria-hidden="true"
                />
                <input
                  id="username"
                  type="text"
                  value={username}
                  onChange={(event) => setUsername(event.target.value)}
                  required
                  autoComplete="username"
                  placeholder="you@qiro.in or username"
                  className="h-11 w-full rounded-[12px] border border-[#CBD5E1] bg-white pl-10 pr-10 text-sm font-medium text-[#0F172A] placeholder:text-[#475569] focus:border-[#18476C] focus:outline-none focus:ring-2 focus:ring-[#18476C]/20"
                />
                {hasUsername ? (
                  <CheckCircle2
                    className="pointer-events-none absolute right-3 size-[18px] text-[#166534]"
                    aria-hidden="true"
                  />
                ) : null}
              </div>
            </label>

            {/* Password Field */}
            <label htmlFor="password" className="flex flex-col gap-1">
              <span className="text-xs leading-4 font-semibold tracking-[0.02em] text-[#0F172A]">
                Password
              </span>
              <div className="relative flex items-center">
                <Lock
                  className="pointer-events-none absolute left-3 size-[18px] text-[#475569]"
                  aria-hidden="true"
                />
                <input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  required
                  autoComplete="current-password"
                  placeholder="Enter your password"
                  className="h-11 w-full rounded-[12px] border border-[#CBD5E1] bg-white pl-10 pr-11 text-sm font-medium text-[#0F172A] placeholder:text-[#475569] focus:border-[#18476C] focus:outline-none focus:ring-2 focus:ring-[#18476C]/20"
                />
                <button
                  type="button"
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  aria-pressed={showPassword}
                  onClick={() => setShowPassword((value) => !value)}
                  className="absolute right-2 inline-flex size-8 items-center justify-center rounded-[6px] text-[#475569] hover:bg-[#F1F5F9]"
                >
                  {showPassword ? (
                    <EyeOff className="size-[18px]" aria-hidden="true" />
                  ) : (
                    <Eye className="size-[18px]" aria-hidden="true" />
                  )}
                </button>
              </div>
            </label>

            <div className="flex items-center justify-between gap-2">
              <label className="flex items-center gap-2 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(event) => setRememberMe(event.target.checked)}
                  className="size-4 rounded-[6px] border border-[#CBD5E1] accent-[#18476C] focus:ring-[#18476C]"
                />
                <span className="text-sm font-medium text-[#475569]">Remember me</span>
              </label>
              <Link to="/staff-signup" className="text-xs font-semibold text-[#18476C] hover:underline">
                Request staff access
              </Link>
            </div>

            {error ? (
              <p
                role="alert"
                className="rounded-[10px] border border-[#BA1A1A]/25 bg-[#FFDAD6]/60 px-3 py-2 text-xs font-semibold text-[#93000A]"
              >
                {error}
              </p>
            ) : null}

            <button
              type="submit"
              disabled={busy}
              className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-[12px] bg-[#18476C] px-4 text-sm font-bold text-white transition-colors duration-150 hover:bg-[#18476C]/90 disabled:cursor-not-allowed disabled:opacity-65 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#18476C] focus-visible:ring-offset-2"
            >
              <span>{busy ? "Signing in..." : "Sign In"}</span>
              <ArrowRight className="size-4" aria-hidden="true" />
            </button>
          </form>
        </section>
      </div>
    </main>
  );
}
