import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { Route as AccountRoute } from "@/routes/account";
import { Route as CheckoutRoute } from "@/routes/checkout";
import { Route as AdminOrderDetailRoute } from "@/routes/admin.orders.$orderId";
import { MapLocationPicker } from "@/components/storefront/MapLocationPicker";
import { buildExternalMapUrl, resetMapProviders, setMapProviders } from "@/lib/maps/providers";
import { authService } from "@/services/auth-service";
import { cartActions } from "@/stores/cart-store";
import { menuStore } from "@/stores/menu-store";
import { orderActions } from "@/stores/orders-store";

const mockNavigate = vi.fn();

const leafletHarness = {
  mapClicks: [] as Array<(e: { latlng: { lat: number; lng: number } }) => void>,
  markerDrags: [] as Array<() => void>,
  markerCoords: null as { lat: number; lng: number } | null,
  tileUrls: [] as string[],
  mapOptions: null as Record<string, unknown> | null,
  reset() {
    this.mapClicks = [];
    this.markerDrags = [];
    this.markerCoords = null;
    this.tileUrls = [];
    this.mapOptions = null;
  },
};

vi.mock("leaflet", () => {
  const createMockMarker = (coords: [number, number]) => {
    leafletHarness.markerCoords = { lat: coords[0], lng: coords[1] };
    return {
      addTo: vi.fn().mockReturnThis(),
      on: vi.fn((event: string, cb: () => void) => {
        if (event === "dragend") leafletHarness.markerDrags.push(cb);
      }),
      setLatLng: vi.fn((next: [number, number]) => {
        leafletHarness.markerCoords = { lat: next[0], lng: next[1] };
      }),
      getLatLng: vi.fn(() => leafletHarness.markerCoords ?? { lat: coords[0], lng: coords[1] }),
    };
  };

  const mockMapInstance = {
    on: vi.fn((event: string, cb: (e: { latlng: { lat: number; lng: number } }) => void) => {
      if (event === "click") leafletHarness.mapClicks.push(cb);
    }),
    setView: vi.fn(),
    panTo: vi.fn(),
    remove: vi.fn(),
    removeLayer: vi.fn(),
  };

  const L = {
    map: vi.fn((_el: HTMLElement, options: Record<string, unknown>) => {
      leafletHarness.mapOptions = options;
      return mockMapInstance;
    }),
    tileLayer: vi.fn((url: string) => {
      leafletHarness.tileUrls.push(url);
      return { addTo: vi.fn() };
    }),
    marker: vi.fn((coords: [number, number]) => createMockMarker(coords)),
    divIcon: vi.fn((opts: unknown) => opts),
  };

  return { default: L, ...L };
});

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

describe("Leaflet + OpenStreetMap MapLocationPicker & Order Integration", () => {
  beforeEach(() => {
    leafletHarness.reset();
    resetMapProviders();
    vi.stubEnv("VITE_API_BASE_URL", "http://localhost:3000/api/v1");
    mockNavigate.mockReset();
    Element.prototype.scrollIntoView = vi.fn();
  });

  afterEach(() => {
    cleanup();
    authService.clearLocalSession();
    cartActions.clear();
    orderActions.setOrders([]);
    resetMapProviders();
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("supports map click, marker drag, explicit search (no keystroke autocomplete), current location, and post-confirmation reverse geocoding", async () => {
    const searchSpy = vi.fn(async (query: string) => [
      {
        id: "res-1",
        latitude: 28.570789,
        longitude: 77.326091,
        formattedAddress: `${query}, Sector 18, Noida, Uttar Pradesh`,
        displayLabel: "Sector 18",
        providerId: "test-provider",
      },
    ]);
    const reverseSpy = vi.fn(async (coords: { latitude: number; longitude: number }) => ({
      latitude: coords.latitude,
      longitude: coords.longitude,
      formattedAddress: "Block D, Sector 18, Noida, 201301",
      displayLabel: "Sector 18",
      providerId: "test-provider",
    }));

    setMapProviders({
      forwardGeocoding: { id: "test-fwd", name: "Test Forward", search: searchSpy },
      reverseGeocoding: { id: "test-rev", name: "Test Reverse", reverse: reverseSpy },
    });

    const getCurrentPosition = vi.fn((success: PositionCallback) => {
      success({
        coords: {
          latitude: 28.613939,
          longitude: 77.209021,
          accuracy: 12,
          altitude: null,
          altitudeAccuracy: null,
          heading: null,
          speed: null,
        } as GeolocationCoordinates,
        timestamp: Date.now(),
      } as GeolocationPosition);
    });
    Object.defineProperty(globalThis.navigator, "geolocation", {
      value: { getCurrentPosition },
      configurable: true,
    });

    const onCoords = vi.fn();
    const onConfirm = vi.fn();

    render(
      <MapLocationPicker onCoordinatesChange={onCoords} onConfirmReverseGeocode={onConfirm} />,
    );

    // Wait for dynamic Leaflet initialization
    await waitFor(() => {
      expect(leafletHarness.mapClicks.length).toBe(1);
    });
    expect(leafletHarness.mapOptions?.["zoomControl"]).toBe(true);
    expect(leafletHarness.tileUrls[0]).toContain("tile.openstreetmap.org");
    expect(screen.getByRole("link", { name: "OpenStreetMap" })).toBeInTheDocument();

    // Typing into search input MUST NOT trigger autocomplete requests
    const searchInput = screen.getByLabelText("Search delivery location");
    fireEvent.change(searchInput, { target: { value: "Sector 18 Market" } });
    expect(searchSpy).not.toHaveBeenCalled();

    // Explicit Search button click triggers forward geocoding once
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: /^Search$/i }));
    });
    expect(searchSpy).toHaveBeenCalledTimes(1);

    const searchResultBtn = await screen.findByRole("button", {
      name: /Sector 18 Market, Sector 18, Noida/i,
    });
    fireEvent.click(searchResultBtn);
    expect(screen.getByText("28.570789, 77.326091")).toBeInTheDocument();
    expect(reverseSpy).not.toHaveBeenCalled();

    // Click map places/moves marker without auto-firing reverse geocoding
    act(() => {
      leafletHarness.mapClicks[0]?.({ latlng: { lat: 28.581111, lng: 77.319999 } });
    });
    expect(screen.getByText("28.581111, 77.319999")).toBeInTheDocument();
    expect(reverseSpy).not.toHaveBeenCalled();

    // Drag marker adjusts coordinates
    act(() => {
      leafletHarness.markerCoords = { lat: 28.582222, lng: 77.318888 };
      leafletHarness.markerDrags[0]?.();
    });
    expect(screen.getByText("28.582222, 77.318888")).toBeInTheDocument();

    // Use My Current Location button updates marker via Geolocation API
    fireEvent.click(screen.getByRole("button", { name: /Use My Current Location/i }));
    expect(getCurrentPosition).toHaveBeenCalledTimes(1);
    expect(screen.getByText("28.613939, 77.209021")).toBeInTheDocument();
    expect(reverseSpy).not.toHaveBeenCalled();

    // Confirm Location performs reverse geocoding after confirmation
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: /Confirm Location/i }));
    });
    expect(reverseSpy).toHaveBeenCalledTimes(1);
    expect(onConfirm).toHaveBeenCalledWith({
      latitude: 28.613939,
      longitude: 77.209021,
      formattedAddress: "Block D, Sector 18, Noida, 201301",
    });
  });

  it("saves map coordinates with address, restores marker on edit, and supports legacy addresses without coordinates", async () => {
    setMapProviders({
      reverseGeocoding: {
        id: "test-rev",
        name: "Test Reverse",
        reverse: async (coords) => ({
          latitude: coords.latitude,
          longitude: coords.longitude,
          formattedAddress: "Plot 10, Sector 62, Noida, 201309",
          displayLabel: "Sector 62",
          providerId: "test-rev",
        }),
      },
    });

    let addresses: Array<{
      id: string;
      label: string;
      address: string;
      landmark: string;
      contact: string;
      latitude?: number | undefined;
      longitude?: number | undefined;
      formattedAddress?: string | undefined;
      isDefault: boolean;
    }> = [
      {
        id: "addr-legacy",
        label: "Legacy Place",
        address: "19 Old Street, Noida",
        landmark: "Near Clock Tower",
        contact: "+916306536528",
        isDefault: false,
      },
    ];

    const fetchMock = vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
      const url = String(input);
      const method = init?.method ?? "GET";
      if (url.endsWith("/auth/me")) {
        return new Response(
          JSON.stringify({
            id: "cust-1",
            name: "Naheed Zahra",
            email: "nahid@example.in",
            phone: "+916306536528",
            emailVerified: true,
            role: "customer",
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }
      if (url.endsWith("/auth/me/addresses") && method === "GET") {
        return new Response(JSON.stringify(addresses), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }
      if (url.endsWith("/auth/me/addresses") && method === "POST") {
        const body = JSON.parse(String(init?.body ?? "{}")) as (typeof addresses)[number] & {
          latitude?: number;
          longitude?: number;
          formattedAddress?: string;
        };
        addresses = [
          {
            id: "addr-pinned",
            label: body.label,
            address: body.address,
            landmark: body.landmark ?? "",
            contact: body.contact ?? "+916306536528",
            latitude: body.latitude,
            longitude: body.longitude,
            formattedAddress: body.formattedAddress,
            isDefault: Boolean(body.isDefault),
          },
          ...addresses,
        ];
        return new Response(JSON.stringify(addresses), {
          status: 201,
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

    const AccountPage = AccountRoute.options.component!;
    render(<AccountPage />);

    // Legacy address renders cleanly with no broken coordinates
    expect(await screen.findByText("19 Old Street, Noida")).toBeInTheDocument();

    // Open Add Address and pin on map
    fireEvent.click(screen.getByRole("button", { name: "+ Add Address" }));
    await waitFor(() => {
      expect(leafletHarness.mapClicks.length).toBeGreaterThan(0);
    });

    act(() => {
      leafletHarness.mapClicks[0]?.({ latlng: { lat: 28.627981, lng: 77.364857 } });
    });
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: /Confirm Location/i }));
    });

    // Reverse geocoded address pre-filled when blank, and user can refine manually
    const addressInput = screen.getByLabelText("Address") as HTMLInputElement;
    expect(addressInput.value).toBe("Plot 10, Sector 62, Noida, 201309");
    fireEvent.change(screen.getByLabelText("Label"), { target: { value: "Work Pin" } });
    fireEvent.change(addressInput, {
      target: { value: "Suite 204, Plot 10, Sector 62, Noida" },
    });

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Save Address" }));
    });

    expect(await screen.findByText("Suite 204, Plot 10, Sector 62, Noida")).toBeInTheDocument();
    expect(screen.getByText(/Pin: 28\.627981, 77\.364857/)).toBeInTheDocument();

    const postCall = fetchMock.mock.calls.find(
      ([u, i]) => String(u).endsWith("/auth/me/addresses") && (i as RequestInit)?.method === "POST",
    );
    const savedPayload = JSON.parse(String((postCall?.[1] as RequestInit)?.body ?? "{}"));
    expect(savedPayload.latitude).toBe(28.627981);
    expect(savedPayload.longitude).toBe(77.364857);
    expect(savedPayload.formattedAddress).toBe("Plot 10, Sector 62, Noida, 201309");

    // Edit pinned address restores saved marker & coordinates
    fireEvent.click(screen.getByRole("button", { name: "Edit Work Pin address" }));
    expect(await screen.findByText("28.627981, 77.364857")).toBeInTheDocument();
  });

  it("carries saved coordinates into checkout order payload and displays complete delivery + View on Map link in Admin Order Details", async () => {
    menuStore.set({
      categories: [
        {
          id: "cat-1",
          name: "Pizza",
          displayName: "Pizza",
          slug: "pizza",
          image: "pizza",
          description: "",
          active: true,
          displayOrder: 1,
          itemCount: 1,
        },
      ],
      products: [
        {
          id: "prod-1",
          slug: "margherita",
          name: "Margherita",
          description: "Classic pizza",
          longDescription: "Classic Margherita pizza",
          categoryId: "cat-1",
          price: 299,
          priceApproved: true,
          image: "margherita",
          gallery: [],
          veg: true,
          available: true,
          featured: true,
          addOns: [],
          defaultNote: "Regular",
          prepMinutes: 15,
          pairsWith: [],
        },
      ],
    });
    cartActions.add("prod-1", [], 1);

    let capturedCheckoutPayload: Record<string, unknown> | null = null;
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
      const url = String(input);
      if (url.endsWith("/auth/me/addresses")) {
        return new Response(
          JSON.stringify([
            {
              id: "addr-1",
              label: "Home",
              address: "Flat 301, Green View Apartments",
              landmark: "Near City Center",
              contact: "+916306536528",
              latitude: 28.570789,
              longitude: 77.326091,
              formattedAddress: "Sector 18, Noida, Uttar Pradesh",
              mapPinLabel: "Gate 1",
              deliveryInstructions: "Leave at lobby desk",
              isDefault: true,
            },
          ]),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }
      if (url.endsWith("/settings/availability")) {
        return new Response(
          JSON.stringify({ storeOpen: true, manualOpen: true, withinSchedule: true }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }
      if (url.includes("/menu/categories")) {
        return new Response(
          JSON.stringify([
            { _id: "cat-1", slug: "pizza", name: "Pizza", displayName: "Pizza", active: true },
          ]),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }
      if (url.includes("/menu/products")) {
        return new Response(
          JSON.stringify({
            items: [
              {
                _id: "prod-1",
                id: "margherita",
                slug: "margherita",
                name: "Margherita",
                categoryId: "pizza",
                categoryObjectId: "cat-1",
                description: "Classic Margherita",
                longDescription: "Classic Margherita",
                price: 299,
                priceApproved: true,
                discountedPrice: null,
                available: true,
                featured: false,
                veg: true,
                image: "margherita",
                gallery: [],
                defaultNote: "Regular",
                prepMinutes: 20,
                displayOrder: 1,
                pairsWith: [],
                addOnGroups: [],
                addOns: [],
              },
            ],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }
      if (url.endsWith("/cart")) {
        return new Response(
          JSON.stringify({
            customerId: "cust-1",
            items: [
              {
                lineId: "margherita|",
                productId: "prod-1",
                productSlug: "margherita",
                addOnIds: [],
                quantity: 1,
                name: "Margherita",
                unitPrice: 299,
                lineTotal: 299,
                orderable: true,
              },
            ],
            itemCount: 1,
            allOrderable: true,
            quote: {
              currency: "INR",
              taxConfigured: true,
              itemsSubtotalPaise: 29900,
              addOnsSubtotalPaise: 0,
              subtotalPaise: 29900,
              deliveryFeePaise: 0,
              taxTotalPaise: 1495,
              totalPaise: 31395,
              itemsSubtotal: 299,
              addOnsSubtotal: 0,
              subtotal: 299,
              deliveryFee: 0,
              taxTotal: 14.95,
              total: 313.95,
              taxLines: [],
            },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }
      if (url.endsWith("/orders/quote")) {
        return new Response(
          JSON.stringify({
            currency: "INR",
            itemsSubtotalPaise: 29900,
            addOnsSubtotalPaise: 0,
            subtotalPaise: 29900,
            deliveryFeePaise: 0,
            taxTotalPaise: 1495,
            totalPaise: 31395,
            itemsSubtotal: 299,
            addOnsSubtotal: 0,
            subtotal: 299,
            deliveryFee: 0,
            taxTotal: 14.95,
            total: 313.95,
            taxLines: [
              {
                id: "gst",
                label: "GST 5%",
                shortLabel: "GST",
                ratePercent: 5,
                amountPaise: 1495,
                amount: 14.95,
              },
            ],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }
      if (url.endsWith("/orders/checkout")) {
        capturedCheckoutPayload = JSON.parse(String(init?.body ?? "{}"));
        return new Response(
          JSON.stringify({ _id: "ord-1", id: "HOM-9991", orderNumber: "HOM-9991" }),
          { status: 201, headers: { "Content-Type": "application/json" } },
        );
      }
      if (url.endsWith("/payments/razorpay/order")) {
        return new Response(JSON.stringify({}), { status: 400 });
      }
      if (url.includes("/admin/orders/HOM-9991")) {
        return new Response(
          JSON.stringify({
            _id: "ord-1",
            id: "HOM-9991",
            orderNumber: "HOM-9991",
            customer: { name: "Naheed Zahra", phone: "+916306536528" },
            delivery: {
              address: "Flat 301, Green View Apartments",
              landmark: "Near City Center",
              contact: "+916306536528",
              latitude: 28.570789,
              longitude: 77.326091,
              formattedAddress: "Sector 18, Noida, Uttar Pradesh",
              mapPinLabel: "Gate 1",
              deliveryInstructions: "Leave at lobby desk",
            },
            items: [{ name: "Margherita", quantity: 1, lineTotal: 299 }],
            subtotal: 299,
            taxTotal: 14.95,
            total: 313.95,
            status: "CONFIRMED",
            displayStatus: "Order Confirmed",
            paymentStatus: "paid",
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }
      return new Response(JSON.stringify({}), { status: 404 });
    });

    const CheckoutPage = CheckoutRoute.options.component!;
    const { unmount } = render(<CheckoutPage />);
    await waitFor(() => {
      expect(screen.getByDisplayValue("Flat 301, Green View Apartments")).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole("button", { name: /pay|confirm|place order/i }));
    await waitFor(() => {
      expect(capturedCheckoutPayload).not.toBeNull();
    });
    const addr = (capturedCheckoutPayload as { address?: Record<string, unknown> } | null)?.address;
    expect(addr?.["latitude"]).toBe(28.570789);
    expect(addr?.["longitude"]).toBe(77.326091);
    expect(addr?.["formattedAddress"]).toBe("Sector 18, Noida, Uttar Pradesh");
    unmount();

    // Render Admin Order Details with the exact route params stubbed cleanly
    vi.spyOn(AdminOrderDetailRoute, "useParams").mockReturnValue({ orderId: "HOM-9991" });
    const AdminOrderPage = AdminOrderDetailRoute.options.component!;
    render(<AdminOrderPage />);

    expect(await screen.findByText("Flat 301, Green View Apartments")).toBeInTheDocument();
    expect(screen.getByText(/Landmark: Near City Center/i)).toBeInTheDocument();
    expect(screen.getByText(/Contact: \+916306536528/i)).toBeInTheDocument();
    expect(screen.getByText(/Delivery Instructions: Leave at lobby desk/i)).toBeInTheDocument();
    expect(screen.getByText(/28\.570789, 77\.326091/)).toBeInTheDocument();

    const mapLink = screen.getByRole("link", { name: /View on Map/i });
    expect(mapLink).toHaveAttribute("href", buildExternalMapUrl(28.570789, 77.326091));
  });
});
