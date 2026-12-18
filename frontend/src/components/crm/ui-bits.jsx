import { ArrowDownRight, ArrowUpRight } from "lucide-react";
import { cn } from "../../lib/utils";
const toneClasses = {
  primary: "bg-primary-soft text-accent-foreground",
  success: "bg-success-soft text-success",
  warning: "bg-warning-soft text-warning-foreground",
  danger: "bg-destructive/10 text-destructive",
  info: "bg-info-soft text-info",
  muted: "bg-muted text-muted-foreground"
};
function Chip({
  children,
  tone = "muted",
  dot = false,
  className
}) {
  return <span
    className={cn(
      "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold",
      toneClasses[tone],
      className
    )}
  >
      {dot && <span className="size-1.5 rounded-full bg-current" />}
      {children}
    </span>;
}
const stageTones = {
  New: "info",
  Referenced: "info",
  Admin: "primary",
  Forwarded: "success",
  "In Progress": "primary",
  "Quotation Sent": "primary",
  "PO from Client": "info",
  "Order Confirmed": "warning",
  Dispatched: "info",
  Completed: "success",
  Cancelled: "danger",
  Contacted: "info",
  Qualified: "primary",
  Proposal: "primary",
  Negotiation: "warning",
  "Deal done": "success",
  Lost: "danger"
};
const statusTones = {
  Overdue: "danger",
  Today: "warning",
  Upcoming: "info",
  Done: "success",
  Paid: "success",
  Pending: "warning",
  Healthy: "success",
  "At risk": "warning",
  "Churn risk": "danger",
  Active: "success",
  Invited: "info"
};
const stageTone = (stage) => stageTones[stage] ?? "muted";
const statusTone = (status) => statusTones[status] ?? "muted";
const INTEREST_STATUS_META = {
  INTERESTED: { label: "Interested", tone: "success" },
  LEAST_INTERESTED: { label: "Least Interested", tone: "warning" },
  NOT_INTERESTED: { label: "Not Interested", tone: "danger" },
  NOT_CONNECTED: { label: "Not Connected", tone: "muted" },
  QUOTED: { label: "Quoted", tone: "primary" },
  LEAD_PROGRESS: { label: "Lead Progress", tone: "info" }
};
const interestStatusLabel = (status) => {
  const key = String(status ?? "").toUpperCase();
  if (INTEREST_STATUS_META[key]) return INTEREST_STATUS_META[key].label;
  return key
    ? key.toLowerCase().replace(/_/g, " ").replace(/\b\w/g, (ch) => ch.toUpperCase())
    : "Not Set";
};
const interestStatusTone = (status) =>
  INTEREST_STATUS_META[String(status ?? "").toUpperCase()]?.tone ?? "muted";
const defaultLeadProbability = {
  NEW: 30,
  CONTACTED: 50,
  QUALIFIED: 65,
  DEMO: 75,
  PROPOSAL: 80,
  NEGOTIATION: 90,
  CONVERTED: 100,
  WON: 100,
  CLOSED_WON: 100,
  CLOSED_LOST: 0,
  LOST: 0
};
const leadProbability = (lead) => {
  const explicitScore = Number(lead?.score);
  if (lead?.score !== null && lead?.score !== undefined && Number.isFinite(explicitScore)) {
    return Math.max(0, Math.min(100, explicitScore));
  }
  const status = String(lead?.status ?? lead?.raw?.status ?? "NEW").toUpperCase();
  let probability = defaultLeadProbability[status] ?? 0;
  if (status === "LOST" || status === "CONVERTED" || status === "WON") return probability;

  const email = lead?.email && lead.email !== "—";
  const phone = lead?.phone && lead.phone !== "—";
  const company = lead?.company && lead.company !== "—";
  const source = lead?.source && lead.source !== "Direct";
  const notes = String(lead?.notes ?? lead?.raw?.notes ?? "").trim().length >= 20;
  const value = Number(lead?.value ?? lead?.amount ?? lead?.raw?.amount ?? 0);

  probability += email ? 5 : 0;
  probability += phone ? 5 : 0;
  probability += company ? 5 : 0;
  probability += source ? 5 : 0;
  probability += value > 0 ? 5 : 0;
  probability += notes ? 5 : 0;
  return Math.min(100, probability);
};
const leadTemperature = (lead) => {
  const explicit = String(lead?.temperature ?? lead?.raw?.temperature ?? "").trim().toUpperCase();
  if (explicit === "HOT") return "Hot";
  if (explicit === "WARM") return "Warm";
  if (explicit === "COLD") return "Cold";
  const probability = leadProbability(lead);
  if (probability >= 80) return "Hot";
  if (probability >= 50) return "Warm";
  return "Cold";
};
const leadTemperatureTone = (temperature) =>
  ({ Hot: "danger", Warm: "warning", Cold: "info" }[temperature] ?? "muted");
function StatCard({
  label,
  value,
  delta,
  trend,
  icon: Icon,
  accentClass = "border-l-[#18476C]",
  valueClass = "text-[#0F172A]",
  iconClass,
  onClick
}) {
  const good = trend === "up";
  const Tag = onClick ? "button" : "div";
  return (
    <Tag
      type={onClick ? "button" : undefined}
      onClick={onClick}
      className={cn(
        "crm-stat qiro-card w-full rounded-[14px] border border-[#E2E8F0] border-l-4 bg-white p-5 text-left shadow-[0_2px_10px_rgba(15,23,42,0.06)] transition-all",
        accentClass,
        onClick && "cursor-pointer hover:-translate-y-0.5 hover:border-[#18476C]/40 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#18476C]"
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[#64748B]">
          {label}
        </p>
        {Icon && (iconClass
          ? <span className={cn("admin-metric-icon", iconClass)}><Icon className="size-[18px]" /></span>
          : <Icon className="size-4 text-[#18476C]" />)}
      </div>
      <p className={cn("numeric mt-2.5 font-display text-2xl font-extrabold sm:text-[26px]", valueClass)}>
        {value}
      </p>
      {delta && (
        <div className="mt-2 flex items-center gap-2 text-xs">
          <span
            className={cn(
              "inline-flex items-center gap-1 font-semibold",
              good ? "text-success" : "text-destructive"
            )}
          >
            {good ? <ArrowUpRight className="size-3.5" /> : <ArrowDownRight className="size-3.5" />}
            {delta}
          </span>
        </div>
      )}
    </Tag>
  );
}
function Panel({
  title,
  action,
  children,
  className,
  bodyClassName
}) {
  return <section className={cn("panel flex flex-col transition-shadow duration-200 hover:shadow-float", className)}>
      {(title || action) && <header className="flex items-center justify-between gap-4 border-b border-border px-5 py-4">
          <div>
            {title && <h3 className="text-sm font-bold text-foreground">{title}</h3>}
          </div>
          {action}
        </header>}
      <div className={cn("flex-1 p-5", bodyClassName)}>{children}</div>
    </section>;
}
function Avatar({ initials, className }) {
  return <span
    className={cn(
      "inline-flex size-8 shrink-0 items-center justify-center rounded-full bg-accent text-[11px] font-bold text-accent-foreground",
      className
    )}
  >
      {initials}
    </span>;
}
function initialsOf(name) {
  return name.split(" ").filter(Boolean).slice(0, 2).map((p) => p[0]).join("").toUpperCase();
}
function QiroWhiteBrand({ size = "md", className = "" }) {
  const sizes = {
    lg: {
      gap: "gap-3.5",
      img: "!h-12 sm:!h-14",
      title: "text-[24px] sm:text-[28px]",
      sub: "text-xs sm:text-sm"
    },
    md: {
      gap: "gap-2.5",
      img: "!h-8 sm:!h-9",
      title: "text-[18px] sm:text-[20px]",
      sub: "text-[12px] sm:text-[13px]"
    },
    sm: {
      gap: "gap-3",
      img: "!h-11",
      title: "text-[20px]",
      sub: "text-[13px]"
    }
  }[size] ?? {
    gap: "gap-2.5",
    img: "!h-9",
    title: "text-[17px]",
    sub: "text-[11px]"
  };

  return (
    <div className={cn("inline-flex items-center", sizes.gap, className)}>
      <img
        src="/qiro_logo.png"
        alt="Qiro Tech Innovation Pvt. Ltd."
        className={cn(sizes.img, "w-auto shrink-0 object-contain brightness-0 invert")}
      />
      <div className="flex min-w-0 flex-col text-left leading-none">
        <span className={cn("font-display font-extrabold tracking-[0.04em] text-white truncate", sizes.title)}>
          QIRO TECH
        </span>
        <span className={cn("mt-1 font-medium tracking-[0.02em] text-[#E7EEF4] truncate", sizes.sub)}>
          Innovation Pvt. Ltd.
        </span>
      </div>
    </div>
  );
}
function LoadingDots({ label = "Loading", size = "md", tone = "primary", className = "" }) {
  const dotSize = {
    sm: "size-1.5",
    md: "size-2",
    lg: "size-2.5"
  }[size] ?? "size-2";
  const dotColor = {
    primary: "bg-[#18476C]",
    light: "bg-white",
    muted: "bg-current"
  }[tone] ?? "bg-[#18476C]";

  return (
    <span role="status" className={cn("inline-flex items-center gap-2.5 font-medium", className)}>
      {label ? <span>{label}</span> : <span className="sr-only">Loading</span>}
      <span className="qiro-dots" aria-hidden="true">
        <span className={cn("qiro-dot", dotSize, dotColor)} />
        <span className={cn("qiro-dot", dotSize, dotColor)} />
        <span className={cn("qiro-dot", dotSize, dotColor)} />
      </span>
    </span>
  );
}

export {
  Avatar,
  Chip,
  LoadingDots,
  Panel,
  QiroWhiteBrand,
  StatCard,
  initialsOf,
  interestStatusLabel,
  interestStatusTone,
  leadProbability,
  leadTemperature,
  leadTemperatureTone,
  stageTone,
  statusTone
};
