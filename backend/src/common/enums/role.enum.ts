export enum Role {
  CUSTOMER = "CUSTOMER",
  ADMIN = "ADMIN",
  MANAGER = "MANAGER",
}

export enum AccountStatus {
  ACTIVE = "ACTIVE",
  DISABLED = "DISABLED",
  PENDING_VERIFICATION = "PENDING_VERIFICATION",
}

export type AppArea = "customer" | "admin" | "manager";

export function roleToAppArea(role: Role): AppArea {
  switch (role) {
    case Role.ADMIN:
      return "admin";
    case Role.MANAGER:
      return "manager";
    case Role.CUSTOMER:
    default:
      return "customer";
  }
}

export function roleToDisplayLabel(role: Role): string {
  switch (role) {
    case Role.ADMIN:
      return "Owner Account";
    case Role.MANAGER:
      return "Authorized Staff";
    case Role.CUSTOMER:
    default:
      return "Customer";
  }
}
