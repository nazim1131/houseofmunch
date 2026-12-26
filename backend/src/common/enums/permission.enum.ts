import { Role } from "./role.enum";

export enum Permission {
  CUSTOMER_PROFILE_READ = "customer:profile:read",
  CUSTOMER_ACCOUNT_DELETE = "customer:account:delete",
  MANAGER_OPERATIONS_READ = "manager:operations:read",
  MANAGER_ORDERS_MANAGE = "manager:orders:manage",
  ADMIN_STAFF_PROVISION = "admin:staff:provision",
  ADMIN_SECURITY_MANAGE = "admin:security:manage",
  ADMIN_SETTINGS_MANAGE = "admin:settings:manage",
}

export const DEFAULT_ROLE_PERMISSIONS: Record<Role, readonly Permission[]> = {
  [Role.CUSTOMER]: [Permission.CUSTOMER_PROFILE_READ, Permission.CUSTOMER_ACCOUNT_DELETE],
  [Role.MANAGER]: [Permission.MANAGER_OPERATIONS_READ, Permission.MANAGER_ORDERS_MANAGE],
  [Role.ADMIN]: [
    Permission.ADMIN_STAFF_PROVISION,
    Permission.ADMIN_SECURITY_MANAGE,
    Permission.ADMIN_SETTINGS_MANAGE,
  ],
};
