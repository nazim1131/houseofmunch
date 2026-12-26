import { createFileRoute, Link } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import { ManagerShell } from "@/components/layout/ManagerShell";
import { apiClient, shouldUseBackendApi } from "@/services/api";
import { authService } from "@/services/auth-service";
import { mapBackendOrder, type BackendOrderView } from "@/services/backend-mappers";
import { realtimeService } from "@/services/realtime-service";
import { orderActions, useOrders, statusCounts } from "@/stores/orders-store";
import { Icon } from "@/components/common/Icon";
import { privateHead } from "@/lib/seo";

interface BackendManagerDashboardView {
  store: { storeOpen: boolean; businessName: string };
  queueSummary: {
    pendingAcceptanceCount?: number;
    confirmedCount: number;
    preparingCount: number;
    readyCount: number;
    completedCount: number;
    activeKitchenCount: number;
  };
  menuSummary: {
    availableProducts: number;
    unavailableProducts: number;
  };
  activeOrders: BackendOrderView[];
}

export const Route = createFileRoute("/manager/dashboard")({
  head: () =>
    privateHead(
      "Manager — Dashboard | House of Munch",
      "Manager dashboard for authorized shift operations.",
    ),
  component: ManagerPage,
});
function ManagerPage() {
  const apiMode = shouldUseBackendApi();
  const authState = authService.useAuthState();
  const session =
    authState.session?.role === "manager" ? authState.session : authService.getSession("manager");
  const counts = statusCounts(useOrders());
  const [live, setLive] = useState<BackendManagerDashboardView | null>(null);
  const [loading, setLoading] = useState(() => apiMode);
  const [error, setError] = useState<string | null>(null);

  const loadDashboard = useCallback(async () => {
    if (!apiMode) return;
    setLoading(true);
    setError(null);
    try {
      const view = await apiClient.get<BackendManagerDashboardView>("/manager/dashboard");
      setLive(view);
      orderActions.setOrders(view.activeOrders.map(mapBackendOrder));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load manager dashboard.");
    } finally {
      setLoading(false);
    }
  }, [apiMode]);

  useEffect(() => {
    if (!apiMode) return;
    void loadDashboard();
    return realtimeService.subscribe({
      onKitchenUpdate: () => {
        void loadDashboard();
      },
      onOrderEvent: () => {
        void loadDashboard();
      },
      onSyncOrders: () => {
        void loadDashboard();
      },
    });
  }, [apiMode, loadDashboard]);

  const queueCounts = live
    ? {
        incoming:
          (live.queueSummary.pendingAcceptanceCount ?? 0) + live.queueSummary.confirmedCount,
        preparing: live.queueSummary.preparingCount,
        ready: live.queueSummary.readyCount,
        completed: live.queueSummary.completedCount,
      }
    : {
        incoming: counts["New"],
        preparing: counts["Preparing"],
        ready: counts["Ready for Pickup"],
        completed: counts["Completed"],
      };

  return (
    <ManagerShell active="dashboard">
      <header className="bg-light-surface-lowest border-b border-light-outline-variant px-gutter-lg py-gutter-md flex flex-wrap items-center justify-between gap-gutter-sm">
        <div className="flex flex-wrap items-center gap-gutter-sm">
          <h1 className="font-headline text-headline-md text-light-on-surface">
            Shift Manager Dashboard
          </h1>
          <span className="px-gutter-md py-gutter-xs rounded-full bg-light-secondary-container text-light-on-secondary-container font-label text-label-sm whitespace-nowrap">
            Authorized Staff Access
          </span>
        </div>
        <Link
          to="/manager/orders"
          className="inline-flex items-center min-h-11 px-gutter-lg py-gutter-xs rounded-full bg-primary-red text-light-on-primary font-label text-label-sm whitespace-nowrap"
        >
          Open Order Queue
        </Link>
      </header>
      <main className="p-gutter-lg flex flex-col gap-gutter-lg">
        <div className="rounded-xl bg-light-secondary-container text-light-on-secondary-container p-gutter-md flex items-center gap-gutter-sm">
          <Icon name="shield" className="text-title-lg shrink-0" />
          <p className="font-body text-body-sm">
            Signed in as{" "}
            <strong>
              Store Manager ({apiMode ? (session?.name ?? "Authorized Staff") : "Rohan Verma"})
            </strong>
            . Revenue reports, payment settlements, and team security are restricted to the Owner
            account.
          </p>
        </div>
        {error ? (
          <div
            role="alert"
            className="rounded-xl bg-light-surface-lowest border border-error/30 p-gutter-md flex items-center justify-between gap-gutter-md"
          >
            <span className="font-body text-body-sm text-error">{error}</span>
            <button
              type="button"
              onClick={() => void loadDashboard()}
              className="px-gutter-md py-gutter-xs rounded-full bg-primary-red text-light-on-primary font-label text-label-sm"
            >
              Retry
            </button>
          </div>
        ) : loading && !live ? (
          <p role="status" className="font-body text-body-sm text-light-on-surface-variant">
            Loading kitchen queue summary...
          </p>
        ) : null}
        <section className="grid grid-cols-2 lg:grid-cols-4 gap-gutter-md">
          <article className="rounded-xl bg-light-surface-lowest p-gutter-lg border border-light-outline-variant">
            <span className="font-label text-label-sm text-light-on-surface-variant">
              {apiMode ? "Awaiting Prep Queue" : "New Orders"}
            </span>
            <p className="font-headline text-headline-md text-error tabular-nums mt-gutter-xs">
              {queueCounts.incoming}
            </p>
          </article>
          <article className="rounded-xl bg-light-surface-lowest p-gutter-lg border border-light-outline-variant">
            <span className="font-label text-label-sm text-light-on-surface-variant">
              Preparing Now
            </span>
            <p className="font-headline text-headline-md text-light-on-surface tabular-nums mt-gutter-xs">
              {queueCounts.preparing}
            </p>
          </article>
          <article className="rounded-xl bg-light-surface-lowest p-gutter-lg border border-light-outline-variant">
            <span className="font-label text-label-sm text-light-on-surface-variant">
              Ready for Pickup
            </span>
            <p className="font-headline text-headline-md text-success tabular-nums mt-gutter-xs">
              {queueCounts.ready}
            </p>
          </article>
          <article className="rounded-xl bg-light-surface-lowest p-gutter-lg border border-light-outline-variant">
            <span className="font-label text-label-sm text-light-on-surface-variant">
              Completed Shift
            </span>
            <p className="font-headline text-headline-md text-light-on-surface tabular-nums mt-gutter-xs">
              {queueCounts.completed}
            </p>
          </article>
        </section>
      </main>
    </ManagerShell>
  );
}
