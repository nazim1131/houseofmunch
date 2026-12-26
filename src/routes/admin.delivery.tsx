import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { AdminShell } from "@/components/layout/AdminShell";
import { OpsButton } from "@/components/admin/OpsControls";
import { shouldUseBackendApi } from "@/services/api";
import { deliveryService, type BackendDeliveryQueueRow } from "@/services/admin-delivery-service";
import { paginateItems } from "@/lib/pagination";
import { PaginationControls } from "@/components/common/PaginationControls";
import { Icon } from "@/components/common/Icon";
import { privateHead } from "@/lib/seo";

export const Route = createFileRoute("/admin/delivery")({
  head: () =>
    privateHead(
      "Admin — Delivery Management | House of Munch",
      "House of Munch owner admin delivery workspace.",
    ),
  component: OpsDeliveryPage,
});

function OpsDeliveryPage() {
  const apiMode = shouldUseBackendApi();
  const [deliveries, setDeliveries] = useState(() => deliveryService.get().deliveries);
  const [liveQueue, setLiveQueue] = useState<BackendDeliveryQueueRow[]>([]);
  const [loading, setLoading] = useState(() => apiMode);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState(() => deliveries[0]?.id ?? "");
  const [partnerInput, setPartnerInput] = useState("");
  const [refInput, setRefInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const loadQueue = useCallback(async () => {
    if (!apiMode) return;
    setLoading(true);
    setLoadError(null);
    try {
      const res = await deliveryService.listQueue({ limit: 100 });
      setLiveQueue(res.items);
      if (res.items[0] && !selectedId) {
        setSelectedId(res.items[0].orderNumber);
        setPartnerInput(res.items[0].manualDispatch.partnerLabel ?? "");
        setRefInput(res.items[0].manualDispatch.trackingReference ?? "");
      }
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : "Could not load delivery queue.");
    } finally {
      setLoading(false);
    }
  }, [apiMode, selectedId]);

  useEffect(() => {
    void loadQueue();
  }, [loadQueue]);

  const rows = apiMode
    ? liveQueue.map((row) => ({
        id: row.orderNumber,
        name: row.customerName,
        address: row.address,
        landmark: row.landmark,
        partner: row.manualDispatch.partnerLabel || "External Partner",
        reference: row.manualDispatch.trackingReference || "Pending ref",
        status: row.manualDispatch.booked ? "Handed to Partner" : "Awaiting Dispatch",
      }))
    : deliveries;

  const selected = rows.find((delivery) => delivery.id === selectedId) ?? rows[0];
  const paginated = paginateItems(rows, page, pageSize);

  async function markPickedUp() {
    if (!selected || busy) return;
    if (!apiMode) {
      setDeliveries((items) =>
        items.map((item) =>
          item.id === selected.id ? { ...item, status: "Handed to Partner" } : item,
        ),
      );
      toast.info("Demo: handoff recorded locally; no delivery partner was contacted.");
      return;
    }
    setBusy(true);
    try {
      await deliveryService.updateManualDispatch(selected.id, {
        booked: true,
        ...(partnerInput.trim() ? { partnerLabel: partnerInput.trim() } : {}),
        ...(refInput.trim() ? { trackingReference: refInput.trim() } : {}),
      });
      toast.success(`Manual dispatch saved for #${selected.id}.`);
      await loadQueue();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not update delivery dispatch.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <AdminShell active="delivery">
      <header className="bg-light-surface-lowest border-b border-light-outline-variant px-gutter-lg py-gutter-md flex items-center justify-between">
        <h1 className="font-headline text-headline-md text-light-on-surface">
          Delivery Management
        </h1>
        <span className="px-gutter-md py-gutter-xs rounded-full bg-light-secondary-container text-light-on-secondary-container font-label text-label-sm">
          External Delivery Dispatch
        </span>
      </header>
      <main className="p-gutter-lg flex flex-col gap-gutter-lg">
        {loadError ? (
          <div
            role="alert"
            className="rounded-xl bg-light-surface-lowest border border-error/30 p-gutter-md flex items-center justify-between gap-gutter-md"
          >
            <span className="font-body text-body-sm text-error">{loadError}</span>
            <button
              type="button"
              onClick={() => void loadQueue()}
              className="px-gutter-md py-gutter-xs rounded-full bg-primary-red text-light-on-primary font-label text-label-sm"
            >
              Retry
            </button>
          </div>
        ) : loading ? (
          <p role="status" className="font-body text-body-sm text-light-on-surface-variant">
            Loading delivery queue...
          </p>
        ) : null}
        <div className="rounded-xl bg-primary-yellow text-light-on-secondary p-gutter-md flex items-center gap-gutter-sm">
          <Icon name="info" className="text-title-lg shrink-0" />
          <p className="font-body text-body-sm">
            All deliveries are arranged via external delivery services. Delivery charges are
            collected directly by the delivery partner from the customer.
          </p>
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg">
          <div className="lg:col-span-7 rounded-xl bg-light-surface-lowest border border-light-outline-variant shadow-sm overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead className="bg-light-surface-container">
                <tr>
                  <th className="px-gutter-lg py-gutter-sm font-label text-label-sm text-light-on-surface-variant">
                    Order ID
                  </th>
                  <th className="px-gutter-lg py-gutter-sm font-label text-label-sm text-light-on-surface-variant">
                    Customer &amp; Address
                  </th>
                  <th className="px-gutter-lg py-gutter-sm font-label text-label-sm text-light-on-surface-variant">
                    Status
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-light-outline-variant">
                {paginated.items.map((delivery) => (
                  <tr key={delivery.id}>
                    <td className="px-gutter-lg py-gutter-md font-mono text-mono-md">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedId(delivery.id);
                          setPartnerInput(
                            delivery.partner === "External Partner" ? "" : delivery.partner,
                          );
                          setRefInput(
                            delivery.reference === "Pending ref" ? "" : delivery.reference,
                          );
                        }}
                        className="inline-flex items-center min-h-6 hover:underline text-left"
                        aria-label={`Preview delivery ${delivery.id}`}
                      >
                        {delivery.id}
                      </button>
                    </td>
                    <td className="px-gutter-lg py-gutter-md">
                      <p className="font-title text-title-md">{delivery.name}</p>
                      <p className="font-body text-body-sm text-light-on-surface-variant">
                        {delivery.address}
                      </p>
                    </td>
                    <td className="px-gutter-lg py-gutter-md">
                      <span
                        className={`px-gutter-md py-gutter-xs rounded-full font-label text-label-sm ${delivery.status === "Handed to Partner" ? "bg-success text-on-success" : "bg-warning text-on-warning"}`}
                      >
                        {delivery.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="px-gutter-lg pb-gutter-md">
              <PaginationControls
                page={paginated.page}
                pageSize={paginated.pageSize}
                totalItems={paginated.totalItems}
                totalPages={paginated.totalPages}
                startIndex={paginated.startIndex}
                endIndex={paginated.endIndex}
                onPageChange={setPage}
                onPageSizeChange={setPageSize}
                itemLabel="deliveries"
              />
            </div>
          </div>
          <section className="lg:col-span-5 rounded-xl bg-light-surface-lowest p-gutter-lg border border-light-outline-variant shadow-sm flex flex-col gap-gutter-md">
            <h2 className="font-headline text-headline-md text-light-on-surface">
              Pinned Address Preview
            </h2>
            <div className="h-44 rounded-xl bg-light-secondary-container flex flex-col items-center justify-center text-center p-gutter-md">
              <span className="w-10 h-10 rounded-full bg-primary-red text-light-on-primary flex items-center justify-center mb-gutter-xs">
                <Icon name="location_on" className="text-title-lg" />
              </span>
              <p className="font-title text-title-md text-light-on-secondary-container">
                {selected?.address}
              </p>
              <p className="font-body text-body-sm text-light-on-secondary-container">
                Landmark: {selected?.landmark}
              </p>
            </div>
            <p className="font-body text-body-sm text-light-on-surface-variant">
              External Partner: {selected?.partner ?? "—"} • Ref {selected?.reference ?? "—"}
            </p>
            {apiMode && selected ? (
              <div className="flex flex-col gap-gutter-xs">
                <input
                  type="text"
                  placeholder="Delivery Partner (e.g. Uber Direct / Porter)"
                  value={partnerInput}
                  onChange={(e) => setPartnerInput(e.target.value)}
                  className="rounded-md border border-light-outline-variant px-gutter-md py-gutter-xs font-body text-body-sm"
                />
                <input
                  type="text"
                  placeholder="Tracking Reference"
                  value={refInput}
                  onChange={(e) => setRefInput(e.target.value)}
                  className="rounded-md border border-light-outline-variant px-gutter-md py-gutter-xs font-body text-body-sm"
                />
              </div>
            ) : null}
            <OpsButton
              disabled={!selected || busy || (!apiMode && selected.status === "Handed to Partner")}
              onClick={() => void markPickedUp()}
            >
              {busy ? "Saving Dispatch..." : "Mark Handed to Partner"}
            </OpsButton>
          </section>
        </div>
      </main>
    </AdminShell>
  );
}
