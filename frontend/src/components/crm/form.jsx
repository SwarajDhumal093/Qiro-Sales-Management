import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Filter, X, MoreHorizontal, Search } from "lucide-react";
import { LoadingDots } from "./ui-bits";

/* ---------- primitives ---------- */

const baseField =
  "crm-field h-10 w-full rounded-xl border border-border bg-card px-3 text-sm text-foreground outline-none transition-colors placeholder:text-muted-foreground/70 focus:border-ring focus:ring-2 focus:ring-ring/25";

export function Input({ className = "", ...props }) {
  return <input className={`${baseField} ${className}`} {...props} />;
}

export function Select({ className = "", children, ...props }) {
  return (
    <select className={`${baseField} ${className}`} {...props}>
      {children}
    </select>
  );
}

export function Textarea({ className = "", ...props }) {
  return (
    <textarea
      className={`${baseField} h-auto min-h-[84px] py-2.5 leading-relaxed ${className}`}
      {...props}
    />
  );
}

export function Field({ label, required, hint, className = "", children }) {
  return (
    <label className={`block ${className}`}>
      <span className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-muted-foreground">
        {label}
        {required ? <span className="text-destructive"> *</span> : null}
      </span>
      {children}
      {hint ? <span className="mt-1 block text-[11px] text-muted-foreground">{hint}</span> : null}
    </label>
  );
}

export function PrimaryButton({ className = "", busy, children, ...props }) {
  return (
    <button
      className={`brand-surface inline-flex h-10 items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold text-primary-foreground disabled:opacity-60 ${className}`}
      disabled={busy || props.disabled}
      {...props}
    >
      {busy ? <LoadingDots label="" size="sm" tone="light" /> : null}
      {children}
    </button>
  );
}

export function SubtleButton({ className = "", children, ...props }) {
  return (
    <button
      className={`inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-border bg-card px-4 text-sm font-semibold text-muted-foreground transition-colors hover:text-foreground disabled:opacity-60 ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}

/* ---------- modal ---------- */

export function Modal({ open, title, onClose, children, footer, wide }) {
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key === "Escape") onClose?.();
    };
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [open, onClose]);

  if (!open) return null;

  const modalContent = (
    <div
      className="qiro-modal-backdrop fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-900/50 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(e) => e.stopPropagation()}
        className={`qiro-modal-panel panel flex max-h-[90vh] w-full flex-col overflow-hidden ${wide ? "max-w-3xl" : "max-w-xl"} bg-card p-0 shadow-float`}
      >
        <div className="flex shrink-0 items-center justify-between gap-4 border-b border-border bg-[#F8FAFC] px-5 py-4">
          <div>
            <h2 className="font-display text-lg font-extrabold text-[#0F172A]">{title}</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            aria-label="Close"
          >
            <X className="size-4" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-5 py-5">{children}</div>
        {footer ? (
          <div className="flex shrink-0 items-center justify-end gap-2 border-t border-border bg-[#F8FAFC] px-5 py-4">
            {footer}
          </div>
        ) : null}
      </div>
    </div>
  );

  return typeof document !== "undefined" ? createPortal(modalContent, document.body) : modalContent;
}

/** Modal wrapping a form with submit handling, busy state and error banner. */
export function FormModal({
  open,
  title,
  onClose,
  onSubmit,
  submitLabel = "Save",
  children,
  wide
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (open) setError(null);
  }, [open]);

  const handle = async (event) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await onSubmit(new FormData(event.currentTarget));
      onClose?.();
    } catch (err) {
      setError(err?.message || "Something went wrong");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open={open} title={title} onClose={onClose} wide={wide}>
      <form onSubmit={handle} autoComplete="off" className="space-y-5">
        {error ? (
          <p className="rounded-xl border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm font-semibold text-destructive">
            {error}
          </p>
        ) : null}
        {children}
        <div className="flex items-center justify-end gap-2 border-t border-border pt-4">
          <SubtleButton type="button" onClick={onClose}>
            Cancel
          </SubtleButton>
          <PrimaryButton type="submit" busy={busy}>
            {submitLabel}
          </PrimaryButton>
        </div>
      </form>
    </Modal>
  );
}

export function ConfirmModal({ open, title, message, confirmLabel = "Delete", onClose, onConfirm }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  const go = async () => {
    setBusy(true);
    setError(null);
    try {
      await onConfirm();
      onClose?.();
    } catch (err) {
      setError(err?.message || "Could not complete that");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={open}
      title={title}
      onClose={onClose}
      footer={
        <>
          <SubtleButton type="button" onClick={onClose}>
            Cancel
          </SubtleButton>
          <PrimaryButton type="button" busy={busy} onClick={go}>
            {confirmLabel}
          </PrimaryButton>
        </>
      }
    >
      <p className="text-sm text-muted-foreground">{message}</p>
      {error ? <p className="mt-3 text-sm font-semibold text-destructive">{error}</p> : null}
    </Modal>
  );
}

/* ---------- row actions ---------- */

export function RowMenu({ items }) {
  const [open, setOpen] = useState(false);
  const [menuPosition, setMenuPosition] = useState({ top: 0, left: 0 });
  const ref = useRef(null);
  const buttonRef = useRef(null);
  const menuRef = useRef(null);

  const updateMenuPosition = () => {
    if (!buttonRef.current) return;
    const rect = buttonRef.current.getBoundingClientRect();
    const menuWidth = 192;
    const menuHeight = menuRef.current?.getBoundingClientRect().height ?? Math.min(items.filter(Boolean).length * 44 + 8, window.innerHeight - 16);
    const openUp = rect.bottom + menuHeight > window.innerHeight - 8 && rect.top - menuHeight >= 8;
    setMenuPosition({
      top: openUp ? rect.top - menuHeight - 4 : rect.bottom + 4,
      left: Math.max(8, Math.min(rect.right - menuWidth, window.innerWidth - menuWidth - 8))
    });
  };

  useEffect(() => {
    if (!open) return undefined;
    updateMenuPosition();
    const onDoc = (e) => {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    window.addEventListener("resize", updateMenuPosition);
    window.addEventListener("scroll", updateMenuPosition, true);
    return () => {
      document.removeEventListener("mousedown", onDoc);
      window.removeEventListener("resize", updateMenuPosition);
      window.removeEventListener("scroll", updateMenuPosition, true);
    };
  }, [open]);

  return (
    <div ref={ref} className="relative inline-block text-left">
      <button
        ref={buttonRef}
        type="button"
        onClick={() => {
          updateMenuPosition();
          setOpen((v) => !v);
        }}
        className="rounded-lg p-1.5 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        aria-label="Row actions"
      >
        <MoreHorizontal className="size-4" />
      </button>
      {open ? (
        <div
          ref={menuRef}
          className="panel fixed z-50 w-48 overflow-hidden bg-card p-1 text-left shadow-float"
          style={menuPosition}
        >
          {items
            .filter(Boolean)
            .map((item) => (
              <button
                key={item.label}
                type="button"
                onClick={() => {
                  setOpen(false);
                  item.onSelect();
                }}
                className={`block w-full rounded-lg px-3 py-2 text-left text-sm font-semibold transition-colors hover:bg-muted ${
                  item.danger ? "text-destructive" : "text-foreground"
                }`}
              >
                {item.label}
              </button>
            ))}
        </div>
      ) : null}
    </div>
  );
}

export function SearchField({ value, onChange, placeholder = "Search…", className = "" }) {
  return (
    <div className={`relative ${className}`}>
      <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
      <input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className={`${baseField} pl-9`}
      />
    </div>
  );
}

export function FilterPills({ options, value, onChange, label = "Filter" }) {
  return (
    <div className="qiro-filter-bar inline-flex items-center gap-2 rounded-xl border border-border bg-white px-3 py-1.5 shadow-2xs">
      <Filter className="size-4 shrink-0 text-[#18476C]" />
      <label className="sr-only">{label}</label>
      <select
        aria-label={label}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="h-7 min-w-[140px] cursor-pointer bg-transparent pr-2 text-sm font-semibold text-foreground outline-none"
      >
        {options.map((opt) => (
          <option key={opt} value={opt}>
            {opt}
          </option>
        ))}
      </select>
    </div>
  );
}

export function EmptyRow({ colSpan, message = "Nothing here yet", loading = false }) {
  const isLoadingMsg = loading || (typeof message === "string" && /^loading/i.test(message.trim()));
  const cleanLabel = typeof message === "string" ? message.replace(/[….]+\s*$/, "") : "Loading";
  return (
    <tr>
      <td colSpan={colSpan} className="px-5 py-10 text-center text-sm text-muted-foreground">
        {isLoadingMsg ? <LoadingDots label={cleanLabel} className="justify-center" /> : message}
      </td>
    </tr>
  );
}

/** value for <input type="datetime-local"> from an ISO string */
export const toLocalInput = (iso) => {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(
    d.getMinutes()
  )}`;
};

export const toDateInput = (iso) => (iso ? String(iso).slice(0, 10) : "");

/** FormData -> plain object, dropping empty strings */
export const formValues = (fd) => {
  const out = {};
  fd.forEach((value, key) => {
    const v = typeof value === "string" ? value.trim() : value;
    if (v !== "") out[key] = v;
  });
  return out;
};
