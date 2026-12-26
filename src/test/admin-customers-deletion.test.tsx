import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { Route as AdminCustomersRoute } from "@/routes/admin.customers";

vi.mock("@tanstack/react-router", async () => {
  const actual =
    await vi.importActual<typeof import("@tanstack/react-router")>("@tanstack/react-router");
  return {
    ...actual,
    useNavigate: () => vi.fn(),
    createFileRoute: () => (opts: { component: React.ComponentType }) => ({
      options: opts,
    }),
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

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

describe("Admin Customers Management — Direct Delete & Deletion Requests UI", () => {
  let customersDb: Array<{
    id: string;
    name: string;
    email: string;
    phone: string;
    status: "ACTIVE" | "DISABLED" | "PENDING_VERIFICATION";
    emailVerified: boolean;
    phoneVerified: boolean;
    ordersCount: number;
    paidOrdersCount: number;
    totalSpend: number;
    lastOrderNumber: string | null;
  }>;
  let requestsDb: Array<{
    id: string;
    customerId: string;
    customerName: string;
    customerEmail: string;
    customerPhone: string;
    status: "PENDING" | "APPROVED" | "REJECTED" | "COMPLETED";
    requestedAt: string;
    rejectionReason?: string;
    reviewedByName?: string;
  }>;

  beforeEach(() => {
    customersDb = [
      {
        id: "65f1b0000000000000000001",
        name: "Temp One",
        email: "temp1@example.in",
        phone: "+919876543210",
        status: "ACTIVE",
        emailVerified: true,
        phoneVerified: false,
        ordersCount: 0,
        paidOrdersCount: 0,
        totalSpend: 0,
        lastOrderNumber: null,
      },
      {
        id: "65f1b0000000000000000002",
        name: "Temp Two",
        email: "temp2@example.in",
        phone: "+919876543211",
        status: "ACTIVE",
        emailVerified: true,
        phoneVerified: false,
        ordersCount: 2,
        paidOrdersCount: 2,
        totalSpend: 540,
        lastOrderNumber: "HOM-9911",
      },
    ];
    requestsDb = [
      {
        id: "65f1c0000000000000000001",
        customerId: "65f1b0000000000000000001",
        customerName: "Temp One",
        customerEmail: "temp1@example.in",
        customerPhone: "+919876543210",
        status: "PENDING",
        requestedAt: "2026-12-21T10:00:00.000Z",
      },
    ];

    vi.stubEnv("VITE_API_BASE_URL", "https://api.houseofmunch.in/api/v1");
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
      const url = String(input);
      const method = init?.method ?? "GET";

      if (url.includes("/admin/customers/deletion-requests") && method === "GET") {
        const pendingCount = requestsDb.filter((r) => r.status === "PENDING").length;
        return jsonResponse({ items: requestsDb, pendingCount, total: requestsDb.length });
      }
      if (url.endsWith("/approve") && method === "POST") {
        const id = decodeURIComponent(
          url.split("/deletion-requests/")[1]?.replace(/\/approve$/, "") ?? "",
        );
        const req = requestsDb.find((r) => r.id === id);
        if (!req) return jsonResponse({ message: "Not found" }, 404);
        req.status = "COMPLETED";
        req.reviewedByName = "Owner Admin";
        customersDb = customersDb.filter((c) => c.id !== req.customerId);
        return jsonResponse({ alreadyCompleted: false, request: req });
      }
      if (url.endsWith("/reject") && method === "POST") {
        const id = decodeURIComponent(
          url.split("/deletion-requests/")[1]?.replace(/\/reject$/, "") ?? "",
        );
        const body = JSON.parse(String(init?.body ?? "{}")) as { reason?: string };
        const req = requestsDb.find((r) => r.id === id);
        if (!req) return jsonResponse({ message: "Not found" }, 404);
        req.status = "REJECTED";
        req.reviewedByName = "Owner Admin";
        if (body.reason) req.rejectionReason = body.reason;
        return jsonResponse(req);
      }
      if (url.includes("/admin/customers/") && method === "DELETE") {
        const id = decodeURIComponent(url.split("/admin/customers/")[1] ?? "");
        customersDb = customersDb.filter((c) => c.id !== id);
        return jsonResponse({ customerId: id, deleted: true });
      }
      if (url.includes("/admin/customers") && method === "GET") {
        return jsonResponse({
          items: customersDb,
          total: customersDb.length,
          page: 1,
          limit: 100,
          totalPages: 1,
        });
      }
      return jsonResponse({ message: "Not found" }, 404);
    });
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("shows pending count on Deletion Requests tab, approves deletion request, and removes customer from list", async () => {
    const CustomersPage = AdminCustomersRoute.options.component!;
    render(<CustomersPage />);

    expect(await screen.findByText("Temp One")).toBeInTheDocument();
    const requestsTab = screen.getByRole("tab", { name: /account deletion requests/i });
    expect(requestsTab).toHaveTextContent("1");

    fireEvent.click(requestsTab);
    expect(await screen.findByText("temp1@example.in")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Approve deletion request for Temp One" }));
    const dialog = await screen.findByRole("dialog", { name: /approve account deletion\?/i });
    expect(
      within(dialog).getByText(/retained financial\/order records will be anonymized/i),
    ).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole("button", { name: "Approve & Delete Account" }));

    await waitFor(() => {
      expect(screen.queryByRole("dialog")).toBeNull();
      expect(requestsTab).toHaveTextContent("0");
    });

    fireEvent.click(screen.getByRole("tab", { name: /all customers/i }));
    await waitFor(() => {
      expect(screen.queryByText("Temp One")).toBeNull();
    });
    expect(screen.getByText("Temp Two")).toBeInTheDocument();
  });

  it("rejects deletion request while keeping customer intact and supports direct Admin delete", async () => {
    const CustomersPage = AdminCustomersRoute.options.component!;
    render(<CustomersPage />);

    expect(await screen.findByText("Temp Two")).toBeInTheDocument();

    // Reject request for Temp One
    fireEvent.click(screen.getByRole("tab", { name: /account deletion requests/i }));
    fireEvent.click(
      await screen.findByRole("button", { name: "Reject deletion request for Temp One" }),
    );
    const rejDialog = await screen.findByRole("dialog", { name: /reject deletion request\?/i });
    fireEvent.change(within(rejDialog).getByLabelText(/rejection reason/i), {
      target: { value: "Verify open inquiry" },
    });
    fireEvent.click(within(rejDialog).getByRole("button", { name: "Reject Request" }));

    expect(await screen.findByText(/reason: verify open inquiry/i)).toBeInTheDocument();

    // Switch back -> Temp One still exists; directly delete Temp Two
    fireEvent.click(screen.getByRole("tab", { name: /all customers/i }));
    expect(await screen.findByText("Temp One")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Delete customer Temp Two" }));
    const delDialog = await screen.findByRole("dialog", { name: /delete customer account\?/i });
    fireEvent.click(within(delDialog).getByRole("button", { name: "Delete Customer" }));

    await waitFor(() => {
      expect(screen.queryByText("Temp Two")).toBeNull();
    });
    expect(screen.getByText("Temp One")).toBeInTheDocument();
  });
});
