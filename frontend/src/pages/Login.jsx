import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import {
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  Lock,
  User
} from "lucide-react";
import { useAuth } from "../lib/auth";
import { enableLeadLocationAtLogin } from "../lib/leadLocationConsent";
import { QiroWhiteBrand } from "../components/crm/ui-bits";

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
    <main className="relative min-h-screen flex items-center justify-center overflow-hidden bg-gradient-to-br from-[#0E2E4A] via-[#18476C] to-[#005E56] p-4 sm:p-8 text-[#0F172A] antialiased">
      {/* Subtle Atmospheric Backdrop Texture */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-15"
        style={{
          backgroundImage: "radial-gradient(circle at 1px 1px, #FFFFFF 1px, transparent 0)",
          backgroundSize: "28px 28px"
        }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-40 -left-32 size-[460px] rounded-full bg-[#00A396]/25 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-44 -right-32 size-[460px] rounded-full bg-[#38BDF8]/20 blur-3xl"
      />

      {/* Unified Split Login Card with Vertical Flowing S-Wave Divider */}
      <section className="relative z-10 w-full max-w-[1000px] rounded-[24px] bg-white shadow-[0_32px_80px_-16px_rgba(6,24,44,0.58)] border border-white/15 overflow-hidden grid grid-cols-1 lg:grid-cols-12 lg:min-h-[600px]">
        {/* Left Brand Panel (Qiro Navy-Teal Gradient + Translucent Depth + Vertical Wave Edge) */}
        <div className="relative lg:col-span-6 bg-gradient-to-br from-[#18476C] via-[#124565] to-[#006A61] text-white px-8 pt-10 pb-20 lg:py-12 lg:pl-10 lg:pr-28 flex flex-col justify-center overflow-hidden">
          {/* Subtle Architectural Grid & Watermark inside Left Panel */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 opacity-[0.08]"
            style={{
              backgroundImage: "linear-gradient(135deg, rgba(255,255,255,0.22) 1px, transparent 1px), linear-gradient(45deg, rgba(255,255,255,0.12) 1px, transparent 1px)",
              backgroundSize: "36px 36px"
            }}
          />
          <BrandMark className="pointer-events-none absolute -bottom-24 -left-16 size-80 text-white opacity-[0.09] -rotate-12" />

          <div className="relative z-10 flex flex-col items-center text-center lg:items-start lg:text-left gap-6 max-w-md mx-auto lg:mx-0">
            <QiroWhiteBrand size="lg" />

            <div className="flex flex-col gap-3">
              <h1 className="font-display text-[30px] leading-[36px] sm:text-[38px] sm:leading-[44px] font-extrabold tracking-[-0.02em] text-white">
                Sales Management
              </h1>
              <p className="text-sm sm:text-base leading-relaxed font-medium text-[#E7EEF4]/95 text-pretty">
                Qiro CRM — Enterprise Customer Relationship &amp; Revenue Intelligence Platform
              </p>
            </div>
          </div>

          {/* Desktop Vertical Flowing S-Wave Divider */}
          <svg
            aria-hidden="true"
            viewBox="0 0 160 600"
            preserveAspectRatio="none"
            className="pointer-events-none hidden lg:block absolute top-0 -right-px h-full w-36 xl:w-40"
          >
            <path
              d="M84,0 C47,55 10,105 10,165 C10,255 124,315 124,415 C124,495 84,555 54,600 L160,600 L160,0 Z"
              fill="rgba(15, 23, 42, 0.14)"
            />
            <path
              d="M92,0 C55,55 18,105 18,165 C18,255 132,315 132,415 C132,495 92,555 62,600 L160,600 L160,0 Z"
              fill="#FFFFFF"
            />
          </svg>

          {/* Mobile Horizontal Wave Divider */}
          <svg
            aria-hidden="true"
            viewBox="0 0 400 72"
            preserveAspectRatio="none"
            className="pointer-events-none lg:hidden absolute inset-x-0 -bottom-px h-14 w-full"
          >
            <path
              d="M0,18 C65,58 135,58 205,24 C275,-10 340,12 400,44 L400,72 L0,72 Z"
              fill="#FFFFFF"
            />
          </svg>
        </div>

        {/* Right Clean White Login Panel */}
        <div className="lg:col-span-6 bg-white flex flex-col items-center justify-center px-7 pt-4 pb-10 sm:px-10 lg:py-12 lg:pl-4 lg:pr-12">
          <div className="w-full max-w-[330px] flex flex-col gap-6">
            <div className="text-center space-y-1.5">
              <h2 className="font-display text-[30px] leading-tight font-bold tracking-[-0.02em] text-[#18476C]">
                Welcome
              </h2>
              <p className="text-sm font-medium text-[#64748B]">
                Log in to your account to continue
              </p>
            </div>

            <form className="flex flex-col gap-4" onSubmit={onSubmit}>
              {/* Pill Username / Work Email Input */}
              <label htmlFor="username" className="block">
                <span className="sr-only">Work Email or Username</span>
                <div className="relative flex items-center h-11 rounded-full border border-[#CBD5E1] bg-[#F8FAFC]/70 px-4 transition-all focus-within:border-[#18476C] focus-within:bg-white focus-within:ring-2 focus-within:ring-[#18476C]/15">
                  <User
                    className="pointer-events-none size-4 shrink-0 text-[#64748B]"
                    aria-hidden="true"
                  />
                  <input
                    id="username"
                    type="text"
                    value={username}
                    onChange={(event) => setUsername(event.target.value)}
                    required
                    autoComplete="username"
                    placeholder="Work Email or Username"
                    className="h-full w-full bg-transparent pl-3 pr-7 text-sm font-medium text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none"
                  />
                  {hasUsername ? (
                    <CheckCircle2
                      className="pointer-events-none absolute right-3.5 size-4 text-[#166534]"
                      aria-hidden="true"
                    />
                  ) : null}
                </div>
              </label>

              {/* Pill Password Input */}
              <label htmlFor="password" className="block">
                <span className="sr-only">Password</span>
                <div className="relative flex items-center h-11 rounded-full border border-[#CBD5E1] bg-[#F8FAFC]/70 px-4 transition-all focus-within:border-[#18476C] focus-within:bg-white focus-within:ring-2 focus-within:ring-[#18476C]/15">
                  <Lock
                    className="pointer-events-none size-4 shrink-0 text-[#64748B]"
                    aria-hidden="true"
                  />
                  <input
                    id="password"
                    type={showPassword ? "text" : "password"}
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    required
                    autoComplete="current-password"
                    placeholder="Password"
                    className="h-full w-full bg-transparent pl-3 pr-8 text-sm font-medium text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none"
                  />
                  <button
                    type="button"
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    aria-pressed={showPassword}
                    onClick={() => setShowPassword((value) => !value)}
                    className="absolute right-3 inline-flex size-7 items-center justify-center rounded-full text-[#64748B] hover:text-[#18476C]"
                  >
                    {showPassword ? (
                      <EyeOff className="size-4" aria-hidden="true" />
                    ) : (
                      <Eye className="size-4" aria-hidden="true" />
                    )}
                  </button>
                </div>
              </label>

              <div className="flex items-center justify-between gap-2 px-1">
                <label className="flex items-center gap-2 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={rememberMe}
                    onChange={(event) => setRememberMe(event.target.checked)}
                    className="size-4 rounded-[4px] border border-[#CBD5E1] accent-[#18476C] focus:ring-[#18476C]"
                  />
                  <span className="text-xs font-medium text-[#64748B]">Remember me</span>
                </label>
                <span className="text-xs italic text-[#94A3B8]">Qiro CRM Access</span>
              </div>

              {error ? (
                <p
                  role="alert"
                  className="rounded-2xl border border-[#BA1A1A]/25 bg-[#FFDAD6]/60 px-3.5 py-2 text-center text-xs font-semibold text-[#93000A]"
                >
                  {error}
                </p>
              ) : null}

              <div className="pt-1 flex justify-center">
                <button
                  type="submit"
                  disabled={busy}
                  className="inline-flex h-11 min-w-[180px] items-center justify-center gap-2 rounded-full bg-gradient-to-r from-[#18476C] to-[#006A61] px-8 text-sm font-bold text-white shadow-lg shadow-[#18476C]/25 transition-all duration-150 hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-65 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#18476C] focus-visible:ring-offset-2"
                >
                  <span>{busy ? "Signing in..." : "Sign In"}</span>
                  <ArrowRight className="size-4" aria-hidden="true" />
                </button>
              </div>

              <p className="pt-1 text-center text-xs font-medium text-[#64748B]">
                Don&apos;t have an account?{" "}
                <Link
                  to="/staff-signup"
                  className="font-bold text-[#18476C] underline underline-offset-2 hover:text-[#006A61]"
                >
                  Request staff access
                </Link>
              </p>
            </form>
          </div>
        </div>
      </section>
    </main>
  );
}
