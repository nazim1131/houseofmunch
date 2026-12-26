import { afterEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { Route as AdminSettingsRoute } from "@/routes/admin.settings";
import { Route as HomeRoute } from "@/routes/index";
import { isStoreOpenNow, formatKitchenAddress } from "@/lib/store-hours";
import { publicSettingsService } from "@/services/public-settings-service";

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

describe("Store Settings -> Public Website Integration", () => {
  afterEach(() => {
    publicSettingsService.invalidateCache();
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("computes open/closed status cleanly using Asia/Kolkata schedule & manual switch", () => {
    // 10:59 AM IST == 05:29 UTC (Closed before 11:00 AM open)
    expect(
      isStoreOpenNow(
        {
          storeOpen: true,
          manualStoreOpen: true,
          openingTime: "11:00 AM",
          closingTime: "11:30 PM",
        },
        new Date("2026-12-16T05:29:00Z"),
      ),
    ).toBe(false);

    // 11:00 AM IST == 05:30 UTC (Open within 11:00 AM - 11:30 PM)
    expect(
      isStoreOpenNow(
        {
          storeOpen: true,
          manualStoreOpen: true,
          openingTime: "11:00 AM",
          closingTime: "11:30 PM",
        },
        new Date("2026-12-16T05:30:00Z"),
      ),
    ).toBe(true);

    // 11:30 PM IST == 18:00 UTC (Closed at closing time)
    expect(
      isStoreOpenNow(
        {
          storeOpen: true,
          manualStoreOpen: true,
          openingTime: "11:00 AM",
          closingTime: "11:30 PM",
        },
        new Date("2026-12-16T18:00:00Z"),
      ),
    ).toBe(false);

    // Manual override closed wins even during open schedule
    expect(
      isStoreOpenNow(
        {
          storeOpen: false,
          manualStoreOpen: false,
          openingTime: "11:00 AM",
          closingTime: "11:30 PM",
        },
        new Date("2026-12-16T07:00:00Z"),
      ),
    ).toBe(false);

    expect(
      formatKitchenAddress({
        addressLine1: "Shop 4, Main Market",
        addressLine2: "",
        city: "Noida",
        state: "Uttar Pradesh",
        pinCode: "201301",
        country: "India",
      }),
    ).toBe("Shop 4, Main Market, Noida, Uttar Pradesh, 201301, India");
  });

  it("saves full Kitchen Address, support contact, and hours from Admin Settings and updates public Find Our Central Kitchen", async () => {
    vi.stubEnv("VITE_API_BASE_URL", "http://localhost:3000/api/v1");

    let savedRecord = {
      storeOpen: true,
      manualStoreOpen: true,
      withinScheduledHours: true,
      timezone: "Asia/Kolkata",
      businessName: "House Of Munch",
      supportPhone: "",
      supportEmail: "",
      addressLine1: "",
      addressLine2: "",
      city: "",
      state: "",
      pinCode: "",
      country: "India",
      kitchenAddress: "",
      openingTime: "",
      closingTime: "",
      maxPrepExtensionMinutes: 10,
      taxConfigured: true,
      taxRatePercent: 5,
      taxLabel: "GST",
      taxShortLabel: "GST",
      autoAcceptPaidOrders: true,
      deliveryMode: "EXTERNAL_PARTNER",
      deliveryNotes: "",
      configurationGaps: [],
    };

    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
      if (url.includes("/admin/settings") && init?.method === "PATCH") {
        const body = JSON.parse(String(init.body ?? "{}"));
        const kitchenAddress = [
          body.addressLine1 ?? "",
          body.addressLine2 ?? "",
          body.city ?? "",
          body.state ?? "",
          body.pinCode ?? "",
          body.country ?? "India",
        ]
          .map((s: string) => s.trim())
          .filter(Boolean)
          .join(", ");
        savedRecord = {
          ...savedRecord,
          ...body,
          supportEmail: (body.supportEmail ?? "").toLowerCase(),
          kitchenAddress,
        };
        return new Response(JSON.stringify(savedRecord), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }
      if (url.includes("/admin/settings")) {
        return new Response(JSON.stringify(savedRecord), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }
      if (url.includes("/settings/public")) {
        return new Response(
          JSON.stringify({
            storeOpen: savedRecord.storeOpen,
            manualStoreOpen: savedRecord.manualStoreOpen,
            withinScheduledHours: savedRecord.withinScheduledHours,
            timezone: "Asia/Kolkata",
            businessName: savedRecord.businessName,
            openingTime: savedRecord.openingTime,
            closingTime: savedRecord.closingTime,
            supportPhone: savedRecord.supportPhone,
            supportEmail: savedRecord.supportEmail,
            addressLine1: savedRecord.addressLine1,
            addressLine2: savedRecord.addressLine2,
            city: savedRecord.city,
            state: savedRecord.state,
            pinCode: savedRecord.pinCode,
            country: savedRecord.country,
            kitchenAddress: savedRecord.kitchenAddress,
            deliveryMode: "EXTERNAL_PARTNER",
            taxConfigured: true,
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }
      if (url.includes("/menu/categories")) {
        return new Response(JSON.stringify([]), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }
      if (url.includes("/menu/products")) {
        return new Response(JSON.stringify({ items: [], total: 0, page: 1, limit: 100 }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }
      return new Response(JSON.stringify({}), { status: 200 });
    });

    vi.stubGlobal("fetch", fetchMock);

    const AdminSettingsPage = AdminSettingsRoute.options.component!;
    const { unmount } = render(<AdminSettingsPage />);

    await waitFor(() => {
      expect(screen.getByLabelText("Address Line 1")).toBeInTheDocument();
    });

    fireEvent.change(screen.getByLabelText("Support Phone"), {
      target: { value: "+91 98111 22233" },
    });
    fireEvent.change(screen.getByLabelText("Support Email"), {
      target: { value: "care@houseofmunch.in" },
    });
    fireEvent.change(screen.getByLabelText("Opening Time"), {
      target: { value: "12:00 AM" },
    });
    fireEvent.change(screen.getByLabelText("Closing Time"), {
      target: { value: "11:59 PM" },
    });
    fireEvent.change(screen.getByLabelText("Address Line 1"), {
      target: { value: "Plot 18, Spice Street" },
    });
    fireEvent.change(screen.getByLabelText("Address Line 2 (Optional)"), {
      target: { value: "Near Metro Plaza" },
    });
    fireEvent.change(screen.getByLabelText("City"), {
      target: { value: "Noida" },
    });
    fireEvent.change(screen.getByLabelText("State"), {
      target: { value: "Uttar Pradesh" },
    });
    fireEvent.change(screen.getByLabelText("PIN Code"), {
      target: { value: "201301" },
    });

    fireEvent.click(screen.getByRole("button", { name: /Save Store Settings/i }));

    await waitFor(() => {
      expect(savedRecord.kitchenAddress).toBe(
        "Plot 18, Spice Street, Near Metro Plaza, Noida, Uttar Pradesh, 201301, India",
      );
    });
    unmount();

    const HomePage = HomeRoute.options.component!;
    render(<HomePage />);

    await waitFor(() => {
      expect(
        screen.getByText(
          /Plot 18, Spice Street, Near Metro Plaza, Noida, Uttar Pradesh, 201301, India/i,
        ),
      ).toBeInTheDocument();
    });
    expect(screen.getByText(/12:00 AM – 11:59 PM IST/i)).toBeInTheDocument();
    expect(screen.getByText(/care@houseofmunch\.in/i)).toBeInTheDocument();
    expect(screen.getByText(/\+91 98111 22233/i)).toBeInTheDocument();
    expect(screen.queryByText(/\[Configure/i)).toBeNull();
  });

  it("hides unconfigured support fields cleanly and never renders developer placeholders", async () => {
    vi.stubEnv("VITE_API_BASE_URL", "http://localhost:3000/api/v1");
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        const url =
          typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
        if (url.includes("/settings/public")) {
          return new Response(
            JSON.stringify({
              storeOpen: false,
              manualStoreOpen: false,
              withinScheduledHours: null,
              timezone: "Asia/Kolkata",
              businessName: "House Of Munch",
              openingTime: "",
              closingTime: "",
              supportPhone: "",
              supportEmail: "",
              addressLine1: "",
              addressLine2: "",
              city: "",
              state: "",
              pinCode: "",
              country: "India",
              kitchenAddress: "",
              deliveryMode: "EXTERNAL_PARTNER",
              taxConfigured: false,
            }),
            { status: 200, headers: { "Content-Type": "application/json" } },
          );
        }
        if (url.includes("/menu/categories")) {
          return new Response(JSON.stringify([]), { status: 200 });
        }
        if (url.includes("/menu/products")) {
          return new Response(JSON.stringify({ items: [], total: 0, page: 1, limit: 100 }), {
            status: 200,
          });
        }
        return new Response(JSON.stringify({}), { status: 200 });
      }),
    );

    const HomePage = HomeRoute.options.component!;
    render(<HomePage />);

    await waitFor(() => {
      expect(screen.getByText(/Kitchen address coming soon/i)).toBeInTheDocument();
    });
    expect(screen.getByText(/Kitchen Closed/i)).toBeInTheDocument();
    expect(screen.queryByText(/Support:/i)).toBeNull();
    expect(screen.queryByText(/11:00 AM/i)).toBeNull();
    expect(screen.queryByText(/\[Configure/i)).toBeNull();
  });
});
