import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Bell, CheckCheck, ChevronRight } from "lucide-react";
import { AppShell, GhostButton } from "../components/crm/AppShell";
import { Chip, LoadingDots, Panel } from "../components/crm/ui-bits";
import { FilterPills, RowMenu } from "../components/crm/form";
import { crud, invalidate, useNotifications } from "../lib/crm-store";
import { useAuth } from "../lib/auth";
import { resolveNotificationRoute } from "../lib/notificationRouting";

const pills = ["All", "Unread", "Read"];

export default function Notifications() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { data: notifications, loading, error } = useNotifications();
  const [pill, setPill] = useState("All");
  const [busy, setBusy] = useState(false);

  const unread = notifications.filter((n) => n.unread).length;
  const rows = notifications.filter((n) =>
    pill === "All" ? true : pill === "Unread" ? n.unread : !n.unread
  );

  const markAll = async () => {
    setBusy(true);
    try {
      await crud.notifications.markAllRead();
    } finally {
      setBusy(false);
    }
  };

  const openNotification = (n) => {
    if (n.unread) {
      crud.notifications.markRead(n.id).catch(() => {});
    }
    invalidate();
    navigate(resolveNotificationRoute(n, user?.role));
  };

  return (
    <AppShell
      title="Notifications"
      actions={
        <GhostButton onClick={markAll} disabled={busy || unread === 0}>
          {busy ? <LoadingDots label="" size="sm" /> : <CheckCheck className="size-4" />} Mark all read
        </GhostButton>
      }
    >
      <FilterPills options={pills} value={pill} onChange={setPill} />

      <Panel bodyClassName="p-0">
        {rows.length === 0 ? (
          <div className="py-10 text-center text-sm text-muted-foreground">
            {loading ? <LoadingDots label="Loading notifications" className="justify-center" /> : error ? "Unable to load notifications. Try Refresh." : "Nothing here right now."}
          </div>
        ) : (
          <ul className="divide-y divide-border">
            {rows.map((n) => (
              <li
                key={n.id}
                onClick={() => openNotification(n)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    openNotification(n);
                  }
                }}
                role="button"
                tabIndex={0}
                className={`flex cursor-pointer items-start gap-4 px-5 py-4 transition-colors hover:bg-[#F8FAFC] ${
                  n.unread ? "bg-primary-soft/50" : ""
                }`}
              >
                <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-accent text-accent-foreground">
                  <Bell className="size-4" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-sm font-bold text-[#0F172A]">{n.title}</p>
                    {n.unread ? <Chip tone="primary">New</Chip> : null}
                    <span className="ml-auto text-[11px] text-muted-foreground">{n.when}</span>
                    <div onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
                      <RowMenu
                        items={[
                          n.unread
                            ? { label: "Mark as read", onSelect: () => crud.notifications.markRead(n.id) }
                            : null,
                          { label: "Open", onSelect: () => openNotification(n) },
                          { label: "Delete", danger: true, onSelect: () => crud.notifications.remove(n.id) }
                        ]}
                      />
                    </div>
                  </div>
                  <p className="mt-1 text-sm text-muted-foreground">{n.body}</p>
                </div>
                <ChevronRight className="mt-2 size-4 shrink-0 text-muted-foreground" />
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </AppShell>
  );
}
