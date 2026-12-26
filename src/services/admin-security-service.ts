import { securityData } from "@/mocks/admin-security";
import { apiClient, shouldUseBackendApi } from "@/services/api";

export interface BackendStaffMember {
  id: string;
  name: string;
  email: string;
  role: "ADMIN" | "MANAGER";
  status: "ACTIVE" | "DISABLED" | "PENDING_VERIFICATION";
  permissions: string[];
  createdAt?: string;
}

export const securityService = {
  get: () =>
    shouldUseBackendApi()
      ? {
          members: [],
          roles: ["Kitchen & Delivery Manager", "Shift Supervisor", "Store Manager"],
        }
      : structuredClone(securityData),
  async listStaff(): Promise<BackendStaffMember[]> {
    return apiClient.get<BackendStaffMember[]>("/admin/staff");
  },
  async provisionStaff(payload: {
    name: string;
    email: string;
    password: string;
    role: "ADMIN" | "MANAGER";
    permissions?: string[];
  }): Promise<BackendStaffMember> {
    return apiClient.post<BackendStaffMember>("/admin/staff", payload);
  },
  async updateStaffStatus(id: string, status: "ACTIVE" | "DISABLED"): Promise<BackendStaffMember> {
    return apiClient.patch<BackendStaffMember>(`/admin/staff/${encodeURIComponent(id)}/status`, {
      status,
    });
  },
};
