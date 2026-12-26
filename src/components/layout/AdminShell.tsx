import type { ReactNode } from "react";
import { useNewOrderCount } from "@/stores/orders-store";
import { authService } from "@/services/auth-service";
import { BrandLogo } from "@/components/common/BrandLogo";
import { DashboardShell, type DashboardNavItem } from "./DashboardShell";

export type AdminNavKey =
  | "dashboard"
  | "orders"
  | "menu"
  | "categories"
  | "customers"
  | "delivery"
  | "payments"
  | "analytics"
  | "notifications"
  | "settings"
  | "legalPages"
  | "security";

/** Screens of the owner admin area; each has its own sidebar in the designs. */
export type AdminPageKey = AdminNavKey | "orderDetails";

const ALL: AdminNavKey[] = [
  "dashboard",
  "orders",
  "menu",
  "categories",
  "customers",
  "delivery",
  "payments",
  "analytics",
  "notifications",
  "settings",
  "legalPages",
  "security",
];

/**
 * Sidebar links per screen, exactly as each Stitch design draws them. Only the
 * dashboard and the orders list carry the wide sidebar, the new-order badge and
 * the account block; every other screen shows a short, focused list.
 */
const SIDEBAR: Record<AdminPageKey, { links: AdminNavKey[]; full?: boolean }> = {
  dashboard: { links: ALL, full: true },
  orders: { links: ALL.filter((key) => key !== "notifications"), full: true },
  orderDetails: { links: ["dashboard", "orders", "menu", "delivery"] },
  menu: { links: ["dashboard", "orders", "menu", "categories"] },
  categories: { links: ["dashboard", "orders", "menu", "categories"] },
  customers: { links: ["dashboard", "orders", "customers"] },
  delivery: { links: ["dashboard", "orders", "delivery"] },
  payments: { links: ["dashboard", "orders", "payments"] },
  analytics: { links: ["dashboard", "analytics"] },
  notifications: { links: ["dashboard", "notifications"] },
  settings: { links: ["dashboard", "settings", "legalPages"] },
  legalPages: { links: ["dashboard", "settings", "legalPages"] },
  security: { links: ["dashboard", "security"] },
};

/**
 * Owner admin frame. `active` is the highlighted link; `page` picks the
 * sidebar variant when it differs from the active link (order details).
 * Children are the page's <header> and <main>.
 */
export function AdminShell({
  active,
  page = active,
  children,
}: {
  active: AdminNavKey;
  page?: AdminPageKey;
  children: ReactNode;
}) {
  const newOrders = useNewOrderCount();
  const authState = authService.useAuthState();
  const session =
    authState.session?.role === "admin" ? authState.session : authService.getSession("admin");
  const sidebar = SIDEBAR[page];
  const all: DashboardNavItem[] = [
    { key: "dashboard", label: "Dashboard", icon: "dashboard", to: "/admin/dashboard" },
    {
      key: "orders",
      label: "Orders",
      icon: "receipt_long",
      to: "/admin/orders",
      ...(sidebar.full ? { badge: newOrders } : {}),
    },
    { key: "menu", label: "Menu", icon: "restaurant_menu", to: "/admin/menu" },
    { key: "categories", label: "Categories", icon: "category", to: "/admin/categories" },
    { key: "customers", label: "Customers", icon: "group", to: "/admin/customers" },
    { key: "delivery", label: "Delivery", icon: "local_shipping", to: "/admin/delivery" },
    { key: "payments", label: "Payments", icon: "payments", to: "/admin/payments" },
    { key: "analytics", label: "Analytics", icon: "bar_chart", to: "/admin/analytics" },
    {
      key: "notifications",
      label: "Notifications",
      icon: "notifications",
      to: "/admin/notifications",
    },
    { key: "settings", label: "Store Settings", icon: "settings", to: "/admin/settings" },
    {
      key: "legalPages",
      label: "Legal Pages",
      icon: "gavel",
      to: "/admin/settings/legal-pages",
      subItem: true,
    },
    { key: "security", label: "Security & Team", icon: "shield_person", to: "/admin/security" },
  ];
  const items = sidebar.links.flatMap((key) => all.filter((item) => item.key === key));

  return (
    <DashboardShell
      navLabel="Admin sidebar"
      items={items}
      active={active}
      {...(sidebar.full
        ? {
            account: {
              name: session?.name ?? "Owner Admin",
              role: session?.roleLabel ?? "Owner Account",
              logoutTo: "/admin/login" as const,
            },
          }
        : {})}
      brand={
        <div className="flex flex-col items-center text-center gap-gutter-xs">
          <BrandLogo variant="sidebar" surface="light" />
          <div className="flex flex-col">
            <span className="font-title text-title-md text-light-on-surface">House of Munch</span>
            <span className="font-label text-label-sm text-light-primary">Owner Admin</span>
          </div>
        </div>
      }
      compactBrand={
        <div className="flex items-center gap-gutter-sm">
          <BrandLogo variant="sidebarCompact" surface="light" />
          <div className="flex flex-col">
            <span className="font-title text-title-md text-light-on-surface">House of Munch</span>
            <span className="font-label text-label-sm text-light-primary">Owner Admin</span>
          </div>
        </div>
      }
    >
      {children}
    </DashboardShell>
  );
}
