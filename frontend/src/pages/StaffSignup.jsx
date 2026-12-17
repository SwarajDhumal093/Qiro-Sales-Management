import { useState } from "react";
import { ArrowLeft, CheckCircle2, Eye, EyeOff } from "lucide-react";
import { Link } from "react-router-dom";
import { Field, Input, PrimaryButton, Select } from "../components/crm/form";
import { api } from "../lib/api";

export default function StaffSignup() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const submit = async (event) => {
    event.preventDefault();
    setBusy(true);
    setError("");

    const formData = new FormData(event.currentTarget);
    try {
      await api.post(
        "/auth/staff-requests",
        {
          fullName: String(formData.get("fullName") ?? "").trim(),
          phone: String(formData.get("phone") ?? "").trim(),
          email: String(formData.get("email") ?? "").trim().toLowerCase(),
          password: String(formData.get("password") ?? ""),
          role: String(formData.get("role") ?? "SALES_PERSON").trim()
        },
        { auth: false }
      );
      setSubmitted(true);
    } catch (requestError) {
      setError(requestError.message || "Unable to submit your request");
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="min-h-screen bg-background px-5 py-8 text-foreground sm:px-8 sm:py-12">
      <div className="mx-auto max-w-2xl">
        <Link to="/" className="inline-flex items-center gap-2 text-sm font-semibold text-primary hover:underline">
          <ArrowLeft className="size-4" /> Back to Qiro CRM
        </Link>
        <section className="panel mt-6 p-6 sm:p-9">
          {submitted ? (
            <div className="py-5 text-center">
              <span className="mx-auto grid size-14 place-items-center rounded-2xl bg-success-soft text-success">
                <CheckCircle2 className="size-7" />
              </span>
              <h1 className="mt-5 font-display text-2xl font-extrabold">Request received</h1>
              <p className="mx-auto mt-3 max-w-md text-sm leading-6 text-muted-foreground">
                Your staff access request is awaiting administrator review. Once approved, you can sign in using your
                registered mail id and password.
              </p>
              <Link to="/login" className="mt-6 inline-flex text-sm font-bold text-primary hover:underline">
                Go to staff login
              </Link>
            </div>
          ) : (
            <>
              <p className="text-xs font-bold uppercase tracking-[0.14em] text-primary">Staff onboarding</p>
              <h1 className="mt-2 font-display text-3xl font-extrabold">Request staff access</h1>
              <p className="mt-3 text-sm leading-6 text-muted-foreground">
                Submit your details for review. An administrator can accept or reject your request before activating
                your account.
              </p>

              <form className="mt-7 space-y-5" onSubmit={submit}>
                <Field label="Full Name" required>
                  <Input
                    name="fullName"
                    required
                    minLength={2}
                    maxLength={160}
                    autoComplete="name"
                    placeholder="Your full name"
                  />
                </Field>
                <Field
                  label="Mobile number"
                  required
                  hint="Enter 8–15 digits. You may include your country code."
                >
                  <Input
                    name="phone"
                    type="tel"
                    required
                    minLength={8}
                    maxLength={24}
                    pattern="[0-9 +().-]{8,24}"
                    title="Enter a phone number using digits and optional +, spaces, parentheses, dots, or hyphens"
                    autoComplete="tel"
                    placeholder="+91 98765 43210"
                  />
                </Field>
                <Field label="Mail id" required>
                  <Input
                    name="email"
                    type="email"
                    required
                    maxLength={255}
                    autoComplete="email"
                    placeholder="you@qiro.in"
                  />
                </Field>
                <Field
                  label="Password"
                  required
                  hint="Use at least 8 characters. Your password is encrypted before it is stored."
                >
                  <div className="relative flex items-center">
                    <Input
                      name="password"
                      type={showPassword ? "text" : "password"}
                      required
                      minLength={8}
                      maxLength={72}
                      autoComplete="new-password"
                      placeholder="Create a password"
                      className="pr-11"
                    />
                    <button
                      type="button"
                      aria-label={showPassword ? "Hide password" : "Show password"}
                      aria-pressed={showPassword}
                      onClick={() => setShowPassword((value) => !value)}
                      className="absolute right-2 inline-flex size-8 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground"
                    >
                      {showPassword ? <EyeOff className="size-4" aria-hidden="true" /> : <Eye className="size-4" aria-hidden="true" />}
                    </button>
                  </div>
                </Field>
                <Field label="Role" required>
                  <Select name="role" defaultValue="SALES_PERSON" required>
                    <option value="SALES_PERSON">Sales Person</option>
                    <option value="ADMIN">Admin</option>
                  </Select>
                </Field>

                {error && (
                  <p role="alert" className="rounded-xl border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm font-semibold text-destructive">
                    {error}
                  </p>
                )}
                <PrimaryButton type="submit" busy={busy} className="w-full">
                  {busy ? "Submitting request…" : "Submit for approval"}
                </PrimaryButton>
              </form>
            </>
          )}
        </section>
      </div>
    </main>
  );
}
