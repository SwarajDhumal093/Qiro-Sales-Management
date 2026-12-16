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

function QiroWhiteBrand({ size = "md", className = "" }) {
  const isLg = size === "lg";
  return (
    <div className={`inline-flex items-center ${isLg ? "gap-3.5" : "gap-2.5"} ${className}`}>
      <img
        src="/qiro_logo.png"
        alt="Qiro Tech Innovation Pvt. Ltd."
        className={`${isLg ? "h-12 sm:h-14" : "h-8 sm:h-9"} w-auto object-contain brightness-0 invert`}
      />
      <div className="flex flex-col text-left leading-none">
        <span
          className={`font-display font-extrabold tracking-[0.04em] text-white ${
            isLg ? "text-[22px] sm:text-[26px]" : "text-[16px] sm:text-[18px]"
          }`}
        >
          QIRO TECH
        </span>
        <span
          className={`mt-1 font-medium tracking-[0.02em] text-[#E7EEF4] ${
            isLg ? "text-xs sm:text-sm" : "text-[10px] sm:text-[11px]"
          }`}
        >
          Innovation Pvt. Ltd.
        </span>
      </div>
    </div>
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
        {/* Left Brand & Title (same alignment & context, transparent logo background) */}
        <section className="w-full max-w-md flex flex-col items-center justify-start text-center lg:items-start lg:text-left gap-6 text-white">
          <QiroWhiteBrand size="lg" />

          <div className="flex flex-col gap-3">
            <h1 className="font-display text-[32px] leading-[38px] sm:text-[42px] sm:leading-[48px] font-extrabold tracking-[-0.02em] text-white">
              Sales Management
            </h1>
            <p className="text-base sm:text-lg leading-relaxed font-medium text-[#E7EEF4] text-pretty">
              Qiro CRM — Enterprise Customer Relationship &amp; Revenue Intelligence Platform
            </p>
          </div>
        </section>

        {/* Right Floating Sign-In Card (curved wave header design in Qiro brand palette) */}
        <section className="w-full max-w-md rounded-[26px] bg-[#F8FAFC] shadow-2xl border border-white/80 overflow-hidden flex flex-col">
          {/* Wavy Curved Brand Header */}
          <div className="relative bg-gradient-to-br from-[#18476C] via-[#154A6A] to-[#006A61] px-6 pt-6 pb-16 text-center text-white">
            <div className="mx-auto mb-3 inline-flex items-center justify-center">
              <QiroWhiteBrand size="md" />
            </div>
            <h2 className="font-display text-[26px] leading-tight font-bold tracking-[-0.015em] text-white">
              Sign In
            </h2>

            {/* Liquid Drip Wave Divider */}
            <svg
              aria-hidden="true"
              viewBox="0 0 400 72"
              preserveAspectRatio="none"
              className="pointer-events-none absolute inset-x-0 -bottom-px h-14 w-full"
            >
              <path
                d="M0,22 C28,52 56,52 80,26 C102,2 128,4 152,34 C178,66 218,66 246,30 C270,0 296,4 320,28 C344,54 374,52 400,22 L400,72 L0,72 Z"
                fill="rgba(15, 23, 42, 0.14)"
              />
              <path
                d="M0,26 C26,56 54,56 78,28 C100,4 126,6 150,36 C176,68 216,68 244,32 C268,2 294,4 318,30 C342,56 372,54 400,24 L400,72 L0,72 Z"
                fill="#F8FAFC"
              />
            </svg>
          </div>

          <div className="px-7 sm:px-8 pt-2 pb-7 flex flex-col gap-5 bg-[#F8FAFC]">
            <h3 className="text-center font-display text-[22px] leading-7 font-extrabold tracking-[-0.015em] text-[#18476C]">
              Welcome Back!
            </h3>

            <form className="flex flex-col gap-5" onSubmit={onSubmit}>
              {/* Work Email or Username Field */}
              <label htmlFor="username" className="block">
                <span className="sr-only">Work Email or Username</span>
                <div className="relative flex items-center border-b border-[#CBD5E1] pb-1.5 transition-colors focus-within:border-[#18476C]">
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
                    className="h-9 w-full bg-transparent pl-2.5 pr-7 text-sm font-medium text-[#0F172A] placeholder:text-[#64748B] focus:outline-none"
                  />
                  {hasUsername ? (
                    <CheckCircle2
                      className="pointer-events-none absolute right-0 size-4 text-[#166534]"
                      aria-hidden="true"
                    />
                  ) : null}
                </div>
              </label>

              {/* Password Field */}
              <label htmlFor="password" className="block">
                <span className="sr-only">Password</span>
                <div className="relative flex items-center border-b border-[#CBD5E1] pb-1.5 transition-colors focus-within:border-[#18476C]">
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
                    className="h-9 w-full bg-transparent pl-2.5 pr-9 text-sm font-medium text-[#0F172A] placeholder:text-[#64748B] focus:outline-none"
                  />
                  <button
                    type="button"
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    aria-pressed={showPassword}
                    onClick={() => setShowPassword((value) => !value)}
                    className="absolute right-0 inline-flex size-7 items-center justify-center rounded-md text-[#64748B] hover:text-[#18476C]"
                  >
                    {showPassword ? (
                      <EyeOff className="size-4" aria-hidden="true" />
                    ) : (
                      <Eye className="size-4" aria-hidden="true" />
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
                    className="size-4 rounded-[4px] border border-[#CBD5E1] accent-[#18476C] focus:ring-[#18476C]"
                  />
                  <span className="text-xs font-medium text-[#64748B]">Remember me</span>
                </label>
                <span className="text-xs font-medium text-[#64748B]">Qiro CRM Access</span>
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
                className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-gradient-to-r from-[#18476C] to-[#006A61] px-4 text-sm font-bold text-white shadow-md transition-all duration-150 hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-65 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#18476C] focus-visible:ring-offset-2"
              >
                <span>{busy ? "Signing in..." : "Sign In"}</span>
                <ArrowRight className="size-4" aria-hidden="true" />
              </button>

              <p className="text-center text-xs font-medium text-[#64748B]">
                New salesperson?{" "}
                <Link
                  to="/staff-signup"
                  className="font-bold text-[#18476C] underline underline-offset-2 hover:text-[#006A61]"
                >
                  Request staff access
                </Link>
              </p>
            </form>
          </div>
        </section>
      </div>
    </main>
  );
}
