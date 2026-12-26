import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { Route as ContactRoute } from "@/routes/contact";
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

describe("Contact Page UI & Real Inquiry Integration", () => {
  beforeEach(() => {
    publicSettingsService.invalidateCache();
    vi.stubEnv("VITE_API_BASE_URL", "http://localhost:3000/api/v1");
  });

  afterEach(() => {
    cleanup();
    publicSettingsService.invalidateCache();
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("renders dynamic Store Settings contact info, white-backed logo banner, and hides missing fields without reference hardcoding", async () => {
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes("/settings/public")) {
        return new Response(
          JSON.stringify({
            storeOpen: true,
            manualStoreOpen: true,
            withinScheduledHours: true,
            timezone: "Asia/Kolkata",
            businessName: "House Of Munch Kitchen",
            openingTime: "09:00 AM",
            closingTime: "11:00 PM",
            supportPhone: "+91 98111 44556",
            supportEmail: "help@munch.in",
            kitchenAddress: "18 Park Avenue, Gomti Nagar, Lucknow, 226010, India",
            deliveryMode: "EXTERNAL_PARTNER",
            taxConfigured: true,
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }
      return new Response(JSON.stringify({}), { status: 404 });
    });

    const ContactPage = ContactRoute.options.component!;
    const { unmount } = render(<ContactPage />);

    expect(screen.getByText("Customer Support")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: /Get in Touch/i })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: /Send Us a Message/i })).toBeInTheDocument();

    expect(await screen.findByText("House Of Munch Kitchen")).toBeInTheDocument();
    expect(
      screen.getByText("18 Park Avenue, Gomti Nagar, Lucknow, 226010, India"),
    ).toBeInTheDocument();
    expect(screen.getByText("+91 98111 44556")).toBeInTheDocument();
    expect(screen.getByText(/09:00 AM – 11:00 PM \(IST\)/i)).toBeInTheDocument();
    expect(screen.getByText("help@munch.in")).toBeInTheDocument();

    // Must never hardcode screenshot contact data
    expect(screen.queryByText(/Raza Tower/i)).toBeNull();
    expect(screen.queryByText(/8447240204/)).toBeNull();
    expect(screen.queryByText(/houseofmunch@gmail\.com/i)).toBeNull();

    // House Of Munch logo present in promotional banner with Navbar/Footer white rounded badge
    const logos = screen.getAllByRole("img", { name: "House Of Munch" });
    expect(logos.length).toBeGreaterThanOrEqual(2);
    expect(logos[1]?.parentElement).toHaveClass(
      "rounded-full",
      "bg-light-surface-lowest",
      "shadow-sm",
    );
    unmount();

    // Missing phone/email/address in Store Settings are hidden gracefully
    publicSettingsService.invalidateCache();
    vi.spyOn(globalThis, "fetch").mockImplementation(async () => {
      return new Response(
        JSON.stringify({
          storeOpen: false,
          businessName: "House Of Munch",
          openingTime: "",
          closingTime: "",
          supportPhone: "",
          supportEmail: "",
          kitchenAddress: "",
          deliveryMode: "EXTERNAL_PARTNER",
          taxConfigured: false,
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    });

    render(<ContactPage />);
    expect(await screen.findByText(/Kitchen Closed/i)).toBeInTheDocument();
    expect(screen.queryByText(/Support Line/i)?.parentElement).not.toHaveTextContent(/\+91/);
    expect(screen.queryByRole("heading", { name: "Email" })).toBeNull();
    expect(screen.queryByText(/Kitchen address coming soon/i)).toBeNull();
  });

  it("validates fields, prevents duplicate clicks, shows loading state, clears form on confirmed API success, and preserves inputs on failure", async () => {
    let resolveInquiry!: (response: Response) => void;
    let postCallCount = 0;

    vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
      const url = String(input);
      if (url.includes("/settings/public")) {
        return new Response(
          JSON.stringify({
            storeOpen: true,
            businessName: "House Of Munch",
            openingTime: "10:00 AM",
            closingTime: "10:00 PM",
            supportPhone: "+91 98000 12345",
            supportEmail: "care@houseofmunch.in",
            kitchenAddress: "Sector 12, Noida",
            deliveryMode: "EXTERNAL_PARTNER",
            taxConfigured: true,
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }
      if (url.endsWith("/contact/inquiries") && init?.method === "POST") {
        postCallCount += 1;
        return new Promise<Response>((resolve) => {
          resolveInquiry = resolve;
        });
      }
      return new Response(JSON.stringify({}), { status: 404 });
    });

    const ContactPage = ContactRoute.options.component!;
    render(<ContactPage />);

    // Initial counter & required field validation
    expect(screen.getByText("0 / 500")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Send Message/i }));
    expect(screen.getByText("Enter your name.")).toBeInTheDocument();
    expect(screen.getByText(/Enter a valid Indian mobile number/i)).toBeInTheDocument();
    expect(screen.getByText("Enter your message.")).toBeInTheDocument();

    // Non-Indian mobile rejected + bad Order ID rejected
    fireEvent.change(screen.getByLabelText(/Your Name/i), { target: { value: "Naheed" } });
    fireEvent.change(screen.getByLabelText(/Mobile Number/i), { target: { value: "1234567890" } });
    fireEvent.change(screen.getByLabelText(/Order ID/i), { target: { value: "bad order!" } });
    fireEvent.change(screen.getByLabelText(/^Message/i), {
      target: { value: "Order query regarding extra cheese." },
    });
    expect(screen.getByText("35 / 500")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Send Message/i }));
    expect(screen.getByText(/Enter a valid Indian mobile number/i)).toBeInTheDocument();
    expect(screen.getByText(/Use an order ID such as #HOM-4099/i)).toBeInTheDocument();
    expect(postCallCount).toBe(0);

    // Fix inputs -> first API failure preserves user form data
    fireEvent.change(screen.getByLabelText(/Mobile Number/i), {
      target: { value: "+91 98765 43210" },
    });
    fireEvent.change(screen.getByLabelText(/Order ID/i), { target: { value: "#HOM-4299" } });

    const submitBtn = screen.getByRole("button", { name: /Send Message/i });
    fireEvent.click(submitBtn);

    // Loading state + duplicate click guard
    expect(screen.getByRole("button", { name: /Sending\.\.\./i })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: /Sending\.\.\./i }));
    expect(postCallCount).toBe(1);

    await act(async () => {
      resolveInquiry(
        new Response(JSON.stringify({ message: "Database temporarily busy" }), {
          status: 503,
          headers: { "Content-Type": "application/json" },
        }),
      );
    });

    expect(await screen.findByRole("alert")).toHaveTextContent(/Database temporarily busy/i);
    // Preserves entered information on failure
    expect((screen.getByLabelText(/Your Name/i) as HTMLInputElement).value).toBe("Naheed");
    expect((screen.getByLabelText(/^Message/i) as HTMLTextAreaElement).value).toBe(
      "Order query regarding extra cheese.",
    );

    // Retry succeeds -> clears form, resets counter, and shows exact confirmation message
    fireEvent.click(screen.getByRole("button", { name: /Send Message/i }));
    expect(postCallCount).toBe(2);

    await act(async () => {
      resolveInquiry(
        new Response(
          JSON.stringify({
            inquiryId: "inq-123",
            status: "NEW",
            notificationStatus: "SENT",
            emailSent: true,
            submittedAt: new Date().toISOString(),
            message:
              "Your message has been submitted successfully. Our kitchen team will get back to you soon.",
          }),
          { status: 201, headers: { "Content-Type": "application/json" } },
        ),
      );
    });

    await waitFor(() => {
      expect(screen.getByRole("status")).toHaveTextContent(
        "Your message has been submitted successfully. Our kitchen team will get back to you soon.",
      );
    });
    expect((screen.getByLabelText(/Your Name/i) as HTMLInputElement).value).toBe("");
    expect((screen.getByLabelText(/Mobile Number/i) as HTMLInputElement).value).toBe("");
    expect((screen.getByLabelText(/Order ID/i) as HTMLInputElement).value).toBe("");
    expect((screen.getByLabelText(/^Message/i) as HTMLTextAreaElement).value).toBe("");
    expect(screen.getByText("0 / 500")).toBeInTheDocument();
  });
});
