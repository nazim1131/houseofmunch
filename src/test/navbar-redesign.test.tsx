import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { StorefrontHeader } from "@/components/layout/StorefrontHeader";
import { Route as HomeRoute } from "@/routes/index";
import { Route as MenuRoute } from "@/routes/menu";
import { Route as ContactRoute } from "@/routes/contact";
import { Route as AccountRoute } from "@/routes/account";
import { cartActions } from "@/stores/cart-store";
import { menuStore } from "@/stores/menu-store";
import { categories, products } from "@/mocks/menu";

vi.mock("@tanstack/react-router", async () => {
  const actual =
    await vi.importActual<typeof import("@tanstack/react-router")>("@tanstack/react-router");
  return {
    ...actual,
    useNavigate: () => vi.fn(),
    Link: ({
      children,
      to,
      ...rest
    }: {
      children: React.ReactNode;
      to: string;
      [key: string]: unknown;
    }) => (
      <a href={to} {...rest}>
        {children}
      </a>
    ),
  };
});

describe("Global Customer Navbar Redesign", () => {
  beforeEach(() => {
    cartActions.clear();
  });

  afterEach(() => {
    cleanup();
    cartActions.clear();
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("renders crimson wavy navbar, white circular logo badge, nav links with dynamic active pill, decorative doodles, and live white Cart pill", () => {
    menuStore.set({ categories, products });

    const { rerender } = render(<StorefrontHeader active="contact" />);

    const header = document.querySelector("header");
    expect(header).toHaveClass("sticky", "top-0", "z-40");

    // Brand section with circular white badge and House of Munch text
    const brandImg = screen.getByRole("img", { name: "House Of Munch" });
    expect(brandImg).toHaveAttribute("src", "/images/HomLogo.png");
    expect(brandImg.parentElement).toHaveClass("rounded-full", "bg-light-surface-lowest");
    expect(screen.getByText("House of Munch")).toBeInTheDocument();

    // Primary links and dynamic active yellow pill on Contact
    const homeLink = screen.getByRole("link", { name: "Home" });
    const menuLink = screen.getByRole("link", { name: "Menu" });
    const contactLink = screen.getByRole("link", { name: "Contact" });
    const accountLink = screen.getByRole("link", { name: "Account" });

    expect(homeLink).toHaveAttribute("href", "/");
    expect(menuLink).toHaveAttribute("href", "/menu");
    expect(contactLink).toHaveAttribute("href", "/contact");
    expect(accountLink).toHaveAttribute("href", "/account");

    expect(contactLink).toHaveAttribute("aria-current", "page");
    expect(contactLink).toHaveClass("bg-primary-yellow");
    expect(homeLink).not.toHaveAttribute("aria-current");
    expect(menuLink).not.toHaveAttribute("aria-current");
    expect(accountLink).not.toHaveAttribute("aria-current");

    // Switch active route -> active pill follows automatically
    rerender(<StorefrontHeader active="menu" />);
    expect(screen.getByRole("link", { name: "Menu" })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("link", { name: "Menu" })).toHaveClass("bg-primary-yellow");
    expect(screen.getByRole("link", { name: "Contact" })).not.toHaveAttribute("aria-current");

    // White Cart pill with red icon + live dynamic cart count
    const cartLink = screen.getByRole("link", { name: "Cart, 0 items" });
    expect(cartLink).toHaveAttribute("href", "/cart");
    expect(cartLink).toHaveClass("bg-white", "text-primary-red");

    const sampleProduct = products[0]!;
    act(() => {
      cartActions.add(sampleProduct.id, [], 2);
    });
    expect(screen.getByRole("link", { name: "Cart, 2 items" })).toBeInTheDocument();

    // Mobile drawer reveals all navigation links with icons
    const openMenuBtn = screen.getByRole("button", { name: "Open menu" });
    fireEvent.click(openMenuBtn);
    const mobileNav = screen.getByRole("navigation", { name: "Mobile navigation" });
    expect(mobileNav).toBeInTheDocument();
    expect(screen.getAllByRole("link", { name: "Home" })).toHaveLength(2);
    expect(screen.getAllByRole("link", { name: "Menu" })).toHaveLength(2);
    expect(screen.getAllByRole("link", { name: "Contact" })).toHaveLength(2);
    expect(screen.getAllByRole("link", { name: "Account" })).toHaveLength(2);
  });

  it("mounts the unified StorefrontHeader across Home, Menu, Contact, and Account with accurate active link", () => {
    vi.stubEnv("VITE_API_BASE_URL", "");

    const cases = [
      { Component: HomeRoute.options.component!, expectedActive: "Home" },
      { Component: MenuRoute.options.component!, expectedActive: "Menu" },
      { Component: ContactRoute.options.component!, expectedActive: "Contact" },
      { Component: AccountRoute.options.component!, expectedActive: "Account" },
    ] as const;

    for (const { Component, expectedActive } of cases) {
      const view = render(<Component />);
      const primaryNav = screen.getByRole("navigation", { name: "Primary navigation" });
      const activeNav = within(primaryNav).getByRole("link", { name: expectedActive });
      expect(activeNav).toHaveAttribute("aria-current", "page");
      expect(activeNav).toHaveClass("bg-primary-yellow");
      view.unmount();
    }
  });
});
