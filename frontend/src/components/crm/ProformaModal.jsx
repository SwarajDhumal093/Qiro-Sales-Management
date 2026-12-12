import { useState } from "react";
import { Share2 } from "lucide-react";
import { Field, FormModal, Input, SubtleButton } from "./form";
import { currency } from "../../lib/crm-data";

const PRESETS = [30, 50, 70, 100];

/** Asks what share of the quotation the proforma invoice should bill, then calls onConfirm(percent). */
export default function ProformaModal({ quotation, onClose, onConfirm, onShare }) {
  const [percent, setPercent] = useState(50);
  const [sharing, setSharing] = useState(false);
  const [shareError, setShareError] = useState(null);
  const total = Number(quotation?.total_amount || 0);
  const pct = Math.min(Math.max(Number(percent) || 0, 0), 100);
  const payable = (total * pct) / 100;

  const submit = async () => {
    if (!(pct > 0)) throw new Error("Enter a percentage between 1 and 100");
    await onConfirm(pct);
  };

  const share = async () => {
    if (!(pct > 0)) {
      setShareError("Enter a percentage between 1 and 100");
      return;
    }
    setSharing(true);
    setShareError(null);
    try {
      await onShare?.(pct);
    } catch (err) {
      setShareError(err?.message || "Unable to share the proforma invoice");
    } finally {
      setSharing(false);
    }
  };

  return (
    <FormModal
      key={quotation?.id ?? "none"}
      open={Boolean(quotation)}
      title={`Proforma Invoice${quotation ? ` — #${quotation.quotation_number}` : ""}`}
      submitLabel="Save & Download Proforma Invoice"
      onClose={onClose}
      onSubmit={submit}
    >
      <div className="space-y-4">
        <div className="flex flex-wrap gap-2">
          {PRESETS.map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => setPercent(p)}
              className={`qiro-filter-pill rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
                pct === p ? "brand-surface border-transparent text-primary-foreground" : "border-border bg-card hover:bg-muted"
              }`}
            >
              {p}%
            </button>
          ))}
        </div>
        <Field label="Billing percentage (%)" hint="Share of the quotation total to bill in this proforma">
          <Input type="number" min="1" max="100" step="0.01" value={percent} onChange={(e) => setPercent(e.target.value)} />
        </Field>
        <div className="space-y-1 rounded-lg border border-border bg-muted/20 p-3 text-xs">
          <div className="flex justify-between text-muted-foreground"><span>Quotation total:</span><span>{currency(total)}</span></div>
          <div className="flex justify-between border-t border-border pt-1 font-semibold text-foreground">
            <span>Proforma amount ({pct}%):</span><span>{currency(payable)}</span>
          </div>
        </div>
      </div>
      {shareError ? <p className="text-sm font-semibold text-destructive">{shareError}</p> : null}
      {onShare ? (
        <div className="flex justify-end">
          <SubtleButton type="button" onClick={share} disabled={sharing}>
            <Share2 className="size-4" />
            {sharing ? "Sharing…" : "Share Proforma Invoice"}
          </SubtleButton>
        </div>
      ) : null}
    </FormModal>
  );
}
