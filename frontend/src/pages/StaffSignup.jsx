import { useState } from "react";
import { ArrowLeft, CheckCircle2 } from "lucide-react";
import { Link } from "react-router-dom";
import { Field, Input, PrimaryButton } from "../components/crm/form";
import { api } from "../lib/api";

export default function StaffSignup() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [submitted, setSubmitted] = useState(false);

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
          phone: String(formData.get("phone") ?? "").trim()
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
                Your salesperson access request is awaiting administrator approval. Login credentials will be
                created only after your request is approved.
              </p>
              <Link to="/login" className="mt-6 inline-flex text-sm font-bold text-primary hover:underline">
                Go to staff login
              </Link>
            </div>
          ) : (
            <>
              <p className="text-xs font-bold uppercase tracking-[0.14em] text-primary">Salesperson onboarding</p>
              <h1 className="mt-2 font-display text-3xl font-extrabold">Request staff access</h1>
              <p className="mt-3 text-sm leading-6 text-muted-foreground">
                Submit your details for review. An administrator will approve your request and provision your
                login credentials.
              </p>

              <form className="mt-7 space-y-5" onSubmit={submit}>
                <Field label="Full name" required>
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
                  label="Phone number"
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
                <Field label="Role">
                  <Input value="Salesperson" readOnly aria-readonly="true" />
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
