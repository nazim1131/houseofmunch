import { afterEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { StorefrontHeader } from "@/components/layout/StorefrontHeader";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { ProductCard } from "@/components/storefront/ProductCard";
import { Route as AdminLoginRoute } from "@/routes/admin.login";
import { Route as ManagerLoginRoute } from "@/routes/manager.login";
import { Route as ManagerSettingsRoute } from "@/routes/manager.settings";
import { products, categories } from "@/mocks/menu";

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

describe("Phase 4 accessibility, keyboard dialogs, and form controls", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("renders a skip-to-main-content link and closes the mobile menu on Escape restoring focus", () => {
    render(<StorefrontHeader active="menu" />);
    const skip = screen.getByRole("link", { name: "Skip to main content" });
    expect(skip.getAttribute("href")).toBe("#main-content");

    const toggle = screen.getByRole("button", { name: "Open menu" });
    expect(toggle.getAttribute("aria-controls")).toBe("mobile-nav");
    fireEvent.click(toggle);
    expect(screen.getByRole("navigation", { name: "Mobile navigation" })).toBeTruthy();

    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.queryByRole("navigation", { name: "Mobile navigation" })).toBeNull();
    expect(document.activeElement).toBe(toggle);
  });

  it("manages focus, Escape closing, and skip-link target inside DashboardShell", () => {
    render(
      <DashboardShell
        navLabel="Admin sections"
        items={[
          { key: "dashboard", label: "Dashboard", icon: "dashboard", to: "/admin/dashboard" },
        ]}
        active="dashboard"
        brand={<span>Brand</span>}
      >
        <main>
          <h1>Overview</h1>
        </main>
      </DashboardShell>,
    );

    const skip = screen.getByRole("link", { name: "Skip to main content" });
    expect(skip.getAttribute("href")).toBe("#main-content");
    expect(document.getElementById("main-content")).toBeTruthy();

    const trigger = screen.getByRole("button", { name: "Open menu" });
    expect(trigger.getAttribute("aria-controls")).toBe("dashboard-mobile-drawer");
    trigger.focus();
    fireEvent.click(trigger);

    const drawer = screen.getByRole("dialog", { name: "Admin sections" });
    expect(drawer).toBeTruthy();
    expect(drawer.contains(document.activeElement)).toBe(true);

    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.queryByRole("dialog", { name: "Admin sections" })).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });

  it("gives ProductCard image links and dietary markers descriptive accessible names", () => {
    render(<ProductCard product={products[0]!} categories={categories} />);
    const imgLink = screen.getByRole("link", { name: `View ${products[0]!.name}` });
    expect(imgLink).toBeTruthy();
    const dietary = screen.getByRole("img", {
      name: products[0]!.veg ? "Vegetarian" : "Non-Vegetarian",
    });
    expect(dietary).toBeTruthy();
  });

  it("provides accessible Show/Hide password visibility toggles on Admin Login, Manager Login, and Manager Settings", () => {
    const AdminLogin = AdminLoginRoute.options.component!;
    const { unmount: unmountAdmin } = render(<AdminLogin />);
    const adminPassInput = screen.getByLabelText("Password");
    const adminToggle = screen.getByRole("button", { name: "Show password" });
    expect(adminPassInput.getAttribute("type")).toBe("password");
    expect(adminToggle.getAttribute("aria-pressed")).toBe("false");
    fireEvent.click(adminToggle);
    expect(adminPassInput.getAttribute("type")).toBe("text");
    expect(screen.getByRole("button", { name: "Hide password" }).getAttribute("aria-pressed")).toBe(
      "true",
    );
    unmountAdmin();

    const ManagerLogin = ManagerLoginRoute.options.component!;
    const { unmount: unmountMgr } = render(<ManagerLogin />);
    const mgrToggle = screen.getByRole("button", { name: "Show password" });
    fireEvent.click(mgrToggle);
    expect(screen.getByLabelText("Password").getAttribute("type")).toBe("text");
    unmountMgr();

    const ManagerSettings = ManagerSettingsRoute.options.component!;
    render(<ManagerSettings />);
    const curToggle = screen.getByRole("button", { name: "Show current password" });
    const newToggle = screen.getByRole("button", { name: "Show new password" });
    fireEvent.click(curToggle);
    fireEvent.click(newToggle);
    expect(screen.getByLabelText("Current Password").getAttribute("type")).toBe("text");
    expect(screen.getByLabelText("New Password").getAttribute("type")).toBe("text");
  });
});
