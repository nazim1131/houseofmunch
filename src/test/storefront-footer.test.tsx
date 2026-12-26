import { afterEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { StorefrontFooter } from "@/components/layout/StorefrontFooter";
import { Route as HomeRoute } from "@/routes/index";
import { Route as MenuRoute } from "@/routes/menu";
import { Route as ProductRoute } from "@/routes/product.$productId";
import { Route as CartRoute } from "@/routes/cart";
import { Route as CheckoutRoute } from "@/routes/checkout";
import { Route as ContactRoute } from "@/routes/contact";
import { Route as OrdersRoute } from "@/routes/orders.index";
import { Route as OrderSuccessRoute } from "@/routes/order-success";
import { Route as TrackOrderRoute } from "@/routes/track-order";
import { Route as PrivacyRoute } from "@/routes/privacy-policy";
import { Route as TermsRoute } from "@/routes/terms";
import { Route as RefundRoute } from "@/routes/refund-policy";
import { AdminShell } from "@/components/layout/AdminShell";
import { ManagerShell } from "@/components/layout/ManagerShell";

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

describe("Global Storefront Footer redesign", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("renders Brand lockup, feature badges, Explore & Policies columns, dynamic copyright, and valid links", () => {
    const year = new Date().getFullYear();
    const { container } = render(<StorefrontFooter />);

    const footer = container.querySelector("footer");
    expect(footer).not.toBeNull();

    const logoHomeLink = screen.getByRole("link", { name: /House of Munch Home/i });
    expect(logoHomeLink).toHaveAttribute("href", "/");
    expect(screen.getByRole("img", { name: "House Of Munch" })).toHaveAttribute(
      "src",
      "/images/HomLogo.png",
    );

    expect(
      screen.getByText(/Dedicated online ordering platform for House of Munch Cloud Kitchen/i),
    ).toBeInTheDocument();
    expect(screen.getByText(/Secure/i)).toBeInTheDocument();
    expect(screen.getByText(/Reliable/i)).toBeInTheDocument();
    expect(screen.getByText(/Freshly/i)).toBeInTheDocument();

    // Explore links
    expect(screen.getByRole("link", { name: /^Home$/i })).toHaveAttribute("href", "/");
    expect(screen.getByRole("link", { name: /^Menu$/i })).toHaveAttribute("href", "/menu");
    expect(screen.getByRole("link", { name: /^Contact Us$/i })).toHaveAttribute("href", "/contact");
    expect(screen.getByRole("link", { name: /^Customer Sign In$/i })).toHaveAttribute(
      "href",
      "/login",
    );
    expect(screen.getByRole("link", { name: /^Create Account$/i })).toHaveAttribute(
      "href",
      "/register",
    );

    // Policies links
    expect(screen.getByRole("link", { name: /^Privacy Policy$/i })).toHaveAttribute(
      "href",
      "/privacy-policy",
    );
    expect(screen.getByRole("link", { name: /^Terms & Conditions$/i })).toHaveAttribute(
      "href",
      "/terms",
    );
    expect(screen.getByRole("link", { name: /^Cancellation & Refund Policy$/i })).toHaveAttribute(
      "href",
      "/refund-policy",
    );

    // Zero placeholder links
    for (const anchor of container.querySelectorAll("a")) {
      expect(anchor.getAttribute("href")).not.toBe("#");
    }

    expect(
      screen.getByText(new RegExp(`© ${year} House of Munch\\. All rights reserved\\.`, "i")),
    ).toBeInTheDocument();
    expect(screen.getByText(/Made with/i)).toBeInTheDocument();
    expect(screen.getByText(/in our kitchen/i)).toBeInTheDocument();
  });

  it.each([
    ["Home", HomeRoute.options.component!],
    ["Menu", MenuRoute.options.component!],
    ["Cart", CartRoute.options.component!],
    ["Checkout", CheckoutRoute.options.component!],
    ["Contact", ContactRoute.options.component!],
    ["Orders", OrdersRoute.options.component!],
    ["OrderSuccess", OrderSuccessRoute.options.component!],
    ["TrackOrder", TrackOrderRoute.options.component!],
    ["Privacy", PrivacyRoute.options.component!],
    ["Terms", TermsRoute.options.component!],
    ["Refund", RefundRoute.options.component!],
  ])("mounts the exact shared footer consistently on %s route", (_name, Page) => {
    const view = render(<Page />);
    expect(view.container.querySelector("footer")).not.toBeNull();
    expect(
      screen.getAllByRole("link", { name: /Cancellation & Refund Policy/i }).length,
    ).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText(/in our kitchen/i).length).toBeGreaterThanOrEqual(1);
    view.unmount();
  });

  it("mounts the shared footer on Product detail and never inside Admin/Manager shells", () => {
    // Product detail route when mocked param resolves
    vi.spyOn(ProductRoute, "useParams").mockReturnValue({
      productId: "double-smash-melt",
    } as never);
    const ProductPage = ProductRoute.options.component!;
    const prodView = render(<ProductPage />);
    expect(prodView.container.querySelector("footer")).not.toBeNull();
    expect(screen.getAllByText(/in our kitchen/i).length).toBeGreaterThanOrEqual(1);
    prodView.unmount();

    // Admin and Manager shells must keep their own dashboard layout without the customer footer.
    const adminView = render(
      <AdminShell active="dashboard">
        <div>Admin Workspace</div>
      </AdminShell>,
    );
    expect(adminView.container.querySelector("footer")).toBeNull();
    adminView.unmount();

    const mgrView = render(
      <ManagerShell active="dashboard">
        <div>Manager Workspace</div>
      </ManagerShell>,
    );
    expect(mgrView.container.querySelector("footer")).toBeNull();
    mgrView.unmount();
  });
});
