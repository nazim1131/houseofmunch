import { customersData } from "@/mocks/admin-customers";
import { apiClient, shouldUseBackendApi } from "@/services/api";
import { mapBackendOrder, type BackendOrderView } from "@/services/backend-mappers";
import type { Order } from "@/types";

export interface AdminCustomerSummary {
  id: string;
  name: string;
  email: string;
  phone: string;
  status: "ACTIVE" | "DISABLED" | "PENDING_VERIFICATION";
  emailVerified: boolean;
  phoneVerified: boolean;
  totalOrders: number;
  paidOrdersCount: number;
  totalSpending: number;
  lastOrderNumber: string | null;
  lastOrderAt: string | null;
  createdAt?: string;
}

interface BackendCustomerSummary {
  id: string;
  name: string;
  email: string;
  phone?: string;
  status: "ACTIVE" | "DISABLED" | "PENDING_VERIFICATION";
  emailVerified?: boolean;
  phoneVerified?: boolean;
  ordersCount?: number;
  totalOrders?: number;
  paidOrdersCount?: number;
  totalSpend?: number;
  totalSpending?: number;
  lastOrderNumber?: string | null;
  lastOrderAt?: string | null;
  createdAt?: string;
}

function mapCustomerSummary(raw: BackendCustomerSummary): AdminCustomerSummary {
  return {
    id: raw.id,
    name: raw.name,
    email: raw.email,
    phone: raw.phone ?? "",
    status: raw.status,
    emailVerified: Boolean(raw.emailVerified),
    phoneVerified: Boolean(raw.phoneVerified),
    totalOrders: Number(raw.ordersCount ?? raw.totalOrders ?? 0),
    paidOrdersCount: Number(raw.paidOrdersCount ?? 0),
    totalSpending: Number(raw.totalSpend ?? raw.totalSpending ?? 0),
    lastOrderNumber: raw.lastOrderNumber ?? null,
    lastOrderAt: raw.lastOrderAt ?? null,
    ...(raw.createdAt ? { createdAt: raw.createdAt } : {}),
  };
}

export interface PaginatedAdminCustomers {
  items: AdminCustomerSummary[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface AdminCustomerDetail extends AdminCustomerSummary {
  recentOrders: Order[];
}

export type DeletionRequestStatus = "PENDING" | "APPROVED" | "REJECTED" | "COMPLETED";

export interface AccountDeletionRequestItem {
  id: string;
  customerId: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  status: DeletionRequestStatus;
  reason?: string;
  rejectionReason?: string;
  failureReason?: string;
  requestedAt: string;
  reviewedAt?: string;
  reviewedBy?: string;
  reviewedByName?: string;
  completedAt?: string;
}

export interface PaginatedDeletionRequests {
  items: AccountDeletionRequestItem[];
  pendingCount: number;
  total: number;
}

export interface CustomerDeletionSummary {
  customerId: string;
  deleted: boolean;
  sessionsDeleted: number;
  ordersAnonymized: number;
  cartsDeleted: number;
  otpChallengesDeleted: number;
  notificationsDeleted: number;
}

export const customersService = {
  get: () =>
    shouldUseBackendApi()
      ? { customers: [], filters: ["All customers", "10+ orders", "<10 orders"] }
      : structuredClone(customersData),
  async listCustomers(params?: {
    search?: string;
    status?: string;
    orderBucket?: string;
    page?: number;
    limit?: number;
  }): Promise<PaginatedAdminCustomers> {
    const qs = new URLSearchParams();
    qs.set("page", String(params?.page ?? 1));
    qs.set("limit", String(params?.limit ?? 100));
    if (params?.search?.trim()) qs.set("search", params.search.trim());
    if (params?.status) qs.set("status", params.status);
    if (params?.orderBucket) qs.set("orderBucket", params.orderBucket);
    const res = await apiClient.get<{
      items: BackendCustomerSummary[];
      total: number;
      page: number;
      limit: number;
      totalPages: number;
    }>(`/admin/customers?${qs.toString()}`);
    return {
      ...res,
      items: (res.items ?? []).map(mapCustomerSummary),
    };
  },
  async getCustomer(id: string): Promise<AdminCustomerDetail> {
    const raw = await apiClient.get<
      | { customer: BackendCustomerSummary; recentOrders?: BackendOrderView[] }
      | (BackendCustomerSummary & { recentOrders?: BackendOrderView[] })
    >(`/admin/customers/${encodeURIComponent(id)}`);
    const customerRecord =
      "customer" in raw && raw.customer ? raw.customer : (raw as BackendCustomerSummary);
    return {
      ...mapCustomerSummary(customerRecord),
      recentOrders: (raw.recentOrders ?? []).map(mapBackendOrder),
    };
  },
  async updateCustomerStatus(
    id: string,
    status: "ACTIVE" | "DISABLED",
    reason?: string,
  ): Promise<AdminCustomerSummary> {
    const updated = await apiClient.patch<BackendCustomerSummary>(
      `/admin/customers/${encodeURIComponent(id)}/status`,
      {
        status,
        ...(reason?.trim() ? { reason: reason.trim() } : {}),
      },
    );
    return mapCustomerSummary(updated);
  },
  async listDeletionRequests(status?: DeletionRequestStatus): Promise<PaginatedDeletionRequests> {
    const qs = new URLSearchParams();
    if (status) qs.set("status", status);
    const suffix = qs.toString() ? `?${qs.toString()}` : "";
    return apiClient.get<PaginatedDeletionRequests>(`/admin/customers/deletion-requests${suffix}`);
  },
  async approveDeletionRequest(requestId: string): Promise<{
    alreadyCompleted: boolean;
    request: AccountDeletionRequestItem;
    summary?: CustomerDeletionSummary;
  }> {
    return apiClient.post(
      `/admin/customers/deletion-requests/${encodeURIComponent(requestId)}/approve`,
    );
  },
  async rejectDeletionRequest(
    requestId: string,
    reason?: string,
  ): Promise<AccountDeletionRequestItem> {
    return apiClient.post<AccountDeletionRequestItem>(
      `/admin/customers/deletion-requests/${encodeURIComponent(requestId)}/reject`,
      reason?.trim() ? { reason: reason.trim() } : {},
    );
  },
  async deleteCustomer(id: string): Promise<CustomerDeletionSummary> {
    return apiClient.delete<CustomerDeletionSummary>(`/admin/customers/${encodeURIComponent(id)}`);
  },
};
