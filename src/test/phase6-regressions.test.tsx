import { describe, expect, it, vi, afterEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { pricingService } from "@/services/pricing-service";
import { mapBackendProduct, mapOrderStatusToFrontend } from "@/services/backend-mappers";
import { customersService } from "@/services/admin-customers-service";
import { statusPillClass } from "@/stores/orders-store";
import { resolveImageUrl } from "@/lib/images";
import { sanitizeInternalRedirect } from "@/lib/route-guards";
import { siteContent } from "@/mocks/site-content";
import { storefrontPolicies } from "@/mocks/storefront-policies";
import { PaginationControls } from "@/components/common/PaginationControls";
import { OpsDialog } from "@/components/admin/OpsControls";
import { Route as AdminSettingsRoute } from "@/routes/admin.settings";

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

describe("Phase 6 Regression Suite", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("unwraps nested { items, quote, prepMinutes } response in pricingService.quoteFromBackend (BUG-20)", async () => {
    vi.stubEnv("VITE_API_BASE_URL", "http://localhost:3000/api/v1");
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            items: [],
            prepMinutes: 20,
            quote: {
              subtotal: 360,
              subtotalPaise: 36000,
              taxTotal: 18,
              taxTotalPaise: 1800,
              deliveryFee: 0,
              deliveryFeePaise: 0,
              total: 378,
              totalPaise: 37800,
              currency: "INR",
              taxLines: [
                {
                  id: "gst",
                  label: "GST (5%)",
                  shortLabel: "GST",
                  ratePercent: 5,
                  amount: 18,
                  amountPaise: 1800,
                },
              ],
              configurationGaps: [],
            },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        ),
      ),
    );
    const mapped = await pricingService.quoteFromBackend([
      { productId: "prod_1", addOnIds: [], quantity: 2 },
    ]);

    expect(mapped.subtotal).toBe(360);
    expect(mapped.taxTotal).toBe(18);
    expect(mapped.total).toBe(378);
    expect(mapped.taxLines).toHaveLength(1);
  });

  it("surfaces taxConfigured=false and configurationGaps when backend quote lacks tax configuration (BUG-20)", async () => {
    vi.stubEnv("VITE_API_BASE_URL", "http://localhost:3000/api/v1");
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            quote: {
              subtotal: 360,
              subtotalPaise: 36000,
              taxTotal: 0,
              taxTotalPaise: 0,
              deliveryFee: 0,
              deliveryFeePaise: 0,
              total: 360,
              totalPaise: 36000,
              currency: "INR",
              taxConfigured: false,
              taxLines: [],
              configurationGaps: ["Tax rate percentage is missing"],
            },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        ),
      ),
    );
    const quote = await pricingService.quoteFromBackend([
      { productId: "prod_1", addOnIds: [], quantity: 2 },
    ]);
    expect(quote.taxConfigured).toBe(false);
    expect(quote.taxTotal).toBe(0);
    expect(quote.total).toBe(360);
  });

  it("maps backend minSelections & maxSelections add-on limits onto Product addOnGroups (BUG-18)", () => {
    const product = mapBackendProduct({
      _id: "p1",
      id: "p1",
      slug: "smoky-paneer-kathi-roll",
      name: "Smoky Paneer Kathi Roll",
      categoryId: "rolls",
      categoryObjectId: "c1",
      description: "Desc",
      longDescription: "Long desc",
      price: 180,
      priceApproved: true,
      discountedPrice: null,
      veg: true,
      image: "",
      gallery: [],
      mediaAssets: [],
      defaultNote: "Regular size",
      prepMinutes: 15,
      available: true,
      featured: false,
      displayOrder: 1,
      pairsWith: [],
      addOnGroups: [
        {
          id: "g1",
          name: "Extras",
          required: false,
          minSelections: 0,
          maxSelections: 3,
          displayOrder: 1,
          active: true,
          options: [],
        },
      ],
      addOns: [],
    });

    expect(product.addOnGroups?.[0]).toMatchObject({
      minSelect: 0,
      maxSelect: 3,
    });
  });

  it("maps CANCELLED backend orders distinctly as 'Cancelled' instead of 'Rejected' (BUG-22)", () => {
    expect(mapOrderStatusToFrontend("CANCELLED")).toBe("Cancelled");
    expect(mapOrderStatusToFrontend("REJECTED")).toBe("Rejected");
    expect(statusPillClass("Cancelled")).toContain("bg-error");
  });

  it("resolves known image keys cleanly and returns empty string for unknown non-URL keys (BUG-11)", () => {
    expect(resolveImageUrl("heroKitchen")).toBe("/images/general/kitchen-chef.jpg");
    expect(resolveImageUrl("unknownMissingKey")).toBe("");
    expect(resolveImageUrl("https://res.cloudinary.com/demo/image/upload/v1/x.webp")).toBe(
      "https://res.cloudinary.com/demo/image/upload/v1/x.webp",
    );
  });

  it("sanitizes internal redirect targets and rejects external URLs (BUG-03, BUG-05, BUG-15, BUG-28)", () => {
    expect(sanitizeInternalRedirect("/admin/orders", "admin")).toBe("/admin/orders");
    expect(sanitizeInternalRedirect("/checkout", "customer")).toBe("/checkout");
    expect(sanitizeInternalRedirect("//evil.example.com", "customer")).toBeUndefined();
    expect(sanitizeInternalRedirect("https://evil.example.com/phish", "customer")).toBeUndefined();
    expect(sanitizeInternalRedirect("/admin/dashboard", "customer")).toBeUndefined();
    expect(sanitizeInternalRedirect(undefined, "customer")).toBeUndefined();
  });

  it("updates home/legal copy to match the 6 categories and Email OTP flow (BUG-01, BUG-04)", () => {
    expect(siteContent.home.categories.subtitle).toContain("Six signature categories");
    expect(siteContent.home.categories.allItemsLabel).not.toContain("49");
    expect(storefrontPolicies.privacy.sections[1]?.text).toContain("email-OTP-verified");
    expect(storefrontPolicies.privacy.sections[2]?.text).not.toContain(
      "mobile logins via single-use OTP",
    );
    expect(storefrontPolicies.terms.sections[1]?.text).toContain("email OTP authentication");
  });

  it("renders >=44px touch targets and non-overlapping rows select in PaginationControls (BUG-24, BUG-27)", () => {
    render(
      <PaginationControls
        page={1}
        pageSize={10}
        totalItems={25}
        totalPages={3}
        startIndex={1}
        endIndex={10}
        onPageChange={() => {}}
        onPageSizeChange={() => {}}
        itemLabel="orders"
      />,
    );

    const select = screen.getByLabelText("Rows per page for orders");
    expect(select.className).toContain("min-h-11");
    expect(select.className).toContain("pr-8");
    expect(screen.getByRole("button", { name: "Previous" }).className).toContain("min-h-11");
    expect(screen.getByRole("button", { name: "Next" }).className).toContain("min-h-11");
  });

  it("renders Support Email input field on Admin Settings screen (BUG-14)", () => {
    const Page = AdminSettingsRoute.options.component!;
    render(<Page />);

    const emailInput = screen.getByLabelText("Support Email");
    expect(emailInput).toBeInTheDocument();
    expect(emailInput).toHaveAttribute("type", "email");
    fireEvent.change(emailInput, { target: { value: "support@houseofmunch.in" } });
    expect((emailInput as HTMLInputElement).value).toBe("support@houseofmunch.in");
  });

  it("replaces demo-workspace copy in OpsDialog when backend API is configured (BUG-06, BUG-08)", () => {
    vi.stubEnv("VITE_API_BASE_URL", "http://localhost:3000/api/v1");
    render(
      <OpsDialog title="Edit Category" onClose={() => {}}>
        <div>Form Content</div>
      </OpsDialog>,
    );

    expect(
      screen.getByText(/Live workspace — changes sync with the House of Munch backend/i),
    ).toBeInTheDocument();
    expect(screen.queryByText(/Demo workspace/i)).toBeNull();
  });

  it("maps backend admin customer list, wrapped customer detail, and status mutations (BUG-12)", async () => {
    vi.stubEnv("VITE_API_BASE_URL", "http://localhost:3000/api/v1");
    const fetchMock = vi.fn((input: RequestInfo | URL) => {
      const url = typeof input === "string" ? input : input.toString();
      if (url.endsWith("/admin/customers?page=1&limit=100")) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              items: [
                {
                  id: "cust_99",
                  name: "Nazim",
                  email: "nazim@example.com",
                  phone: "+918447240204",
                  status: "ACTIVE",
                  emailVerified: true,
                  phoneVerified: false,
                  ordersCount: 4,
                  paidOrdersCount: 3,
                  totalSpend: 1250,
                  lastOrderNumber: "HOM-1004",
                },
              ],
              total: 1,
              page: 1,
              limit: 100,
              totalPages: 1,
            }),
            { status: 200, headers: { "Content-Type": "application/json" } },
          ),
        );
      }
      if (url.endsWith("/admin/customers/cust_99")) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              customer: {
                id: "cust_99",
                name: "Nazim",
                email: "nazim@example.com",
                phone: "+918447240204",
                status: "ACTIVE",
                emailVerified: true,
                phoneVerified: false,
                ordersCount: 4,
                paidOrdersCount: 3,
                totalSpend: 1250,
                lastOrderNumber: "HOM-1004",
              },
              recentOrders: [],
            }),
            { status: 200, headers: { "Content-Type": "application/json" } },
          ),
        );
      }
      if (url.endsWith("/admin/customers/cust_99/status")) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              id: "cust_99",
              name: "Nazim",
              email: "nazim@example.com",
              phone: "+918447240204",
              status: "DISABLED",
              emailVerified: true,
              phoneVerified: false,
              ordersCount: 4,
              paidOrdersCount: 3,
              totalSpend: 1250,
            }),
            { status: 200, headers: { "Content-Type": "application/json" } },
          ),
        );
      }
      return Promise.resolve(new Response(JSON.stringify({}), { status: 404 }));
    });
    vi.stubGlobal("fetch", fetchMock);

    const list = await customersService.listCustomers();
    expect(list.items[0]).toMatchObject({
      id: "cust_99",
      totalOrders: 4,
      totalSpending: 1250,
      emailVerified: true,
      phoneVerified: false,
    });

    const detail = await customersService.getCustomer("cust_99");
    expect(detail.id).toBe("cust_99");
    expect(detail.totalOrders).toBe(4);
    expect(detail.totalSpending).toBe(1250);
    expect(detail.recentOrders).toEqual([]);

    const disabled = await customersService.updateCustomerStatus("cust_99", "DISABLED");
    expect(disabled.status).toBe("DISABLED");
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining("/admin/customers/cust_99/status"),
      expect.objectContaining({ method: "PATCH" }),
    );
  });
});
