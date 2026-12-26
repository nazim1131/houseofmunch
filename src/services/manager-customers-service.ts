import { managerCustomers } from "@/mocks/manager-customers";
import { apiClient, shouldUseBackendApi } from "@/services/api";

export interface ManagerCustomerSupportRow {
  orderNumber: string;
  orderStatus: string;
  customerName: string;
  customerPhone: string;
  deliveryArea: string;
  deliveryInstructions?: string;
  createdAt?: string;
}

interface PaginatedManagerCustomers {
  items: ManagerCustomerSupportRow[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export const managerCustomersService = {
  list: () => (shouldUseBackendApi() ? [] : managerCustomers.map((customer) => ({ ...customer }))),
  async listSupportRows(params?: { page?: number; limit?: number }) {
    const qs = new URLSearchParams();
    qs.set("page", String(params?.page ?? 1));
    qs.set("limit", String(params?.limit ?? 100));
    return apiClient.get<PaginatedManagerCustomers>(`/manager/customers?${qs.toString()}`);
  },
};
