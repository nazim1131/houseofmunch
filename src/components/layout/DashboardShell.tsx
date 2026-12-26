import { Link, type LinkProps } from "@tanstack/react-router";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Icon } from "@/components/common/Icon";
import { authService } from "@/services/auth-service";

/** Any app path without dynamic segments. */
export type StaticPath = Exclude<NonNullable<LinkProps["to"]>, `${string}$${string}` | "." | "..">;

export interface DashboardNavItem {
  key: string;
  label: string;
  icon: string;
  to: StaticPath;
  badge?: number;
  subItem?: boolean;
}

interface DashboardShellProps {
  navLabel: string;
  items: DashboardNavItem[];
  active: string;
  brand: ReactNode;
  /** Compact brand lockup for narrow mobile/collapsed bars; defaults to `brand`. */
  compactBrand?: ReactNode;
  /** Omitted on pages whose design has no account block under the sidebar links. */
  account?: { name: string; role: string; logoutTo: StaticPath };
  children: ReactNode;
}

function NavList({
  items,
  active,
  onNavigate,
}: Pick<DashboardShellProps, "items" | "active"> & { onNavigate?: () => void }) {
  return (
    <>
      {items.map((item) => {
        const isActive = item.key === active;
        const tone = isActive
          ? "bg-primary-red text-light-on-primary"
          : "text-light-on-surface-variant hover:bg-light-surface";
        return (
          <Link
            key={item.key}
            to={item.to}
            onClick={onNavigate}
            aria-current={isActive ? "page" : undefined}
            className={`flex items-center justify-between px-gutter-md py-gutter-sm rounded-lg font-label text-label-lg ${item.subItem ? "ml-gutter-md text-label-sm border-l-2 border-light-outline-variant" : ""} ${tone}`}
          >
            <span className="flex items-center gap-gutter-sm">
              <Icon name={item.icon} className="text-title-lg" />
              <span>{item.label}</span>
            </span>
            {item.badge !== undefined && item.badge > 0 ? (
              <span className="px-gutter-sm py-gutter-xs rounded-full bg-primary-yellow text-light-on-secondary font-label text-label-sm tabular-nums">
                {item.badge}
              </span>
            ) : null}
          </Link>
        );
      })}
    </>
  );
}

/**
 * Sidebar + content frame shared by the admin and manager areas. On screens
 * below `lg` the sidebar collapses into a top bar with a slide-in menu.
 */
export function DashboardShell({
  navLabel,
  items,
  active,
  brand,
  compactBrand,
  account,
  children,
}: DashboardShellProps) {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const drawerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const previous =
      document.activeElement instanceof HTMLElement ? document.activeElement : triggerRef.current;
    const selector = 'button:not(:disabled), a[href], [tabindex="0"]';
    const focusable = () =>
      Array.from(drawerRef.current?.querySelectorAll<HTMLElement>(selector) ?? []).filter(
        (el) => el.getClientRects().length > 0,
      );
    (focusable()[0] ?? drawerRef.current)?.focus();

    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        setOpen(false);
        return;
      }
      if (e.key !== "Tab") return;
      const elements = focusable();
      const first = elements[0];
      const last = elements[elements.length - 1];
      if (!first || !last) return;
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      if (previous?.isConnected) previous.focus();
    };
  }, [open]);

  const accountLink = account ? (
    <Link
      to={account.logoutTo}
      aria-label={`Logout ${account.name}`}
      onClick={() => {
        void authService.logout();
      }}
      className="min-h-11 pt-gutter-md border-t border-light-outline-variant flex items-center justify-between text-light-on-surface-variant hover:text-light-primary"
    >
      <div>
        <span className="font-label text-label-lg text-light-on-surface block">{account.name}</span>
        <span className="font-body text-body-sm">{account.role}</span>
      </div>
      <Icon name="logout" className="text-title-lg" />
    </Link>
  ) : null;

  return (
    <div className="bg-light-surface text-light-on-surface font-body antialiased min-h-screen flex flex-col lg:flex-row">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:px-gutter-md focus:py-gutter-xs focus:rounded-full focus:bg-primary-yellow focus:text-light-on-secondary font-label text-label-md shadow-md"
      >
        Skip to main content
      </a>
      <aside className="hidden lg:flex flex-col justify-between w-64 min-h-screen lg:sticky lg:top-0 lg:max-h-screen lg:overflow-y-auto bg-light-surface-lowest border-r border-light-outline-variant p-gutter-lg shrink-0">
        <div className="flex flex-col gap-gutter-lg">
          {brand}
          <nav aria-label={navLabel} className="flex flex-col gap-gutter-xs">
            <NavList items={items} active={active} />
          </nav>
        </div>
        {accountLink}
      </aside>

      {/* Compact bar for tablets and phones */}
      <div className="lg:hidden sticky top-0 z-40 flex items-center justify-between bg-light-surface-lowest border-b border-light-outline-variant px-gutter-md py-gutter-sm">
        {compactBrand ?? brand}
        <button
          ref={triggerRef}
          type="button"
          onClick={() => setOpen(true)}
          aria-label="Open menu"
          aria-expanded={open}
          aria-controls="dashboard-mobile-drawer"
          className="w-10 h-10 rounded-full bg-light-surface flex items-center justify-center text-light-on-surface"
        >
          <Icon name="menu" className="text-headline-md" />
        </button>
      </div>

      {open ? (
        <div
          id="dashboard-mobile-drawer"
          ref={drawerRef}
          tabIndex={-1}
          className="lg:hidden fixed inset-0 z-50 flex"
          role="dialog"
          aria-modal="true"
          aria-label={navLabel}
        >
          <button
            type="button"
            aria-label="Close menu"
            className="absolute inset-0 bg-primary-text/50"
            onClick={() => setOpen(false)}
          />
          <div className="relative flex flex-col justify-between w-72 max-w-[85vw] h-full overflow-y-auto bg-light-surface-lowest p-gutter-lg shadow-xl">
            <div className="flex flex-col gap-gutter-lg">
              <div className="flex items-center justify-between">
                {compactBrand ?? brand}
                <button
                  type="button"
                  aria-label="Close menu"
                  onClick={() => setOpen(false)}
                  className="w-9 h-9 rounded-full bg-light-surface flex items-center justify-center"
                >
                  <Icon name="close" className="text-title-lg" />
                </button>
              </div>
              <nav aria-label={`${navLabel} (mobile)`} className="flex flex-col gap-gutter-xs">
                <NavList items={items} active={active} onNavigate={() => setOpen(false)} />
              </nav>
            </div>
            {accountLink ? <div className="mt-gutter-lg">{accountLink}</div> : null}
          </div>
        </div>
      ) : null}

      <div id="main-content" tabIndex={-1} className="flex-1 flex flex-col min-w-0">
        {children}
      </div>
    </div>
  );
}
