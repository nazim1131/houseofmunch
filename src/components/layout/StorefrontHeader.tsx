import { Link } from "@tanstack/react-router";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Icon } from "@/components/common/Icon";
import { BrandLogo } from "@/components/common/BrandLogo";
import { useCartCount } from "@/stores/cart-store";

export type StorefrontNavKey = "home" | "menu" | "contact" | "account";

const links: {
  key: StorefrontNavKey;
  label: string;
  icon: string;
  to: "/" | "/menu" | "/contact" | "/account";
}[] = [
  { key: "home", label: "Home", icon: "home", to: "/" },
  { key: "menu", label: "Menu", icon: "concierge_bell", to: "/menu" },
  { key: "contact", label: "Contact", icon: "mail", to: "/contact" },
  { key: "account", label: "Account", icon: "person", to: "/account" },
];

function NavbarBurgerDoodle() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 96 76"
      className="pointer-events-none select-none hidden xl:block absolute left-3 top-1/2 -translate-y-1/2 w-16 h-14 text-[#fff1d4]/20 -rotate-12 z-0"
      fill="none"
    >
      <path
        d="M14 34C14 18 30 8 48 8C66 8 82 18 82 34H14Z"
        stroke="currentColor"
        strokeWidth="2.5"
        strokeLinejoin="round"
      />
      <path
        d="M34 18H38M52 16H56M44 24H48M62 24H66"
        stroke="currentColor"
        strokeWidth="2.5"
        strokeLinecap="round"
      />
      <path
        d="M10 42C16 39 22 45 28 42C34 39 40 45 46 42C52 39 58 45 64 42C70 39 76 45 84 42"
        stroke="currentColor"
        strokeWidth="2.5"
        strokeLinecap="round"
      />
      <rect x="12" y="49" width="72" height="10" rx="5" stroke="currentColor" strokeWidth="2.5" />
      <path
        d="M16 60H80V62C80 67 75 71 69 71H27C21 71 16 67 16 62V60Z"
        stroke="currentColor"
        strokeWidth="2.5"
      />
    </svg>
  );
}

function NavbarFriesDoodle() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 64 78"
      className="pointer-events-none select-none hidden xl:block absolute right-3 top-1/2 -translate-y-1/2 w-12 h-14 text-[#fff1d4]/20 rotate-12 z-0"
      fill="none"
    >
      <path
        d="M14 28L12 10H19L21 28M23 28L23 6H30L30 28M33 28L35 8H42L40 28M42 28L47 12H53L48 28"
        stroke="currentColor"
        strokeWidth="2.4"
        strokeLinejoin="round"
      />
      <path
        d="M10 28H54L48 68C47.5 71 45 73 42 73H22C19 73 16.5 71 16 68L10 28Z"
        stroke="currentColor"
        strokeWidth="2.5"
        strokeLinejoin="round"
      />
      <path
        d="M24 46C28 50 36 50 40 46"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
    </svg>
  );
}

function NavbarWaveBorder() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 1440 34"
      preserveAspectRatio="none"
      className="pointer-events-none select-none block w-full h-4 sm:h-5 lg:h-6 -mt-px drop-shadow-[0_4px_8px_rgba(255,249,237,0.9)]"
      fill="none"
    >
      <path
        d="M0 14C135 28 290 8 465 14C645 20 795 16 970 10C1145 4 1295 26 1440 12V24C1295 36 1145 14 970 20C795 26 645 30 465 24C290 18 135 38 0 24V14Z"
        fill="#f5b900"
      />
      <path
        d="M0 0H1440V12C1295 26 1145 4 970 10C795 16 645 20 465 14C290 8 135 28 0 14V0Z"
        fill="#a6150d"
      />
    </svg>
  );
}

/** Official House Of Munch emblem + wordmark link home, used on storefront headers. */
export function BrandLink({ compact = false }: { compact?: boolean }) {
  return (
    <Link to="/" className="flex items-center gap-3 sm:gap-3.5 shrink-0 min-w-0">
      <BrandLogo
        variant="header"
        surface="red"
        compact={compact}
        className="lg:w-[68px] lg:h-[68px]"
      />
      <span className="font-display text-lg sm:text-xl lg:text-2xl font-bold text-white tracking-tight whitespace-nowrap">
        House of Munch
      </span>
    </Link>
  );
}

/**
 * White cart pill with red shopping bag icon and dynamic item count in red.
 */
export function CartButton({ compact: _compact = false }: { compact?: boolean }) {
  const count = useCartCount();
  return (
    <Link
      to="/cart"
      aria-label={`Cart, ${count} items`}
      className="min-h-11 inline-flex items-center gap-2.5 px-4 sm:px-5 py-2 rounded-full bg-white text-primary-red font-display text-sm sm:text-base font-bold shadow-sm hover:bg-warm-cream transition-colors duration-state-change shrink-0"
    >
      <Icon name="shopping_bag" className="text-lg sm:text-xl text-primary-red shrink-0" />
      <span className="tabular-nums text-primary-red">{count}</span>
    </Link>
  );
}

interface StorefrontHeaderProps {
  /** Highlights the matching nav link with the yellow pill. */
  active?: StorefrontNavKey;
  /** Replaces the cart pill on the right (pass `null` to show nothing). */
  right?: ReactNode;
  /** Account / Contact compact sizing flag retained for caller compatibility. */
  compact?: boolean;
}

/**
 * Shared crimson storefront navbar with organic wavy yellow bottom border,
 * food doodles, centered icon+label nav links, and white cart pill.
 */
export function StorefrontHeader({ active, right, compact = false }: StorefrontHeaderProps) {
  const [open, setOpen] = useState(false);
  const toggleRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        toggleRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <header className="sticky top-0 z-40 w-full overflow-x-clip">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:px-gutter-md focus:py-gutter-xs focus:rounded-full focus:bg-primary-yellow focus:text-light-on-secondary font-label text-label-md shadow-md"
      >
        Skip to main content
      </a>

      <div className="relative bg-gradient-to-b from-[#b81910] via-primary-red to-[#a6150d] text-white">
        <NavbarBurgerDoodle />
        <NavbarFriesDoodle />

        <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 xl:px-24 py-3 sm:py-4 lg:pt-6 lg:pb-5 min-h-[68px] lg:min-h-[114px] flex items-center justify-between gap-3 md:gap-4">
          <div className="flex items-center gap-4 xl:gap-6 shrink-0 min-w-0">
            <BrandLink compact={compact} />
            <span aria-hidden="true" className="hidden lg:block h-9 w-px bg-white/20 shrink-0" />
          </div>

          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center gap-1 lg:gap-3 xl:gap-5"
          >
            {links.map((l) => {
              const isActive = l.key === active;
              return (
                <Link
                  key={l.key}
                  to={l.to}
                  aria-current={isActive ? "page" : undefined}
                  className={`min-h-11 inline-flex items-center gap-2 rounded-full font-display text-sm lg:text-[15px] font-bold whitespace-nowrap transition-colors duration-state-change ${
                    isActive
                      ? "bg-primary-yellow text-[#23150e] px-4 lg:px-5 py-2 shadow-sm"
                      : "text-white hover:bg-white/10 px-3 lg:px-4 py-2"
                  }`}
                >
                  <Icon
                    name={l.icon}
                    className={`text-base lg:text-lg shrink-0 ${
                      isActive ? "text-[#23150e]" : "text-white"
                    }`}
                  />
                  <span>{l.label}</span>
                </Link>
              );
            })}
          </nav>

          <div className="flex items-center gap-2.5 lg:gap-4 shrink-0">
            <span aria-hidden="true" className="hidden lg:block h-9 w-px bg-white/20 shrink-0" />
            {right === undefined ? <CartButton compact={compact} /> : right}
            <button
              ref={toggleRef}
              type="button"
              className="md:hidden w-11 h-11 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center shrink-0"
              aria-label={open ? "Close menu" : "Open menu"}
              aria-expanded={open}
              aria-controls="mobile-nav"
              onClick={() => setOpen((v) => !v)}
            >
              <Icon name={open ? "close" : "menu"} className="text-2xl" />
            </button>
          </div>
        </div>

        {open ? (
          <nav
            id="mobile-nav"
            aria-label="Mobile navigation"
            className="relative z-10 md:hidden border-t border-white/15 px-4 py-3 flex flex-col gap-1.5"
          >
            {links.map((l) => {
              const isActive = l.key === active;
              return (
                <Link
                  key={l.key}
                  to={l.to}
                  aria-current={isActive ? "page" : undefined}
                  onClick={() => setOpen(false)}
                  className={`min-h-11 inline-flex items-center gap-2.5 px-4 py-2.5 rounded-full font-display text-base font-bold transition-colors ${
                    isActive ? "bg-primary-yellow text-[#23150e]" : "text-white hover:bg-white/10"
                  }`}
                >
                  <Icon
                    name={l.icon}
                    className={`text-lg shrink-0 ${isActive ? "text-[#23150e]" : "text-white"}`}
                  />
                  <span>{l.label}</span>
                </Link>
              );
            })}
          </nav>
        ) : null}
      </div>

      <NavbarWaveBorder />
    </header>
  );
}
