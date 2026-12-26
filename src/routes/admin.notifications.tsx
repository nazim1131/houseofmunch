import { createFileRoute, Link } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { AdminShell } from "@/components/layout/AdminShell";
import { OpsButton } from "@/components/admin/OpsControls";
import { shouldUseBackendApi } from "@/services/api";
import { realtimeService } from "@/services/realtime-service";
import {
  notificationsService,
  type BackendInAppNotification,
} from "@/services/admin-notifications-service";
import { paginateItems } from "@/lib/pagination";
import { PaginationControls } from "@/components/common/PaginationControls";
import { Icon } from "@/components/common/Icon";
import { privateHead } from "@/lib/seo";

export const Route = createFileRoute("/admin/notifications")({
  head: () =>
    privateHead(
      "Admin — Notifications | House of Munch",
      "House of Munch owner admin notifications workspace.",
    ),
  component: OpsNotificationsPage,
});

interface NotificationViewItem {
  id: string;
  title: string;
  text: string;
  category: string;
  read: boolean;
}

function mapBackendNotif(n: BackendInAppNotification): NotificationViewItem {
  return {
    id: n.id,
    title: n.title,
    text: n.description,
    category: n.category === "Kitchen" ? "Orders" : n.category,
    read: n.read,
  };
}

function OpsNotificationsPage() {
  const apiMode = shouldUseBackendApi();
  const [initial] = useState(() => notificationsService.get());
  const [items, setItems] = useState<NotificationViewItem[]>(initial.notifications);
  const [filter, setFilter] = useState("All");
  const [enabled, setEnabled] = useState(initial.enabled);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(5);
  const [loading, setLoading] = useState(() => apiMode);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const loadNotifications = useCallback(async () => {
    if (!apiMode) return;
    setLoading(true);
    setLoadError(null);
    try {
      const res = await notificationsService.list({ limit: 100 });
      setItems(res.items.map(mapBackendNotif));
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : "Could not load notifications.");
    } finally {
      setLoading(false);
    }
  }, [apiMode]);

  useEffect(() => {
    void loadNotifications();
  }, [loadNotifications]);

  useEffect(() => {
    if (!apiMode) return;
    return realtimeService.subscribe({
      onNotificationNew: (incoming) => {
        const mapped = mapBackendNotif(incoming);
        setItems((prev) =>
          prev.some((existing) => existing.id === mapped.id) ? prev : [mapped, ...prev],
        );
      },
    });
  }, [apiMode]);

  const visible = items.filter((item) =>
    filter === "All" ? true : filter === "Unread" ? !item.read : item.category === filter,
  );
  const paginated = paginateItems(visible, page, pageSize);

  async function toggleRead(id: string) {
    if (!apiMode) {
      setItems((values) =>
        values.map((value) => (value.id === id ? { ...value, read: !value.read } : value)),
      );
      return;
    }
    const target = items.find((value) => value.id === id);
    if (!target || busy) return;
    setBusy(true);
    try {
      const res = await notificationsService.markRead(id, !target.read);
      if (res?.notification) {
        setItems((values) =>
          values.map((value) => (value.id === id ? mapBackendNotif(res.notification) : value)),
        );
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not update notification status.");
    } finally {
      setBusy(false);
    }
  }

  async function markExplicitRead(id: string) {
    if (!apiMode) {
      setItems((values) => values.map((v) => (v.id === id ? { ...v, read: true } : v)));
      return;
    }
    try {
      await notificationsService.markRead(id, true);
      setItems((values) => values.map((v) => (v.id === id ? { ...v, read: true } : v)));
    } catch {
      // Non-blocking on navigation
    }
  }

  async function markAllRead() {
    if (!apiMode) {
      setItems((values) => values.map((value) => ({ ...value, read: true })));
      return;
    }
    if (busy) return;
    setBusy(true);
    try {
      await notificationsService.markAllRead();
      setItems((values) => values.map((value) => ({ ...value, read: true })));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not mark all notifications as read.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <AdminShell active="notifications">
      <header className="bg-light-surface-lowest border-b border-light-outline-variant px-gutter-lg py-gutter-md flex items-center justify-between">
        <h1 className="font-headline text-headline-md text-light-on-surface">Notifications</h1>
      </header>
      <main className="p-gutter-lg max-w-4xl">
        <div className="mb-gutter-md flex flex-wrap items-center gap-gutter-sm">
          <select
            aria-label="Notification filter"
            value={filter}
            onChange={(e) => {
              setFilter(e.target.value);
              setPage(1);
            }}
            className="rounded-md border border-light-outline-variant"
          >
            {initial.filters.map((value) => (
              <option key={value}>{value}</option>
            ))}
          </select>
          <OpsButton onClick={() => void markAllRead()} disabled={busy}>
            Mark all read
          </OpsButton>
          {!apiMode ? (
            <label className="font-label text-label-sm flex gap-gutter-xs items-center">
              <input
                type="checkbox"
                checked={enabled}
                onChange={(e) => {
                  setEnabled(e.target.checked);
                  toast.info(
                    "Preference updated in this browser session. Persistence requires the backend API.",
                  );
                }}
                className="rounded-sm text-success focus:ring-success"
              />
              Notification alerts (session only)
            </label>
          ) : null}
          <span role="status" className="font-body text-body-sm">
            {items.filter((item) => !item.read).length} unread
          </span>
        </div>
        {loadError ? (
          <div
            role="alert"
            className="mb-gutter-md rounded-xl bg-light-surface-lowest border border-error/30 p-gutter-md flex items-center justify-between gap-gutter-md"
          >
            <span className="font-body text-body-sm text-error">{loadError}</span>
            <button
              type="button"
              onClick={() => void loadNotifications()}
              className="px-gutter-md py-gutter-xs rounded-full bg-primary-red text-light-on-primary font-label text-label-sm"
            >
              Retry
            </button>
          </div>
        ) : null}
        {loading && items.length === 0 ? (
          <p role="status" className="font-body text-body-sm text-light-on-surface-variant">
            Loading notifications...
          </p>
        ) : visible.length === 0 ? (
          <div
            id="notif-empty"
            role="status"
            className="rounded-2xl bg-light-surface-lowest p-section-lg text-center border border-light-outline-variant"
          >
            <Icon
              name="notifications_off"
              className="text-display-md text-light-on-surface-variant"
            />
            <h2 className="font-headline text-headline-md mt-gutter-sm">You're All Caught Up</h2>
            <p className="font-body text-body-md text-light-on-surface-variant">
              No unread kitchen, order, or system notifications right now.
            </p>
          </div>
        ) : (
          <div id="notif-list" className="flex flex-col gap-gutter-md">
            {paginated.items.map((item) => (
              <article
                key={item.id}
                className={`rounded-xl ${!item.read && item.category === "Orders" ? "bg-light-primary-container" : "bg-light-surface-lowest border border-light-outline-variant"} p-gutter-lg flex items-center justify-between flex-wrap gap-gutter-md`}
              >
                <div className="flex items-center gap-gutter-md">
                  {item.category === "Orders" && (
                    <span className="w-10 h-10 rounded-full bg-primary-red text-light-on-primary flex items-center justify-center shrink-0">
                      <Icon name="notifications_active" className="text-title-lg" />
                    </span>
                  )}
                  <div>
                    <h2 className="font-title text-title-md text-light-on-surface">{item.title}</h2>
                    <p className="font-body text-body-sm text-light-on-surface-variant">
                      {item.text}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-gutter-md">
                  <span
                    className={`font-label text-label-sm ${item.category === "System" ? "text-error" : "text-light-on-surface-variant"}`}
                  >
                    {item.category}
                  </span>
                  {item.category === "Orders" && (
                    <Link
                      to="/admin/orders"
                      onClick={() => void markExplicitRead(item.id)}
                      className="min-h-11 inline-flex items-center px-gutter-md py-gutter-xs rounded-full bg-primary-red text-light-on-primary font-label text-label-sm"
                    >
                      Review
                    </Link>
                  )}
                  <button
                    type="button"
                    disabled={busy}
                    className="min-h-11 px-gutter-sm inline-flex items-center rounded-md font-label text-label-sm text-light-primary hover:bg-light-surface-container disabled:opacity-60"
                    onClick={() => void toggleRead(item.id)}
                  >
                    {item.read ? "Mark unread" : "Mark read"}
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
        <div className="mt-gutter-md">
          <PaginationControls
            page={paginated.page}
            pageSize={paginated.pageSize}
            totalItems={paginated.totalItems}
            totalPages={paginated.totalPages}
            startIndex={paginated.startIndex}
            endIndex={paginated.endIndex}
            onPageChange={setPage}
            onPageSizeChange={setPageSize}
            itemLabel="notifications"
          />
        </div>
      </main>
    </AdminShell>
  );
}
