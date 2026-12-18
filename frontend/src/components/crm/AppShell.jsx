import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../../lib/auth";
import { crud, invalidate, refreshNotifications, titleCase, useFollowUps, useNotifications } from "../../lib/crm-store";
import { resolveNotificationRoute } from "../../lib/notificationRouting";
import { LoadingDots } from "./ui-bits";
import {
  LogOut,
  RefreshCw,
  LayoutDashboard,
  CalendarClock,
  GitBranch,
  Target,
  Plus,
  Building2,
  IndianRupee,
  BarChart3,
  ShieldCheck,
  FileText,
  Bell,
  CalendarDays,
  Menu,
  X,
  PanelLeftClose,
  PanelLeftOpen,
  CheckCheck,
  ChevronRight,
  ChevronDown
} from "lucide-react";
import { cn } from "../../lib/utils";
import { api, getToken, setSession } from "../../lib/api";
import { buildFields, ProfileDrawer, ProfilePortrait } from "./AdminProfile";
import { Avatar, QiroWhiteBrand } from "./ui-bits";
import { OverdueReminder } from "./OverdueReminder";
import { LocationConsentBanner } from "./LocationConsentBanner";

const navItems = [
  { to: "/", label: "Dashboard", icon: LayoutDashboard },
  { to: "/pipeline", label: "Pipeline", icon: GitBranch },
  { to: "/leads", label: "Leads", icon: Target },
  { to: "/follow-ups", label: "Schedule & Follow-ups", icon: CalendarClock, badgeKey: "followUps" },
  { to: "/quotations", label: "Quotation", icon: FileText },
  { to: "/proforma", label: "Proforma Invoice", icon: FileText, adminOnly: true },
  { to: "/invoices", label: "Invoice", icon: IndianRupee },
  { to: "/customers", label: "Customers", icon: Building2 },
  { to: "/target", label: "Sales target", icon: Target },
  { to: "/reports", label: "Reports", icon: BarChart3 },
  { to: "/notifications", label: "Notifications", icon: Bell, badgeKey: "notifications" },
  { to: "/calendar", label: "Calendar", icon: CalendarDays },
  { to: "/users", label: "Staff Management", icon: ShieldCheck, adminOnly: true }
];

const adminNavOrder = [
  "/", "/users", "/attendance", "/pipeline", "/leads", "/follow-ups",
  "/quotations", "/proforma", "/invoices",
  "/notifications", "/calendar", "/reports"
];

function Rail({ collapsed, onToggle, mobileOpen, onClose, onProfile }) {
  const { user } = useAuth();
  const { data: followUpRows } = useFollowUps();
  const { data: notificationRows } = useNotifications();
  const badges = {
    followUps: followUpRows.filter((f) => f.status === "Overdue" || f.status === "Today").length,
    notifications: notificationRows.filter((n) => n.unread).length
  };
  const userInitials = (user?.name ?? "?")
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0])
    .join("")
    .toUpperCase() || "?";
  const location = useLocation();
  const pathname = location.pathname;
  const isAdmin = String(user?.role ?? "").toUpperCase() === "ADMIN";
  const isSalesPerson = String(user?.role ?? "").toUpperCase() === "SALES_PERSON";
  const ProfileControl = (isAdmin || isSalesPerson) ? "button" : Link;
  const items = isAdmin
    ? adminNavOrder.map((to) => to === "/attendance" ? { to, label: "Attendance", icon: CalendarClock } : navItems.find((item) => item.to === to)).filter(Boolean)
    : isSalesPerson ? [navItems[0], { to: "/attendance", label: "Attendance", icon: CalendarClock }, ...navItems.slice(1).filter(item => item.to !== "/customers" && (!item.adminOnly || item.to === "/proforma"))] : navItems.filter((item) => !item.adminOnly);

  return (
    <>
      <button
        type="button"
        aria-label="Close navigation"
        onClick={onClose}
        className={cn(
          "fixed inset-0 z-30 bg-slate-950/40 transition-opacity lg:hidden",
          mobileOpen ? "opacity-100" : "pointer-events-none opacity-0"
        )}
      />
      <aside
        className={cn(
          "rail-surface fixed inset-y-0 left-0 z-40 flex h-screen w-[262px] shrink-0 flex-col text-rail-foreground transition-transform duration-200 lg:sticky lg:top-0 lg:z-auto lg:translate-x-0",
          mobileOpen ? "translate-x-0" : "-translate-x-full",
          collapsed ? "lg:w-[76px]" : (isAdmin || isSalesPerson) ? "lg:w-72" : "lg:w-[262px]"
        )}
      >
        <div className="rail-brand flex items-center gap-3 px-4 pt-5 pb-3">
          {collapsed ? (
            <span className="mx-auto grid size-11 shrink-0 place-items-center rounded-xl p-1">
              <img src="/qiro_logo.png" alt="QIRO" className="size-full object-contain brightness-0 invert" />
            </span>
          ) : (
            <div className="flex min-w-0 flex-1 items-center px-3 pt-2 pb-1">
              <QiroWhiteBrand size="sm" />
            </div>
          )}
          <button
            type="button"
            onClick={onToggle}
            aria-label={collapsed ? "Expand navigation" : "Collapse navigation"}
            className="hidden size-7 place-items-center rounded-lg text-rail-muted transition-colors hover:bg-rail-hover hover:text-rail-foreground"
          >
            {collapsed ? <PanelLeftOpen className="size-4" /> : <PanelLeftClose className="size-4" />}
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close navigation"
            className="ml-auto grid size-8 place-items-center rounded-lg text-rail-muted transition-colors hover:bg-rail-hover hover:text-rail-foreground lg:hidden"
          >
            <X className="size-5" />
          </button>
        </div>

        {(isAdmin || isSalesPerson) && !collapsed && <p className="admin-portal-label"><span aria-hidden="true" />{isAdmin ? "Admin Portal" : "Sales Portal"}</p>}

        <nav aria-label="Main navigation" className="rail-scroll flex-1 space-y-1 overflow-y-auto overscroll-contain px-3 pb-4">
          {items.map((item) => {
            const active = pathname === item.to || (item.to !== "/" && pathname.startsWith(item.to + "/")) ||
              (isAdmin && item.to === "/users" && (pathname === "/target" || pathname.startsWith("/target/")));
            return (
              <Link
                key={item.to}
                to={item.to}
                title={collapsed ? item.label : undefined}
                aria-label={collapsed ? item.label : undefined}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "group relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-all duration-150",
                  active
                    ? "bg-rail-hover text-rail-foreground shadow-xs"
                    : "text-rail-muted hover:bg-rail-hover/70 hover:text-rail-foreground"
                )}
                onClick={onClose}
              >
                <item.icon className="size-[18px] shrink-0" />
                {!collapsed && (
                  <>
                    <span className="flex-1 truncate">{item.label}</span>
                    {Boolean(badges[item.badgeKey]) && (
                      <span className="rounded-full bg-warning px-1.5 py-0.5 text-[10px] font-bold text-warning-foreground">
                        {badges[item.badgeKey]}
                      </span>
                    )}
                  </>
                )}
              </Link>
            );
          })}
        </nav>

        <div className="border-t border-rail-hover p-3">
          <ProfileControl
            {...((isAdmin || isSalesPerson) ? { type: "button", onClick: onProfile, "aria-haspopup": "dialog", "aria-label": "Open profile drawer" } : { to: "/profile" })}
            className="rail-profile flex w-full items-center text-left gap-3 rounded-xl px-2 py-2 transition-colors hover:bg-rail-hover"
          >
            {(isAdmin || isSalesPerson) ? <ProfilePortrait user={user} className="size-9" /> : <Avatar initials={userInitials} className="bg-rail-hover text-rail-foreground" />}
            {!collapsed && (
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold">{user?.name ?? "Signed out"}</p>
                <p className="truncate text-[11px] text-rail-muted">{titleCase(user?.role) || "—"}</p>
              </div>
            )}
          </ProfileControl>
        </div>
      </aside>
    </>
  );
}

function HeaderNotificationBell() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { data: notifications, loading, error } = useNotifications();
  const [open, setOpen] = useState(false);
  const bellWrapRef = useRef(null);

  const unreadCount = notifications.filter((n) => n.unread).length;
  const recent = [...notifications].sort((a,b) => Number(b.unread)-Number(a.unread)).slice(0, 8);
  useEffect(() => {
    const refresh = () => { if (!document.hidden) refreshNotifications(); };
    refresh();
    const timer = window.setInterval(refresh, 20000);
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => { window.clearInterval(timer); window.removeEventListener("focus", refresh); document.removeEventListener("visibilitychange", refresh); };
  }, []);

  useEffect(() => {
    if (!open) return undefined;
    const onDoc = (e) => {
      if (bellWrapRef.current && !bellWrapRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    const onKey = (e) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDoc);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const handleNotificationClick = async (n) => {
    setOpen(false);
    if (n.unread) {
      crud.notifications.markRead(n.id).catch(() => {});
    }
    invalidate();
    navigate(resolveNotificationRoute(n, user?.role));
  };

  const handleMarkAllRead = async () => {
    if (!unreadCount) return;
    await crud.notifications.markAllRead().catch(() => {});
  };

  return (
    <div ref={bellWrapRef} className="relative">
      <button
        type="button"
        onClick={() => { if (!open) refreshNotifications(); setOpen(v => !v); }}
        aria-label="Notifications"
        className="group relative grid size-10 place-items-center rounded-xl border border-border bg-card text-foreground transition-colors hover:bg-muted"
      >
        <Bell className={cn("qiro-bell-icon size-4 text-[#18476C]", unreadCount > 0 && "qiro-bell-ring")} />
        {unreadCount > 0 && (
          <>
            <span className="pointer-events-none absolute -top-1 -right-1 h-4 w-4 animate-ping rounded-full bg-[#18476C]/40" />
            <span className="absolute -top-1 -right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#18476C] px-1 text-[10px] font-bold text-white shadow-xs">
              {unreadCount > 99 ? "99+" : unreadCount}
            </span>
          </>
        )}
      </button>

      {open && (
        <div className="qiro-modal-panel absolute right-0 top-12 z-50 w-80 overflow-hidden rounded-2xl border border-border bg-white shadow-2xl sm:w-96">
          <div className="flex items-center justify-between border-b border-border bg-[#F1F5F9] px-4 py-3">
            <span className="text-xs font-bold text-[#0F172A]">Notifications</span>
            <div className="flex items-center gap-1.5">
              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={handleMarkAllRead}
                  className="inline-flex items-center gap-1 rounded-lg border border-border bg-white px-2 py-1 text-[10px] font-semibold text-[#18476C] hover:bg-muted"
                >
                  <CheckCheck className="size-3" /> Mark all read
                </button>
              )}
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="rounded-lg p-1 text-muted-foreground hover:bg-slate-200/70 hover:text-foreground"
              >
                <X className="size-4" />
              </button>
            </div>
          </div>

          <div className="max-h-80 overflow-y-auto divide-y divide-border">
            {recent.length === 0 ? (
              <div className="py-8 text-center text-xs text-muted-foreground">{loading ? <LoadingDots label="Loading notifications" size="sm" className="justify-center" /> : error ? "Unable to load notifications. Try Refresh." : "No notifications yet."}</div>
            ) : (
              recent.map((n) => (
                <button
                  key={n.id}
                  type="button"
                  onClick={() => handleNotificationClick(n)}
                  className={cn(
                    "flex w-full items-start gap-3 px-4 py-3 text-left transition-colors hover:bg-[#F8FAFC]",
                    n.unread && "bg-[#E7EEF4]/50"
                  )}
                >
                  <span
                    className={cn(
                      "mt-1.5 size-2 shrink-0 rounded-full",
                      n.unread ? "bg-[#18476C]" : "bg-slate-300"
                    )}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <p className="truncate text-xs font-bold text-[#0F172A]">{n.title}</p>
                      <span className="shrink-0 text-[10px] text-muted-foreground">{n.when}</span>
                    </div>
                    <p className="mt-0.5 line-clamp-2 text-xs text-muted-foreground">{n.body}</p>
                  </div>
                  <ChevronRight className="mt-1 size-3.5 shrink-0 text-muted-foreground" />
                </button>
              ))
            )}
          </div>

          <div className="border-t border-border bg-[#F8FAFC] px-4 py-2.5 text-center">
            <Link
              to="/notifications"
              onClick={() => setOpen(false)}
              className="text-xs font-bold text-[#18476C] hover:underline"
            >
              View all notifications
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}

function AppShell({
  title,
  actions,
  dashboardAttendance,
  dashboardDate,
  attendanceHeader,
  children
}) {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const { user, setUser, logout } = useAuth();
  const [profileOpen, setProfileOpen] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [refreshError, setRefreshError] = useState("");
  const location = useLocation();
  const topInitials = (user?.name ?? "?")
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0])
    .join("")
    .toUpperCase() || "?";
  const navigate = useNavigate();

  useEffect(() => {
    const closeOnEscape = (event) => {
      if (event.key === "Escape") setMobileOpen(false);
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, []);

  async function refreshWorkspace() {
    const token = getToken();
    setRefreshing(true);
    setRefreshError("");
    invalidate();
    try {
      const result = await api.get("/auth/me");
      if (getToken() === token && result.data?.user) {
        setUser(result.data.user);
        setSession(null, result.data.user);
      }
    } catch {
      setRefreshError("Could not refresh the profile. Try again.");
    } finally { setRefreshing(false); }
  }

  async function signOut() {
    await logout();
    navigate("/login", { replace: true });
  }

  const isAdmin = String(user?.role ?? "").toUpperCase() === "ADMIN";
  const isSalesPerson = String(user?.role ?? "").toUpperCase() === "SALES_PERSON";
  const salesDashboard = isSalesPerson && location.pathname === "/" && !!dashboardAttendance;

  const salesAttendance = isSalesPerson && location.pathname === "/attendance" && !!attendanceHeader;

  return (
    <div className={cn("flex min-h-screen bg-background", isAdmin && "admin-workspace", isSalesPerson && "sales-workspace")}>
      <Rail
        onProfile={() => { setMobileOpen(false); setProfileOpen(true); }}
        collapsed={collapsed}
        onToggle={() => setCollapsed((c) => !c)}
        mobileOpen={mobileOpen}
        onClose={() => setMobileOpen(false)}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <header className={(isAdmin || isSalesPerson) ? "admin-page-header" : "sticky top-0 z-20 border-b border-border bg-card/95 backdrop-blur-xl"}>
          <div className={(isAdmin || isSalesPerson) ? "admin-heading-row" : "flex items-center gap-3 px-5 py-3.5 lg:px-8"}>
            <button
              type="button"
              onClick={() => { setCollapsed(false); setMobileOpen(true); }}
              aria-label="Open navigation"
              className="grid size-10 shrink-0 place-items-center rounded-xl border border-border bg-card text-muted-foreground transition-colors hover:text-foreground lg:hidden"
            >
              <Menu className="size-5" />
            </button>
            <button
              type="button"
              onClick={() => setCollapsed((c) => !c)}
              aria-label={collapsed ? "Expand navigation" : "Collapse navigation"}
              className="hidden size-10 shrink-0 place-items-center rounded-xl border border-border bg-card text-muted-foreground transition-colors hover:text-foreground lg:grid"
            >
              {collapsed ? <PanelLeftOpen className="size-5" /> : <PanelLeftClose className="size-5" />}
            </button>

            <div className={salesDashboard ? "min-w-0" : "contents"}>
            <h1 className="min-w-0 truncate font-display text-xl font-extrabold text-[#0F172A] lg:text-2xl">
              {isSalesPerson ? (location.pathname === "/attendance" ? "Attendance" : location.pathname === "/leave" ? "Leave" : navItems.find(item => item.to === location.pathname)?.label ?? title) : title}
            </h1>
            {salesDashboard && <p className="sales-dashboard-date">{dashboardDate}</p>}
            </div>

            <div className="ml-auto flex shrink-0 items-center gap-2">
              {location.pathname === "/" && (
                <button
                  aria-label="New lead"
                  onClick={() => navigate("/leads?new=1")}
                  className="brand-surface inline-flex h-10 items-center gap-2 rounded-xl px-4 text-sm font-semibold text-primary-foreground shadow-float"
                >
                  <Plus className="size-4" />
                  <span className="hidden sm:inline">New lead</span>
                </button>
              )}
              {(salesDashboard || salesAttendance) && <div className="sales-dashboard-attendance">{salesDashboard ? dashboardAttendance : attendanceHeader}</div>}
              {(isAdmin || isSalesPerson) ? <div className="account-controls" role="group" aria-label="Account controls">
                {!salesDashboard && !salesAttendance && <button type="button" aria-label="Refresh workspace" title="Refresh workspace" onClick={refreshWorkspace} disabled={refreshing}>
                  <RefreshCw size={15} className={refreshing ? "animate-spin" : ""}/><span>Refresh</span>
                </button>}
                <HeaderNotificationBell />
                <button type="button" aria-label="My profile" title="My profile" aria-haspopup="dialog" onClick={() => setProfileOpen(true)}>
                  <ProfilePortrait user={user} className="size-7" />
                  <div className="hidden sm:flex flex-col items-start leading-tight">
                    <span className="max-w-[140px] truncate">{user?.name || (isAdmin ? "Admin" : "Salesperson")}</span>
                    <span className="text-[10px] text-slate-500">{isAdmin ? "Administrator" : "Salesperson"}</span>
                  </div>
                  <ChevronDown size={13} />
                </button>
                <button type="button" aria-label="Sign out" title="Sign out" onClick={signOut}><LogOut size={15}/><span>Sign out</span></button>
              </div> : <><HeaderNotificationBell />
              <Link to="/profile" aria-label="My profile" className={isSalesPerson ? "sales-account" : undefined}>
                <Avatar initials={topInitials} className="size-10" />
                {isSalesPerson && <span className="sales-account-name"><strong>{user?.name}</strong><small>Salesperson</small></span>}
              </Link></> }
            </div>
          </div>
          {(isAdmin || isSalesPerson) && refreshError && !profileOpen && <p role="alert" className="mt-2 text-sm text-destructive">{refreshError}</p>}
          {(isAdmin || isSalesPerson) && actions && <div className={cn("admin-page-actions",salesDashboard && "sales-dashboard-actions")}>
            {salesDashboard ? <><div className="sales-dashboard-filters">{actions}</div><button type="button" className="attendance-button sales-dashboard-refresh" aria-label="Refresh workspace" title="Refresh workspace" onClick={refreshWorkspace} disabled={refreshing}><RefreshCw size={16} className={refreshing?"animate-spin":""}/> Refresh</button></> : actions}
          </div>}
        </header>

        <div className={(isAdmin || isSalesPerson) ? "admin-page-content" : "px-5 py-5 lg:px-8 lg:py-6"}>
          {!isAdmin && !isSalesPerson && actions && (
            <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
              {actions}
            </div>
          )}

          <div key={location.pathname} className="qiro-page-enter space-y-6">
            <LocationConsentBanner />
            <OverdueReminder />
            {children}
          </div>
        </div>
      </div>
      {(isAdmin || isSalesPerson) && profileOpen && <ProfileDrawer user={user} fields={buildFields(user, titleCase(user.role))}
        refreshing={refreshing} refreshError={refreshError} onRefresh={refreshWorkspace}
        onClose={() => setProfileOpen(false)} onSignOut={signOut} />}
    </div>
  );
}

function GhostButton({ children, className, ...rest }) {
  return (
    <button
      {...rest}
      className={cn(
        "inline-flex h-10 items-center gap-2 rounded-xl border border-border bg-card px-4 text-sm font-semibold text-foreground transition-colors hover:bg-muted",
        className
      )}
    >
      {children}
    </button>
  );
}

function TableShell({ children }) {
  return (
    <div className="panel overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[720px] text-sm">{children}</table>
      </div>
    </div>
  );
}

function Th({ children, className }) {
  return (
    <th
      className={cn(
        "border-b border-border bg-muted/80 px-5 py-3 text-left text-[11px] font-bold uppercase tracking-[0.12em] text-muted-foreground",
        className
      )}
    >
      {children}
    </th>
  );
}

function Td({ children, className, ...props }) {
  return <td className={cn("border-b border-border px-5 py-3.5 align-middle", className)} {...props}>{children}</td>;
}

export {
  AppShell,
  GhostButton,
  TableShell,
  Td,
  Th
};
