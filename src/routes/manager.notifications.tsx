import { createFileRoute, Link } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { ManagerShell } from "@/components/layout/ManagerShell";
import { shouldUseBackendApi } from "@/services/api";
import { realtimeService } from "@/services/realtime-service";
import { managerNotificationsService } from "@/services/manager-notifications-service";
import {
  notificationsService,
  type BackendInAppNotification,
} from "@/services/admin-notifications-service";
import { paginateItems } from "@/lib/pagination";
import { PaginationControls } from "@/components/common/PaginationControls";
import { privateHead } from "@/lib/seo";
export const Route = createFileRoute("/manager/notifications")({
  head: () =>
    privateHead("Manager — Notifications | House of Munch", "Manager shift notifications feed."),
  component: ManagerPage,
});

interface ManagerNotificationView {
  id: string;
  title: string;
  description: string;
  actionable: boolean;
  read: boolean;
}

function mapBackendNotif(n: BackendInAppNotification): ManagerNotificationView {
  return {
    id: n.id,
    title: n.title,
    description: n.description,
    actionable: n.actionable,
    read: n.read,
  };
}

function ManagerPage() {
  const apiMode = shouldUseBackendApi();
  const [notifications, setNotifications] = useState<ManagerNotificationView[]>(() =>
    apiMode
      ? []
      : managerNotificationsService.list().map((n) => ({
          id: n.id,
          title: n.title,
          description: n.description,
          actionable: n.actionable,
          read: false,
        })),
  );
  const [filter, setFilter] = useState<"all" | "actionable" | "unread">("all");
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
      setNotifications(res.items.map(mapBackendNotif));
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : "Could not load shift notifications.");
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
        setNotifications((prev) =>
          prev.some((existing) => existing.id === mapped.id) ? prev : [mapped, ...prev],
        );
      },
    });
  }, [apiMode]);

  async function toggleRead(id: string) {
    if (!apiMode) return;
    const target = notifications.find((n) => n.id === id);
    if (!target || busy) return;
    setBusy(true);
    try {
      const res = await notificationsService.markRead(id, !target.read);
      if (res?.notification) {
        setNotifications((prev) =>
          prev.map((item) => (item.id === id ? mapBackendNotif(res.notification) : item)),
        );
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not update notification status.");
    } finally {
      setBusy(false);
    }
  }

  async function markAllRead() {
    if (!apiMode || busy) return;
    setBusy(true);
    try {
      await notificationsService.markAllRead();
      setNotifications((prev) => prev.map((item) => ({ ...item, read: true })));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not mark notifications read.");
    } finally {
      setBusy(false);
    }
  }

  const visible = notifications.filter((n) =>
    filter === "all" ? true : filter === "actionable" ? n.actionable : !n.read,
  );
  const paginated = paginateItems(visible, page, pageSize);
  const tabs: ReadonlyArray<"all" | "actionable" | "unread"> = apiMode
    ? ["all", "actionable", "unread"]
    : ["all", "actionable"];

  return (
    <ManagerShell active="notifications">
      <header className="bg-light-surface-lowest border-b border-light-outline-variant px-gutter-lg py-gutter-md flex flex-wrap items-center justify-between gap-gutter-md">
        <h1 className="font-headline text-headline-md">Shift Notifications</h1>
        <span className="px-gutter-md py-gutter-xs rounded-full bg-light-secondary-container text-light-on-secondary-container font-label text-label-sm">
          Staff Manager
        </span>
      </header>
      <main className="p-gutter-lg max-w-4xl flex flex-col gap-gutter-md">
        <div className="flex flex-wrap items-center gap-gutter-sm">
          {tabs.map((tab) => (
            <button
              key={tab}
              type="button"
              aria-pressed={filter === tab}
              onClick={() => {
                setFilter(tab);
                setPage(1);
              }}
              className={`min-h-11 px-gutter-md py-1.5 rounded-full font-label text-label-sm ${filter === tab ? "bg-primary-red text-light-on-primary" : "bg-light-surface-lowest border border-light-outline-variant text-light-on-surface"}`}
            >
              {tab === "all"
                ? `All (${notifications.length})`
                : tab === "actionable"
                  ? "Action Required"
                  : `Unread (${notifications.filter((n) => !n.read).length})`}
            </button>
          ))}
          {apiMode ? (
            <button
              type="button"
              disabled={busy}
              onClick={() => void markAllRead()}
              className="min-h-11 px-gutter-md py-1.5 rounded-full border border-light-outline-variant bg-light-surface-lowest font-label text-label-sm text-light-primary disabled:opacity-60"
            >
              Mark all read
            </button>
          ) : null}
        </div>
        {loadError ? (
          <div
            role="alert"
            className="rounded-xl bg-light-surface-lowest border border-error/30 p-gutter-md flex items-center justify-between gap-gutter-md"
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
        {loading && notifications.length === 0 ? (
          <p role="status" className="font-body text-body-sm text-light-on-surface-variant">
            Loading shift notifications...
          </p>
        ) : paginated.items.length === 0 ? (
          <div
            role="status"
            className="rounded-xl bg-light-surface-lowest p-gutter-xl border border-light-outline-variant text-center font-body text-body-md text-light-on-surface-variant"
          >
            No notifications in this filter.
          </div>
        ) : (
          paginated.items.map((notification) =>
            notification.actionable && !notification.read ? (
              <article
                key={notification.id}
                className="rounded-xl bg-light-primary-container p-gutter-lg flex flex-wrap items-center justify-between gap-gutter-md"
              >
                <div>
                  <h2 className="font-title text-title-md text-light-on-primary-container">
                    {notification.title}
                  </h2>
                  <p className="font-body text-body-sm text-light-on-primary-container">
                    {notification.description}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-gutter-sm">
                  <Link
                    to="/manager/orders"
                    onClick={() => {
                      if (apiMode) void notificationsService.markRead(notification.id, true);
                    }}
                    className="min-h-11 inline-flex items-center px-gutter-md py-gutter-xs rounded-full bg-primary-red text-light-on-primary font-label text-label-sm"
                  >
                    Open Queue
                  </Link>
                  {apiMode ? (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void toggleRead(notification.id)}
                      className="min-h-11 px-gutter-md py-gutter-xs rounded-full border border-light-outline-variant bg-light-surface-lowest font-label text-label-sm text-light-on-surface disabled:opacity-60"
                    >
                      Mark read
                    </button>
                  ) : null}
                </div>
              </article>
            ) : (
              <article
                key={notification.id}
                className="rounded-xl bg-light-surface-lowest p-gutter-lg border border-light-outline-variant flex flex-wrap items-center justify-between gap-gutter-md"
              >
                <div>
                  <h2 className="font-title text-title-md">{notification.title}</h2>
                  <p className="font-body text-body-sm text-light-on-surface-variant">
                    {notification.description}
                  </p>
                </div>
                {apiMode ? (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void toggleRead(notification.id)}
                    className="min-h-11 px-gutter-md py-gutter-xs rounded-full border border-light-outline-variant font-label text-label-sm text-light-primary disabled:opacity-60"
                  >
                    {notification.read ? "Mark unread" : "Mark read"}
                  </button>
                ) : null}
              </article>
            ),
          )
        )}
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
      </main>
    </ManagerShell>
  );
}
