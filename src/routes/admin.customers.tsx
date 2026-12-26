import { createFileRoute, Link } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import { CheckCircle2, Trash2, XCircle } from "lucide-react";
import { toast } from "sonner";
import { AdminShell } from "@/components/layout/AdminShell";
import { OpsDialog, OpsButton } from "@/components/admin/OpsControls";
import { shouldUseBackendApi } from "@/services/api";
import {
  customersService,
  type AccountDeletionRequestItem,
  type AdminCustomerDetail,
  type AdminCustomerSummary,
  type DeletionRequestStatus,
} from "@/services/admin-customers-service";
import { formatMoney } from "@/lib/pricing";
import { paginateItems } from "@/lib/pagination";
import { PaginationControls } from "@/components/common/PaginationControls";
import { privateHead } from "@/lib/seo";

export const Route = createFileRoute("/admin/customers")({
  head: () =>
    privateHead(
      "Admin — Customers Management | House of Munch",
      "House of Munch owner admin customers workspace.",
    ),
  component: OpsCustomersPage,
});

type CustomerTab = "all" | "active" | "deletion_requests";

const REQUEST_STATUS_BADGE: Record<DeletionRequestStatus, { label: string; className: string }> = {
  PENDING: { label: "Pending", className: "bg-warning/20 text-on-warning" },
  APPROVED: {
    label: "Approved",
    className: "bg-light-secondary-container text-light-on-secondary-container",
  },
  REJECTED: { label: "Rejected", className: "bg-error/15 text-error" },
  COMPLETED: { label: "Completed", className: "bg-success/15 text-success" },
};

function formatRequestDateTime(iso?: string): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function OpsCustomersPage() {
  const apiMode = shouldUseBackendApi();
  const [initial] = useState(() => customersService.get());
  const [activeTab, setActiveTab] = useState<CustomerTab>("all");
  const [liveCustomers, setLiveCustomers] = useState<AdminCustomerSummary[]>([]);
  const [deletionRequests, setDeletionRequests] = useState<AccountDeletionRequestItem[]>([]);
  const [pendingCount, setPendingCount] = useState(0);
  const [loading, setLoading] = useState(() => apiMode);
  const [requestsLoading, setRequestsLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [requestsError, setRequestsError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("All customers");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [selectedMock, setSelectedMock] = useState<(typeof initial.customers)[number] | null>(null);
  const [selectedDetail, setSelectedDetail] = useState<AdminCustomerDetail | null>(null);
  const [statusBusy, setStatusBusy] = useState(false);

  // Dialog states
  const [pendingDeleteCustomer, setPendingDeleteCustomer] = useState<{
    id: string;
    name: string;
    email: string;
    phone: string;
  } | null>(null);
  const [deletingCustomerBusy, setDeletingCustomerBusy] = useState(false);
  const [deleteDialogError, setDeleteDialogError] = useState<string | null>(null);

  const [pendingApproveReq, setPendingApproveReq] = useState<AccountDeletionRequestItem | null>(
    null,
  );
  const [approveBusy, setApproveBusy] = useState(false);
  const [approveError, setApproveError] = useState<string | null>(null);

  const [pendingRejectReq, setPendingRejectReq] = useState<AccountDeletionRequestItem | null>(null);
  const [rejectReason, setRejectReason] = useState("");
  const [rejectBusy, setRejectBusy] = useState(false);
  const [rejectError, setRejectError] = useState<string | null>(null);

  const loadCustomers = useCallback(async () => {
    if (!apiMode) return;
    setLoading(true);
    setLoadError(null);
    try {
      const res = await customersService.listCustomers({ limit: 100 });
      setLiveCustomers(res.items);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : "Could not load customers.");
    } finally {
      setLoading(false);
    }
  }, [apiMode]);

  const loadDeletionRequests = useCallback(async () => {
    if (!apiMode) return;
    setRequestsLoading(true);
    setRequestsError(null);
    try {
      const res = await customersService.listDeletionRequests();
      setDeletionRequests(res.items ?? []);
      setPendingCount(Number(res.pendingCount ?? 0));
    } catch (err) {
      setRequestsError(
        err instanceof Error ? err.message : "Could not load account deletion requests.",
      );
    } finally {
      setRequestsLoading(false);
    }
  }, [apiMode]);

  useEffect(() => {
    void loadCustomers();
    void loadDeletionRequests();
  }, [loadCustomers, loadDeletionRequests]);

  const rows = apiMode
    ? liveCustomers.map((c) => ({
        id: c.id,
        name: c.name,
        email: c.email,
        mobile: c.phone || "—",
        rawPhone: c.phone || "",
        status: c.status,
        orders: String(c.totalOrders),
        spending: formatMoney(c.totalSpending),
        lastOrder: c.lastOrderNumber ? `#${c.lastOrderNumber}` : "—",
      }))
    : initial.customers.map((c) => ({
        id: c.id,
        name: c.name,
        email: "",
        mobile: c.mobile,
        rawPhone: c.mobile,
        status: "ACTIVE" as const,
        orders: c.orders,
        spending: c.spending,
        lastOrder: c.lastOrder,
      }));

  const searchLower = query.toLowerCase().trim();
  const filtered = rows.filter(
    (customer) =>
      (activeTab === "all" || (activeTab === "active" && customer.status === "ACTIVE")) &&
      `${customer.name} ${customer.mobile} ${customer.email}`.toLowerCase().includes(searchLower) &&
      (filter === "All customers" ||
        (filter === "10+ orders" ? Number(customer.orders) >= 10 : Number(customer.orders) < 10)),
  );
  const paginated = paginateItems(filtered, page, pageSize);

  const filteredRequests = deletionRequests.filter((req) =>
    `${req.customerName} ${req.customerEmail} ${req.customerPhone}`
      .toLowerCase()
      .includes(searchLower),
  );

  const formatCustomerSpend = (raw: string) => {
    if (raw.startsWith("₹")) return raw;
    const parsed = Number(raw.replace(/[^0-9.]/g, ""));
    return Number.isFinite(parsed) && parsed > 0 ? formatMoney(parsed) : raw;
  };

  async function openCustomer(id: string) {
    if (!apiMode) {
      const found = initial.customers.find((c) => c.id === id) ?? null;
      setSelectedMock(found);
      return;
    }
    try {
      const detail = await customersService.getCustomer(id);
      setSelectedDetail(detail);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not load customer details.");
    }
  }

  async function toggleStatus(detail: AdminCustomerDetail) {
    if (!apiMode || statusBusy) return;
    const nextStatus = detail.status === "DISABLED" ? "ACTIVE" : "DISABLED";
    setStatusBusy(true);
    try {
      const updated = await customersService.updateCustomerStatus(detail.id, nextStatus);
      setSelectedDetail((prev) => (prev ? { ...prev, status: updated.status } : null));
      setLiveCustomers((prev) =>
        prev.map((c) => (c.id === updated.id ? { ...c, status: updated.status } : c)),
      );
      toast.success(`Customer account set to ${updated.status}.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not update customer status.");
    } finally {
      setStatusBusy(false);
    }
  }

  async function confirmDirectDelete() {
    if (!pendingDeleteCustomer || deletingCustomerBusy) return;
    setDeletingCustomerBusy(true);
    setDeleteDialogError(null);
    try {
      if (!apiMode) {
        toast.info("Direct customer deletion requires the backend API.");
        setPendingDeleteCustomer(null);
        return;
      }
      await customersService.deleteCustomer(pendingDeleteCustomer.id);
      const removedName = pendingDeleteCustomer.name;
      setPendingDeleteCustomer(null);
      if (selectedDetail?.id === pendingDeleteCustomer.id) {
        setSelectedDetail(null);
      }
      toast.success(
        `Deleted ${removedName}'s account. Email and mobile number are now available for re-registration.`,
      );
      await Promise.all([loadCustomers(), loadDeletionRequests()]);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Could not delete customer account.";
      setDeleteDialogError(msg);
      toast.error(msg);
    } finally {
      setDeletingCustomerBusy(false);
    }
  }

  async function confirmApproveRequest() {
    if (!pendingApproveReq || approveBusy) return;
    setApproveBusy(true);
    setApproveError(null);
    try {
      await customersService.approveDeletionRequest(pendingApproveReq.id);
      const removedName = pendingApproveReq.customerName;
      setPendingApproveReq(null);
      toast.success(
        `Approved deletion for ${removedName}. Account removed and email/mobile released.`,
      );
      await Promise.all([loadCustomers(), loadDeletionRequests()]);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Could not complete account deletion approval.";
      setApproveError(msg);
      toast.error(msg);
    } finally {
      setApproveBusy(false);
    }
  }

  async function confirmRejectRequest() {
    if (!pendingRejectReq || rejectBusy) return;
    setRejectBusy(true);
    setRejectError(null);
    try {
      await customersService.rejectDeletionRequest(pendingRejectReq.id, rejectReason);
      const keptName = pendingRejectReq.customerName;
      setPendingRejectReq(null);
      setRejectReason("");
      toast.success(`Rejected deletion request for ${keptName}. Account remains active.`);
      await Promise.all([loadCustomers(), loadDeletionRequests()]);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Could not reject deletion request.";
      setRejectError(msg);
      toast.error(msg);
    } finally {
      setRejectBusy(false);
    }
  }

  return (
    <AdminShell active="customers">
      <header className="bg-light-surface-lowest border-b border-light-outline-variant px-gutter-lg py-gutter-md flex flex-wrap items-center justify-between gap-gutter-md">
        <h1 className="font-headline text-headline-md text-light-on-surface">
          Customers Management
        </h1>
        <input
          type="search"
          aria-label="Search customers"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setPage(1);
          }}
          placeholder="Search name, email, or mobile..."
          className="min-h-11 w-full sm:w-64 rounded-full border border-light-outline-variant px-gutter-md py-gutter-xs font-body text-body-sm"
        />
      </header>
      <main className="p-gutter-lg flex flex-col gap-gutter-md">
        {/* Tabs */}
        <div
          role="tablist"
          aria-label="Customer management views"
          className="flex flex-wrap items-center gap-gutter-sm"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "all"}
            onClick={() => {
              setActiveTab("all");
              setPage(1);
            }}
            className={`min-h-10 px-gutter-md py-gutter-xs rounded-full font-label text-label-sm ${
              activeTab === "all"
                ? "bg-primary-red text-light-on-primary"
                : "bg-light-surface-lowest border border-light-outline-variant text-light-on-surface"
            }`}
          >
            All Customers ({rows.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "active"}
            onClick={() => {
              setActiveTab("active");
              setPage(1);
            }}
            className={`min-h-10 px-gutter-md py-gutter-xs rounded-full font-label text-label-sm ${
              activeTab === "active"
                ? "bg-primary-red text-light-on-primary"
                : "bg-light-surface-lowest border border-light-outline-variant text-light-on-surface"
            }`}
          >
            Active Customers ({rows.filter((c) => c.status === "ACTIVE").length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "deletion_requests"}
            onClick={() => {
              setActiveTab("deletion_requests");
              void loadDeletionRequests();
            }}
            className={`min-h-10 px-gutter-md py-gutter-xs rounded-full font-label text-label-sm inline-flex items-center gap-1.5 ${
              activeTab === "deletion_requests"
                ? "bg-primary-red text-light-on-primary"
                : "bg-light-surface-lowest border border-light-outline-variant text-light-on-surface"
            }`}
          >
            <span>Account Deletion Requests</span>
            <span
              className={`px-2 py-0.5 rounded-full text-[11px] font-bold tabular-nums ${
                activeTab === "deletion_requests"
                  ? "bg-white text-primary-red"
                  : pendingCount > 0
                    ? "bg-error text-on-error"
                    : "bg-light-surface-container text-light-on-surface-variant"
              }`}
            >
              {pendingCount}
            </span>
          </button>
        </div>

        {activeTab !== "deletion_requests" ? (
          <>
            {loadError ? (
              <div
                role="alert"
                className="rounded-xl bg-light-surface-lowest border border-error/30 p-gutter-md flex items-center justify-between gap-gutter-md"
              >
                <span className="font-body text-body-sm text-error">{loadError}</span>
                <button
                  type="button"
                  onClick={() => void loadCustomers()}
                  className="px-gutter-md py-gutter-xs rounded-full bg-primary-red text-light-on-primary font-label text-label-sm"
                >
                  Retry
                </button>
              </div>
            ) : loading ? (
              <p role="status" className="font-body text-body-sm text-light-on-surface-variant">
                Loading customers...
              </p>
            ) : null}
            <div className="flex flex-wrap items-center gap-gutter-sm">
              <select
                aria-label="Customer filter"
                value={filter}
                onChange={(e) => {
                  setFilter(e.target.value);
                  setPage(1);
                }}
                className="min-h-11 rounded-md border border-light-outline-variant bg-light-surface-lowest pl-3 pr-8"
              >
                {initial.filters.map((item) => (
                  <option key={item}>{item}</option>
                ))}
              </select>
              <span role="status" className="font-body text-body-sm">
                {filtered.length} customers
              </span>
            </div>
            <div className="rounded-xl bg-light-surface-lowest border border-light-outline-variant shadow-sm overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead className="bg-light-surface-container">
                  <tr>
                    <th className="px-gutter-lg py-gutter-md font-label text-label-sm text-light-on-surface-variant">
                      Customer
                    </th>
                    <th className="px-gutter-lg py-gutter-md font-label text-label-sm text-light-on-surface-variant">
                      Mobile
                    </th>
                    <th className="px-gutter-lg py-gutter-md font-label text-label-sm text-light-on-surface-variant">
                      Total Orders
                    </th>
                    <th className="px-gutter-lg py-gutter-md font-label text-label-sm text-light-on-surface-variant">
                      Total Spending
                    </th>
                    <th className="px-gutter-lg py-gutter-md font-label text-label-sm text-light-on-surface-variant">
                      Last Order
                    </th>
                    <th className="px-gutter-lg py-gutter-md font-label text-label-sm text-light-on-surface-variant text-right">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-light-outline-variant">
                  {paginated.items.map((customer) => (
                    <tr key={customer.id} className="hover:bg-light-surface transition-colors">
                      <td className="px-gutter-lg py-gutter-md font-title text-title-md">
                        <button
                          type="button"
                          className="min-h-11 inline-flex items-center text-left hover:underline"
                          onClick={() => void openCustomer(customer.id)}
                        >
                          {customer.name}
                        </button>
                      </td>
                      <td className="px-gutter-lg py-gutter-md tabular-nums whitespace-nowrap">
                        {customer.mobile}
                      </td>
                      <td className="px-gutter-lg py-gutter-md tabular-nums">{customer.orders}</td>
                      <td className="px-gutter-lg py-gutter-md tabular-nums font-bold whitespace-nowrap">
                        {formatCustomerSpend(customer.spending)}
                      </td>
                      <td className="px-gutter-lg py-gutter-md font-mono text-mono-md whitespace-nowrap">
                        {customer.lastOrder}
                      </td>
                      <td className="px-gutter-lg py-gutter-md">
                        <div className="flex items-center justify-end gap-gutter-xs whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => void openCustomer(customer.id)}
                            className="px-gutter-md py-gutter-xs rounded-full bg-light-surface-container text-light-on-surface font-label text-label-sm hover:brightness-95"
                          >
                            View
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setDeleteDialogError(null);
                              setPendingDeleteCustomer({
                                id: customer.id,
                                name: customer.name,
                                email: customer.email,
                                phone: customer.rawPhone,
                              });
                            }}
                            aria-label={`Delete customer ${customer.name}`}
                            title={`Delete customer ${customer.name}`}
                            className="w-9 h-9 inline-flex items-center justify-center rounded-full border border-error/25 bg-error/10 text-error hover:bg-error hover:text-on-error transition-colors"
                          >
                            <Trash2 className="w-4 h-4" aria-hidden="true" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {filtered.length === 0 && (
                <p role="status" className="p-gutter-lg text-light-on-surface-variant">
                  No customers match your search.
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
              itemLabel="customers"
            />
          </>
        ) : (
          <section aria-label="Account Deletion Requests" className="flex flex-col gap-gutter-md">
            {requestsError ? (
              <div
                role="alert"
                className="rounded-xl bg-light-surface-lowest border border-error/30 p-gutter-md flex items-center justify-between gap-gutter-md"
              >
                <span className="font-body text-body-sm text-error">{requestsError}</span>
                <button
                  type="button"
                  onClick={() => void loadDeletionRequests()}
                  className="px-gutter-md py-gutter-xs rounded-full bg-primary-red text-light-on-primary font-label text-label-sm"
                >
                  Retry
                </button>
              </div>
            ) : requestsLoading ? (
              <p role="status" className="font-body text-body-sm text-light-on-surface-variant">
                Loading account deletion requests...
              </p>
            ) : null}

            <div className="rounded-xl bg-light-surface-lowest border border-light-outline-variant shadow-sm overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead className="bg-light-surface-container">
                  <tr>
                    <th className="px-gutter-lg py-gutter-md font-label text-label-sm text-light-on-surface-variant">
                      Customer
                    </th>
                    <th className="px-gutter-lg py-gutter-md font-label text-label-sm text-light-on-surface-variant">
                      Email
                    </th>
                    <th className="px-gutter-lg py-gutter-md font-label text-label-sm text-light-on-surface-variant">
                      Mobile
                    </th>
                    <th className="px-gutter-lg py-gutter-md font-label text-label-sm text-light-on-surface-variant">
                      Requested
                    </th>
                    <th className="px-gutter-lg py-gutter-md font-label text-label-sm text-light-on-surface-variant">
                      Status
                    </th>
                    <th className="px-gutter-lg py-gutter-md font-label text-label-sm text-light-on-surface-variant text-right">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-light-outline-variant">
                  {filteredRequests.map((req) => {
                    const badge = REQUEST_STATUS_BADGE[req.status];
                    const canApprove = req.status === "PENDING" || req.status === "APPROVED";
                    const canReject = req.status === "PENDING";
                    return (
                      <tr key={req.id} className="hover:bg-light-surface transition-colors">
                        <td className="px-gutter-lg py-gutter-md font-title text-title-sm">
                          <div>{req.customerName}</div>
                          {req.failureReason ? (
                            <p className="font-body text-body-xs text-error mt-0.5">
                              Last attempt failed: {req.failureReason}
                            </p>
                          ) : null}
                          {req.rejectionReason ? (
                            <p className="font-body text-body-xs text-light-on-surface-variant mt-0.5">
                              Reason: {req.rejectionReason}
                            </p>
                          ) : null}
                        </td>
                        <td className="px-gutter-lg py-gutter-md font-body text-body-sm">
                          {req.customerEmail || "—"}
                        </td>
                        <td className="px-gutter-lg py-gutter-md font-body text-body-sm tabular-nums whitespace-nowrap">
                          {req.customerPhone || "—"}
                        </td>
                        <td className="px-gutter-lg py-gutter-md font-body text-body-sm tabular-nums whitespace-nowrap">
                          {formatRequestDateTime(req.requestedAt)}
                        </td>
                        <td className="px-gutter-lg py-gutter-md">
                          <span
                            className={`inline-flex items-center px-gutter-md py-gutter-xs rounded-full font-label text-label-xs font-bold ${badge.className}`}
                          >
                            {badge.label}
                          </span>
                        </td>
                        <td className="px-gutter-lg py-gutter-md">
                          <div className="flex items-center justify-end gap-gutter-xs whitespace-nowrap">
                            {canApprove ? (
                              <button
                                type="button"
                                onClick={() => {
                                  setApproveError(null);
                                  setPendingApproveReq(req);
                                }}
                                aria-label={`Approve deletion request for ${req.customerName}`}
                                className="px-gutter-md py-gutter-xs rounded-full bg-error text-on-error font-label text-label-sm inline-flex items-center gap-1 hover:opacity-90"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>
                                  {req.status === "APPROVED" ? "Retry Delete" : "Approve"}
                                </span>
                              </button>
                            ) : null}
                            {canReject ? (
                              <button
                                type="button"
                                onClick={() => {
                                  setRejectError(null);
                                  setRejectReason("");
                                  setPendingRejectReq(req);
                                }}
                                aria-label={`Reject deletion request for ${req.customerName}`}
                                className="px-gutter-md py-gutter-xs rounded-full border border-light-outline-variant bg-light-surface-lowest text-light-on-surface font-label text-label-sm inline-flex items-center gap-1 hover:bg-light-surface"
                              >
                                <XCircle className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>Reject</span>
                              </button>
                            ) : null}
                            {!canApprove && !canReject ? (
                              <span className="font-body text-body-xs text-light-on-surface-variant">
                                {req.reviewedByName ? `By ${req.reviewedByName}` : "Reviewed"}
                              </span>
                            ) : null}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              {filteredRequests.length === 0 ? (
                <p role="status" className="p-gutter-lg text-light-on-surface-variant">
                  No account deletion requests found.
                </p>
              ) : null}
            </div>
          </section>
        )}
      </main>

      {selectedMock && (
        <OpsDialog title={selectedMock.name} onClose={() => setSelectedMock(null)}>
          <dl className="grid grid-cols-2 gap-gutter-sm">
            <dt>Verified Mobile</dt>
            <dd>{selectedMock.mobile}</dd>
            <dt>Total Orders</dt>
            <dd>{selectedMock.orders}</dd>
            <dt>Total Spending</dt>
            <dd>{formatCustomerSpend(selectedMock.spending)}</dd>
            <dt>Last Order</dt>
            <dd>
              <Link
                to="/admin/orders/$orderId"
                params={{ orderId: selectedMock.lastOrder.replace("#", "") }}
                className="text-light-primary hover:underline"
              >
                {selectedMock.lastOrder}
              </Link>
            </dd>
          </dl>
          <OpsButton disabled title="Requires SMS/Notification backend service">
            Contact Customer (Backend Unavailable)
          </OpsButton>
        </OpsDialog>
      )}

      {selectedDetail && (
        <OpsDialog title={selectedDetail.name} onClose={() => setSelectedDetail(null)}>
          <dl className="grid grid-cols-2 gap-gutter-sm">
            <dt>Email</dt>
            <dd>{selectedDetail.email || "—"}</dd>
            <dt>Mobile</dt>
            <dd>
              {selectedDetail.phone || "—"}{" "}
              {selectedDetail.phone
                ? selectedDetail.phoneVerified
                  ? "(Verified)"
                  : "(Unverified)"
                : ""}
            </dd>
            <dt>Email Status</dt>
            <dd>{selectedDetail.emailVerified ? "Email Verified" : "Pending Verification"}</dd>
            <dt>Status</dt>
            <dd>{selectedDetail.status}</dd>
            <dt>Total Orders</dt>
            <dd>{selectedDetail.totalOrders}</dd>
            <dt>Total Spending</dt>
            <dd>{formatMoney(selectedDetail.totalSpending)}</dd>
          </dl>
          {selectedDetail.recentOrders.length > 0 ? (
            <div className="mt-gutter-sm flex flex-col gap-gutter-xs">
              <p className="font-label text-label-sm">Recent Orders</p>
              {selectedDetail.recentOrders.slice(0, 5).map((ord) => (
                <Link
                  key={ord.id}
                  to="/admin/orders/$orderId"
                  params={{ orderId: ord.id }}
                  className="text-light-primary hover:underline font-body text-body-sm"
                >
                  #{ord.id} • {ord.status} • {formatMoney(ord.total)}
                </Link>
              ))}
            </div>
          ) : null}
          <div className="flex flex-wrap gap-gutter-sm">
            <OpsButton disabled={statusBusy} onClick={() => void toggleStatus(selectedDetail)}>
              {selectedDetail.status === "DISABLED" ? "Activate Account" : "Disable Account"}
            </OpsButton>
            <button
              type="button"
              onClick={() => {
                setDeleteDialogError(null);
                setPendingDeleteCustomer({
                  id: selectedDetail.id,
                  name: selectedDetail.name,
                  email: selectedDetail.email,
                  phone: selectedDetail.phone,
                });
              }}
              className="min-h-10 px-gutter-md py-gutter-xs rounded-full border border-error text-error font-label text-label-sm hover:bg-error hover:text-on-error transition-colors"
            >
              Delete Customer
            </button>
          </div>
        </OpsDialog>
      )}

      {/* Approve Deletion Request Confirmation */}
      {pendingApproveReq && (
        <OpsDialog
          title="Approve Account Deletion?"
          onClose={() => {
            if (!approveBusy) setPendingApproveReq(null);
          }}
        >
          <p className="font-body text-body-sm text-light-on-surface-variant">
            Account access, credentials, saved addresses, and active sessions will be permanently
            removed, and the customer&apos;s email and mobile number will be released for future
            registration. Retained financial/order records will be anonymized while preserving
            transaction amounts and Razorpay payment references.
          </p>
          <dl className="grid grid-cols-2 gap-gutter-sm rounded-xl bg-light-surface border border-light-outline-variant p-gutter-md text-body-sm">
            <dt className="text-light-on-surface-variant">Customer</dt>
            <dd className="font-semibold">{pendingApproveReq.customerName}</dd>
            <dt className="text-light-on-surface-variant">Email</dt>
            <dd>{pendingApproveReq.customerEmail || "—"}</dd>
            <dt className="text-light-on-surface-variant">Mobile</dt>
            <dd>{pendingApproveReq.customerPhone || "—"}</dd>
            <dt className="text-light-on-surface-variant">Requested</dt>
            <dd>{formatRequestDateTime(pendingApproveReq.requestedAt)}</dd>
          </dl>
          {approveError ? (
            <p role="alert" className="font-body text-body-sm text-error">
              {approveError}
            </p>
          ) : null}
          <div className="flex justify-end gap-gutter-sm">
            <button
              type="button"
              disabled={approveBusy}
              onClick={() => setPendingApproveReq(null)}
              className="min-h-10 px-gutter-lg py-gutter-xs rounded-full border border-light-outline-variant font-label text-label-sm disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={approveBusy}
              onClick={() => void confirmApproveRequest()}
              className="min-h-10 px-gutter-lg py-gutter-xs rounded-full bg-error text-on-error font-label text-label-sm hover:opacity-90 disabled:opacity-50"
            >
              {approveBusy ? "Deleting Account..." : "Approve & Delete Account"}
            </button>
          </div>
        </OpsDialog>
      )}

      {/* Reject Deletion Request Confirmation */}
      {pendingRejectReq && (
        <OpsDialog
          title="Reject Deletion Request?"
          onClose={() => {
            if (!rejectBusy) setPendingRejectReq(null);
          }}
        >
          <p className="font-body text-body-sm text-light-on-surface-variant">
            Rejecting keeps <strong>{pendingRejectReq.customerName}</strong>&apos;s account active
            and preserves their email and mobile number.
          </p>
          <label className="flex flex-col gap-gutter-xs">
            <span className="font-label text-label-sm">Rejection Reason (Optional)</span>
            <textarea
              rows={3}
              maxLength={500}
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="Explain why this deletion request was rejected..."
              className="w-full rounded-lg border border-light-outline-variant px-gutter-md py-gutter-sm font-body text-body-sm"
            />
          </label>
          {rejectError ? (
            <p role="alert" className="font-body text-body-sm text-error">
              {rejectError}
            </p>
          ) : null}
          <div className="flex justify-end gap-gutter-sm">
            <button
              type="button"
              disabled={rejectBusy}
              onClick={() => setPendingRejectReq(null)}
              className="min-h-10 px-gutter-lg py-gutter-xs rounded-full border border-light-outline-variant font-label text-label-sm disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={rejectBusy}
              onClick={() => void confirmRejectRequest()}
              className="min-h-10 px-gutter-lg py-gutter-xs rounded-full bg-primary-red text-light-on-primary font-label text-label-sm hover:opacity-90 disabled:opacity-50"
            >
              {rejectBusy ? "Rejecting..." : "Reject Request"}
            </button>
          </div>
        </OpsDialog>
      )}

      {/* Direct Admin Delete Customer Confirmation */}
      {pendingDeleteCustomer && (
        <OpsDialog
          title="Delete Customer Account?"
          onClose={() => {
            if (!deletingCustomerBusy) setPendingDeleteCustomer(null);
          }}
        >
          <p className="font-body text-body-sm text-light-on-surface-variant">
            This permanently removes the customer&apos;s personal profile, credentials, saved
            addresses, and active sessions. Historical financial/order records will be anonymized
            and retained. Their email and mobile number will be released for future registration.
          </p>
          <dl className="grid grid-cols-2 gap-gutter-sm rounded-xl bg-light-surface border border-light-outline-variant p-gutter-md text-body-sm">
            <dt className="text-light-on-surface-variant">Customer</dt>
            <dd className="font-semibold">{pendingDeleteCustomer.name}</dd>
            <dt className="text-light-on-surface-variant">Email</dt>
            <dd>{pendingDeleteCustomer.email || "—"}</dd>
            <dt className="text-light-on-surface-variant">Mobile</dt>
            <dd>{pendingDeleteCustomer.phone || "—"}</dd>
          </dl>
          {deleteDialogError ? (
            <p role="alert" className="font-body text-body-sm text-error">
              {deleteDialogError}
            </p>
          ) : null}
          <div className="flex justify-end gap-gutter-sm">
            <button
              type="button"
              disabled={deletingCustomerBusy}
              onClick={() => setPendingDeleteCustomer(null)}
              className="min-h-10 px-gutter-lg py-gutter-xs rounded-full border border-light-outline-variant font-label text-label-sm disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={deletingCustomerBusy}
              onClick={() => void confirmDirectDelete()}
              className="min-h-10 px-gutter-lg py-gutter-xs rounded-full bg-error text-on-error font-label text-label-sm hover:opacity-90 disabled:opacity-50"
            >
              {deletingCustomerBusy ? "Deleting..." : "Delete Customer"}
            </button>
          </div>
        </OpsDialog>
      )}
    </AdminShell>
  );
}
