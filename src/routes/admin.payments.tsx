import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { AdminShell } from "@/components/layout/AdminShell";
import { OpsDialog, OpsButton, OpsField, OpsError } from "@/components/admin/OpsControls";
import { shouldUseBackendApi } from "@/services/api";
import { paymentsService, type BackendPaymentLedgerRow } from "@/services/admin-payments-service";
import { formatMoney } from "@/lib/pricing";
import { paginateItems } from "@/lib/pagination";
import { PaginationControls } from "@/components/common/PaginationControls";
import { privateHead } from "@/lib/seo";

export const Route = createFileRoute("/admin/payments")({
  head: () =>
    privateHead(
      "Admin — Payments Management | House of Munch",
      "House of Munch owner admin payments workspace.",
    ),
  component: OpsPaymentsPage,
});

function mapBackendPaymentLabel(status: string): string {
  switch (status.toUpperCase()) {
    case "PAID":
      return "Successful";
    case "FAILED":
      return "Failed";
    case "REFUND_PENDING":
      return "Refund Pending";
    case "REFUNDED":
      return "Refunded";
    default:
      return "Pending";
  }
}

function OpsPaymentsPage() {
  const apiMode = shouldUseBackendApi();
  const [initial] = useState(() => paymentsService.get());
  const [payments, setPayments] = useState(initial.payments);
  const [liveRows, setLiveRows] = useState<BackendPaymentLedgerRow[]>([]);
  const [liveSummary, setLiveSummary] = useState<{
    paidRevenue: number;
    paidOrdersCount: number;
    failedPaymentsCount: number;
  } | null>(null);
  const [loading, setLoading] = useState(() => apiMode);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [filter, setFilter] = useState("All payments");
  const [tab, setTab] = useState("Payments");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const [refunding, setRefunding] = useState(false);

  const loadPayments = useCallback(async () => {
    if (!apiMode) return;
    setLoading(true);
    setLoadError(null);
    try {
      const ledger = await paymentsService.listPayments({ limit: 100 });
      setLiveRows(ledger.items);
      setLiveSummary({
        paidRevenue: ledger.summary.paidRevenue,
        paidOrdersCount: ledger.summary.paidOrdersCount,
        failedPaymentsCount: ledger.summary.failedPaymentsCount,
      });
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : "Could not load payments ledger.");
    } finally {
      setLoading(false);
    }
  }, [apiMode]);

  useEffect(() => {
    void loadPayments();
  }, [loadPayments]);

  const rows = apiMode
    ? liveRows.map((row) => ({
        id: row.orderNumber,
        orderId: row.orderId,
        customer: row.customerName,
        method: row.paymentMethod || "Razorpay",
        amount: formatMoney(row.total),
        numericAmount: row.total,
        date: row.createdAt ? new Date(row.createdAt).toLocaleDateString("en-IN") : "—",
        status: mapBackendPaymentLabel(row.paymentStatus),
        rawOrderStatus: row.orderStatus,
        razorpayPaymentId: row.razorpayPaymentId,
        razorpayRefundId: row.razorpayRefundId,
      }))
    : payments.map((p) => {
        const parsed = Number(p.amount.replace(/[^0-9.]/g, ""));
        return {
          ...p,
          orderId: p.id,
          numericAmount: Number.isFinite(parsed) ? parsed : 0,
          rawOrderStatus: "",
          razorpayPaymentId: undefined,
          razorpayRefundId: undefined,
        };
      });

  const selected = rows.find((payment) => payment.id === selectedId);
  const filtered = rows.filter(
    (payment) =>
      (tab !== "Refunds" || payment.status === "Refunded" || payment.status === "Refund Pending") &&
      (filter === "All payments" || payment.status === filter),
  );
  const paginated = paginateItems(filtered, page, pageSize);
  const successfulPayments = rows.filter((p) => p.status === "Successful");
  const failedPaymentsCount = liveSummary
    ? liveSummary.failedPaymentsCount
    : rows.filter((p) => p.status === "Failed").length;
  const settledAmount = liveSummary
    ? liveSummary.paidRevenue
    : successfulPayments.reduce((sum, p) => sum + p.numericAmount, 0);

  async function refund(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected || refunding) return;
    if (reason.trim().length < 5) {
      setError("Enter a refund reason of at least 5 characters.");
      return;
    }
    if (!apiMode) {
      setPayments((items) =>
        items.map((item) => (item.id === selected.id ? { ...item, status: "Refunded" } : item)),
      );
      setSelectedId(null);
      toast.info("Demo refund only — no real funds were moved.");
      return;
    }
    setRefunding(true);
    setError("");
    try {
      await paymentsService.initiateRefund(selected.id, reason);
      setSelectedId(null);
      toast.success(`Refund initiated for #${selected.id}.`);
      await loadPayments();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not initiate Razorpay refund.");
    } finally {
      setRefunding(false);
    }
  }
  return (
    <AdminShell active="payments">
      <header className="bg-light-surface-lowest border-b border-light-outline-variant px-gutter-lg py-gutter-md flex items-center justify-between">
        <h1 className="font-headline text-headline-md text-light-on-surface">
          Payments Management
        </h1>
        <span className="px-gutter-md py-gutter-xs rounded-full bg-primary-yellow text-light-on-secondary font-label text-label-sm">
          Online Payments Only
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
              onClick={() => void loadPayments()}
              className="px-gutter-md py-gutter-xs rounded-full bg-primary-red text-light-on-primary font-label text-label-sm"
            >
              Retry
            </button>
          </div>
        ) : loading ? (
          <p role="status" className="font-body text-body-sm text-light-on-surface-variant">
            Loading payments ledger...
          </p>
        ) : null}
        <section className="grid grid-cols-1 sm:grid-cols-3 gap-gutter-md">
          <article className="rounded-xl bg-light-surface-lowest p-gutter-lg border border-light-outline-variant">
            <span className="font-label text-label-sm text-light-on-surface-variant">
              {apiMode ? "Total Settled Revenue" : "Total Settled (Sample Ledger)"}
            </span>
            <p className="font-headline text-headline-md text-success tabular-nums mt-gutter-xs">
              {formatMoney(settledAmount)}
            </p>
          </article>
          <article className="rounded-xl bg-light-surface-lowest p-gutter-lg border border-light-outline-variant">
            <span className="font-label text-label-sm text-light-on-surface-variant">
              Successful Transactions
            </span>
            <p className="font-headline text-headline-md text-light-on-surface tabular-nums mt-gutter-xs">
              {liveSummary ? liveSummary.paidOrdersCount : successfulPayments.length}
            </p>
          </article>
          <article className="rounded-xl bg-light-surface-lowest p-gutter-lg border border-light-outline-variant">
            <span className="font-label text-label-sm text-light-on-surface-variant">
              Failed Attempts
            </span>
            <p className="font-headline text-headline-md text-error tabular-nums mt-gutter-xs">
              {failedPaymentsCount}
            </p>
          </article>
        </section>
        <div className="flex flex-wrap items-center gap-gutter-sm">
          <select
            aria-label="Payment status"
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
          <OpsButton
            onClick={() => {
              setTab(tab === "Payments" ? "Refunds" : "Payments");
              setPage(1);
            }}
          >
            {tab === "Payments" ? "View Refunds" : "View Payments"}
          </OpsButton>
          <span role="status">
            {tab}: {filtered.length}
          </span>
        </div>
        <div className="rounded-xl bg-light-surface-lowest border border-light-outline-variant shadow-sm overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead className="bg-light-surface-container">
              <tr>
                <th className="px-gutter-lg py-gutter-md font-label text-label-sm text-light-on-surface-variant">
                  Order ID
                </th>
                <th className="px-gutter-lg py-gutter-md font-label text-label-sm text-light-on-surface-variant">
                  Customer
                </th>
                <th className="px-gutter-lg py-gutter-md font-label text-label-sm text-light-on-surface-variant">
                  Method
                </th>
                <th className="px-gutter-lg py-gutter-md font-label text-label-sm text-light-on-surface-variant">
                  Amount
                </th>
                <th className="px-gutter-lg py-gutter-md font-label text-label-sm text-light-on-surface-variant">
                  Date
                </th>
                <th className="px-gutter-lg py-gutter-md font-label text-label-sm text-light-on-surface-variant">
                  Status
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-light-outline-variant">
              {paginated.items.map((payment) => (
                <tr key={payment.id}>
                  <td className="px-gutter-lg py-gutter-md font-mono text-mono-md">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedId(payment.id);
                        setReason("");
                        setError("");
                      }}
                      className="inline-flex items-center min-h-6 hover:underline text-left"
                    >
                      {payment.id}
                    </button>
                  </td>
                  <td className="px-gutter-lg py-gutter-md">{payment.customer}</td>
                  <td className="px-gutter-lg py-gutter-md">{payment.method}</td>
                  <td className="px-gutter-lg py-gutter-md tabular-nums font-bold">
                    {formatMoney(payment.numericAmount)}
                  </td>
                  <td className="px-gutter-lg py-gutter-md text-body-sm text-light-on-surface-variant">
                    {payment.date}
                  </td>
                  <td className="px-gutter-lg py-gutter-md">
                    <span
                      className={`px-gutter-md py-gutter-xs rounded-full font-label text-label-sm ${payment.status === "Failed" ? "bg-error text-on-error" : "bg-success text-on-success"}`}
                    >
                      {payment.status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {filtered.length === 0 && (
            <p role="status" className="p-gutter-lg">
              No matching {tab.toLowerCase()}.
            </p>
          )}
        </div>
        <PaginationControls
          page={paginated.page}
          pageSize={paginated.pageSize}
          totalItems={paginated.totalItems}
          totalPages={paginated.totalPages}
          startIndex={paginated.startIndex}
          endIndex={paginated.endIndex}
          onPageChange={setPage}
          onPageSizeChange={setPageSize}
          itemLabel="payments"
        />
      </main>
      {selected && (
        <OpsDialog title={`Payment ${selected.id}`} onClose={() => setSelectedId(null)}>
          <p>
            {selected.customer} • {formatMoney(selected.numericAmount)} • {selected.status}
          </p>
          <p className="text-light-on-surface-variant">
            {selected.method} • {selected.date}
            {selected.razorpayPaymentId ? ` • ${selected.razorpayPaymentId}` : ""}
          </p>
          {selected.status === "Successful" || selected.status === "Refund Pending" ? (
            <form
              noValidate
              onSubmit={(e) => void refund(e)}
              className="flex flex-col gap-gutter-md"
            >
              <OpsField label="Refund reason" value={reason} onChange={setReason} required />
              <OpsError message={error} />
              <p className="font-body text-body-sm">
                {apiMode
                  ? "Refunds require the order to be cancelled or rejected first before calling Razorpay."
                  : "Demo only — no real payment will be refunded."}
              </p>
              <OpsButton type="submit" disabled={refunding}>
                {apiMode
                  ? refunding
                    ? "Initiating Refund..."
                    : "Initiate Razorpay Refund"
                  : "Confirm Demo Refund"}
              </OpsButton>
            </form>
          ) : (
            <p>
              {selected.status === "Refunded"
                ? `Refund recorded${selected.razorpayRefundId ? ` (${selected.razorpayRefundId})` : ""}.`
                : "Failed transactions cannot be refunded."}
            </p>
          )}
        </OpsDialog>
      )}
    </AdminShell>
  );
}
