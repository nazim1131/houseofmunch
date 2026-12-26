import type { ReactNode } from "react";
import { useNewOrderCount } from "@/stores/orders-store";
import { authService } from "@/services/auth-service";
import { BrandLogo } from "@/components/common/BrandLogo";
import { DashboardShell, type DashboardNavItem } from "./DashboardShell";

export type ManagerNavKey =
  "dashboard" | "orders" | "menu" | "customers" | "delivery" | "notifications" | "settings";

export type ManagerPageKey = ManagerNavKey | "orderDetails";

/** Sidebar links per screen, exactly as each Stitch design draws them. */
const SIDEBAR: Record<ManagerPageKey, { links: ManagerNavKey[]; full?: boolean }> = {
  dashboard: {
    links: ["dashboard", "orders", "menu", "customers", "delivery", "notifications", "settings"],
    full: true,
  },
  orders: { links: ["dashboard", "orders", "menu"] },
  orderDetails: { links: ["dashboard", "orders"] },
  menu: { links: ["dashboard", "orders", "menu"] },
  customers: { links: ["dashboard", "customers"] },
  delivery: { links: ["dashboard", "delivery"] },
  notifications: { links: ["dashboard", "notifications"] },
  settings: { links: ["dashboard", "settings"] },
};

/**
 * Staff manager frame: role-limited sidebar (no payments, analytics, store
 * settings or security). `page` picks the sidebar variant when it differs from
 * the active link (order details).
 */
export function ManagerShell({
  active,
  page = active,
  children,
}: {
  active: ManagerNavKey;
  page?: ManagerPageKey;
  children: ReactNode;
}) {
  const newOrders = useNewOrderCount();
  const authState = authService.useAuthState();
  const session =
    authState.session?.role === "manager" ? authState.session : authService.getSession("manager");
  const sidebar = SIDEBAR[page];
  const all: DashboardNavItem[] = [
    { key: "dashboard", label: "Dashboard", icon: "dashboard", to: "/manager/dashboard" },
    {
      key: "orders",
      label: "Orders",
      icon: "receipt_long",
      to: "/manager/orders",
      ...(sidebar.full ? { badge: newOrders } : {}),
    },
    { key: "menu", label: "Menu (Authorized)", icon: "restaurant_menu", to: "/manager/menu" },
    { key: "customers", label: "Customers", icon: "group", to: "/manager/customers" },
    { key: "delivery", label: "Delivery", icon: "local_shipping", to: "/manager/delivery" },
    {
      key: "notifications",
      label: "Notifications",
      icon: "notifications",
      to: "/manager/notifications",
    },
    {
      key: "settings",
      label: "Account Settings",
      icon: "manage_accounts",
      to: "/manager/settings",
    },
  ];
  const items = sidebar.links.flatMap((key) => all.filter((item) => item.key === key));

  return (
    <DashboardShell
      navLabel="Manager sidebar"
      items={items}
      active={active}
      {...(sidebar.full
        ? {
            account: {
              name: session?.name ?? "Shift Manager",
              role: session?.roleLabel ?? "Authorized Staff",
              logoutTo: "/manager/login" as const,
            },
          }
        : {})}
      brand={
        <div className="flex flex-col items-center text-center gap-gutter-xs">
          <BrandLogo variant="sidebar" surface="light" />
          <div className="flex flex-col items-center gap-1">
            <span className="font-title text-title-md text-light-on-surface">House of Munch</span>
            <span className="px-gutter-sm py-gutter-xs rounded-full bg-light-secondary-container text-light-on-secondary-container font-label text-label-sm w-fit">
              Staff Manager
            </span>
          </div>
        </div>
      }
      compactBrand={
        <div className="flex items-center gap-gutter-sm">
          <BrandLogo variant="sidebarCompact" surface="light" />
          <div className="flex flex-col">
            <span className="font-title text-title-md text-light-on-surface">House of Munch</span>
            <span className="px-gutter-sm py-gutter-xs rounded-full bg-light-secondary-container text-light-on-secondary-container font-label text-label-sm w-fit">
              Staff Manager
            </span>
          </div>
        </div>
      }
    >
      {children}
    </DashboardShell>
  );
}
