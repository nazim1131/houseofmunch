import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { Route as AccountRoute } from "@/routes/account";
import { authService } from "@/services/auth-service";

const mockNavigate = vi.fn();

vi.mock("@tanstack/react-router", async () => {
  const actual =
    await vi.importActual<typeof import("@tanstack/react-router")>("@tanstack/react-router");
  return {
    ...actual,
    useNavigate: () => mockNavigate,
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

describe("My Account Page Redesign", () => {
  beforeEach(() => {
    vi.stubEnv("VITE_API_BASE_URL", "http://localhost:3000/api/v1");
    mockNavigate.mockReset();
    Element.prototype.scrollIntoView = vi.fn();
  });

  afterEach(() => {
    authService.clearLocalSession();
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("renders sidebar, empty addresses illustration, profile summary with unverified state, edit/default/delete address, and logout", async () => {
    let addressList = [
      {
        id: "addr-1",
        label: "Home",
        address: "14 MG Road, Indiranagar",
        landmark: "Near Metro",
        contact: "+916306536528",
        isDefault: false,
      },
      {
        id: "addr-2",
        label: "Office",
        address: "22 Residency Road",
        landmark: "2nd Floor",
        contact: "+916306536528",
        isDefault: true,
      },
    ];

    const fetchMock = vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
      const url = String(input);
      const method = init?.method ?? "GET";
      if (url.endsWith("/auth/me") && method === "GET") {
        return new Response(
          JSON.stringify({
            id: "cust-nz",
            name: "Naheed Zahra",
            email: "nahidzahra54@gmail.com",
            phone: "+916306536528",
            emailVerified: false,
            phoneVerified: false,
            role: "customer",
            roleLabel: "Customer",
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }
      if (url.endsWith("/auth/me/addresses") && method === "GET") {
        return new Response(JSON.stringify(addressList), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }
      if (url.endsWith("/auth/me/addresses/addr-1") && method === "PATCH") {
        const body = JSON.parse(String(init?.body ?? "{}")) as {
          label?: string;
          isDefault?: boolean;
        };
        addressList = addressList.map((a) =>
          a.id === "addr-1" ? { ...a, ...body } : body.isDefault ? { ...a, isDefault: false } : a,
        );
        return new Response(JSON.stringify(addressList), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }
      if (url.endsWith("/auth/me/addresses/addr-2") && method === "DELETE") {
        addressList = addressList.filter((a) => a.id !== "addr-2");
        return new Response(JSON.stringify(addressList), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }
      if (url.endsWith("/auth/me/notification-preferences") && method === "GET") {
        return new Response(
          JSON.stringify({
            smsOptIn: false,
            whatsappOptIn: false,
            smsProviderConfigured: false,
            whatsappProviderConfigured: false,
            emailNotificationsActive: true,
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }
      if (url.endsWith("/auth/logout") && method === "POST") {
        return new Response(JSON.stringify({ message: "Logged out" }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }
      return new Response(JSON.stringify({}), { status: 404 });
    });

    const AccountComponent = AccountRoute.options.component!;
    render(<AccountComponent />);

    // Heading & subtitle
    expect(await screen.findByRole("heading", { name: "My Account" })).toBeInTheDocument();
    expect(
      screen.getByText(/Manage your profile, addresses and account settings\./i),
    ).toBeInTheDocument();

    // Profile summary with actual backend name, phone, initials, and Email Unverified status
    expect(await screen.findByRole("heading", { name: "Naheed Zahra" })).toBeInTheDocument();
    expect(screen.getByText("NZ")).toBeInTheDocument();
    expect(screen.getByText("Email Unverified")).toBeInTheDocument();

    // Navigation items: My Orders link, Saved Addresses switch, mobile drawer toggle
    const ordersLinks = screen.getAllByRole("link", { name: /my orders/i });
    expect(ordersLinks[0]).toHaveAttribute("href", "/orders");

    const savedAddrNavBtn = screen.getByRole("button", { name: /saved addresses/i });
    fireEvent.click(savedAddrNavBtn);
    expect(savedAddrNavBtn).toHaveAttribute("aria-current", "page");

    // Set default address and edit address
    expect(await screen.findByText("14 MG Road, Indiranagar")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Set Home as default address" }));
    await waitFor(() => {
      expect(screen.getByText("Home (Default)")).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole("button", { name: "Edit Home address" }));
    fireEvent.change(screen.getByLabelText("Label"), { target: { value: "Primary Home" } });
    fireEvent.click(screen.getByRole("button", { name: "Save Address" }));
    expect(await screen.findByText("Primary Home (Default)")).toBeInTheDocument();

    // Delete second address
    fireEvent.click(screen.getByRole("button", { name: "Delete Office address" }));
    await waitFor(() => {
      expect(screen.queryByText("22 Residency Road")).toBeNull();
    });

    // Delete Account copy
    expect(
      screen.getByText(
        /Permanently remove your account, saved profile and address data\. This action cannot be undone\./i,
      ),
    ).toBeInTheDocument();

    // Mobile drawer toggle opens and closes
    const drawerTrigger = screen.getByRole("button", { name: /open account navigation/i });
    fireEvent.click(drawerTrigger);
    expect(screen.getByRole("button", { name: /close account navigation/i })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /close account navigation/i }));

    // Logout calls API and navigates to /login
    await act(async () => {
      fireEvent.click(screen.getAllByRole("button", { name: /^logout$/i })[0]!);
    });
    await waitFor(() => {
      expect(mockNavigate).toHaveBeenCalledWith({ to: "/login" });
    });
    expect(fetchMock.mock.calls.some(([u]) => String(u).endsWith("/auth/logout"))).toBe(true);
  });

  it("shows empty address state with No Addresses Saved Yet when backend returns empty list", async () => {
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith("/auth/me")) {
        return new Response(
          JSON.stringify({
            id: "cust-nz",
            name: "Naheed Zahra",
            email: "nahidzahra54@gmail.com",
            phone: "+916306536528",
            emailVerified: true,
            phoneVerified: false,
            role: "customer",
            roleLabel: "Customer",
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }
      if (url.endsWith("/auth/me/addresses")) {
        return new Response(JSON.stringify([]), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }
      if (url.endsWith("/auth/me/notification-preferences")) {
        return new Response(
          JSON.stringify({
            smsOptIn: false,
            whatsappOptIn: false,
            smsProviderConfigured: false,
            whatsappProviderConfigured: false,
            emailNotificationsActive: true,
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }
      return new Response(JSON.stringify({}), { status: 404 });
    });

    const AccountComponent = AccountRoute.options.component!;
    render(<AccountComponent />);

    expect(await screen.findByText("Email Verified")).toBeInTheDocument();
    expect(
      await screen.findByRole("heading", { name: "No Addresses Saved Yet" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Add a delivery address to get started.")).toBeInTheDocument();
  });
});
