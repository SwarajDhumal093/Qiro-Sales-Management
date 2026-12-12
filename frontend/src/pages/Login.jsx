import { useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { Eye, EyeOff } from "lucide-react";
import { useAuth } from "../lib/auth";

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
      await login(username.trim(), password, rememberMe);
      navigate(location.state?.from ?? "/", { replace: true });
    } catch (err) {
      setError(err.message || "Unable to sign in");
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="login-page">
      <section className="login-brand-panel">
        <BrandMark className="login-watermark login-brand-watermark" />

        <div className="login-brand-content">
          <h2 className="login-welcome">Welcome to</h2>
          <div className="login-brand-logo">
            <img
              src="/qiro_login_custom.png"
              alt="Qiro Tech Innovation Pvt. Ltd."
              className="login-logo-image"
            />
          </div>
          <p className="login-brand-copy">
            With the love of crores of people Nagad won
            <span>Most Emerging Brand of Bangladesh 2023</span>
          </p>
        </div>

        <p className="login-brand-footer">
          Developed by <strong>Digicon Technologies PLC</strong>
        </p>

        <svg
          aria-hidden="true"
          className="cloud-divider"
          viewBox="0 0 160 1000"
          preserveAspectRatio="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          {/* Layer 1: Furthest back translucent wave */}
          <path
            d="M 160,0 L 35,0 C 75,30 75,90 40,125 C 85,155 85,225 45,260 C 95,300 95,380 50,420 C 100,460 100,540 55,580 C 125,630 125,740 60,790 C 105,830 105,900 50,940 C 80,965 80,985 45,1000 L 160,1000 Z"
            fill="rgba(255, 255, 255, 0.35)"
          />
          {/* Layer 2: Middle translucent wave */}
          <path
            d="M 160,0 L 55,0 C 95,35 95,95 60,130 C 105,165 105,235 65,270 C 115,310 115,390 70,430 C 120,470 120,550 75,590 C 145,640 145,750 80,800 C 125,840 125,910 70,950 C 100,975 100,990 65,1000 L 160,1000 Z"
            fill="rgba(255, 255, 255, 0.55)"
          />
          {/* Layer 3: Top solid wave matching the right panel */}
          <path
            d="M 160,0 L 75,0 C 115,40 115,100 80,135 C 125,170 125,240 85,275 C 135,315 135,395 90,435 C 140,475 140,555 95,595 C 160,645 160,755 100,805 C 145,845 145,915 90,955 C 120,980 120,995 85,1000 L 160,1000 Z"
            fill="#F8FAFC"
          />
        </svg>
      </section>

      <section className="login-form-panel">
        <BrandMark className="login-watermark login-form-watermark" />
        <div className="login-form-container">
          <header className="login-form-heading">
            <h1>Log in</h1>
            <p>Please fill in your credentials to login.</p>
          </header>

          <form className="login-form" onSubmit={onSubmit}>
            <label className="sr-only" htmlFor="username">User ID</label>
            <input
              id="username"
              type="text"
              value={username}
              onChange={(event) => setUsername(event.target.value)}
              required
              autoComplete="username"
              placeholder="EMP123456"
              aria-label="User ID"
              className="login-input"
            />

            <div className="login-password-field">
              <label className="sr-only" htmlFor="password">Password</label>
              <input
                id="password"
                type={showPassword ? "text" : "password"}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                required
                autoComplete="current-password"
                placeholder="Password"
                className="login-input"
              />
              <button
                type="button"
                aria-label={showPassword ? "Hide password" : "Show password"}
                aria-pressed={showPassword}
                onClick={() => setShowPassword((value) => !value)}
                className="login-password-toggle"
              >
                {showPassword ? <EyeOff aria-hidden="true" /> : <Eye aria-hidden="true" />}
              </button>
            </div>

            <label className="login-remember">
              <input
                type="checkbox"
                checked={rememberMe}
                onChange={(event) => setRememberMe(event.target.checked)}
              />
              <span>Remember Me</span>
            </label>

            {error ? <p role="alert" className="login-error">{error}</p> : null}

            <button type="submit" disabled={busy} className="login-submit">
              {busy ? "Logging in..." : "Log in"}
            </button>

            <p className="login-security-note">
              *Do not share your login credentials with anyone.
            </p>
          </form>
        </div>
      </section>
    </main>
  );
}
