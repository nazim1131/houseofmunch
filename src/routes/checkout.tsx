import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { siteContentService } from "@/services/site-content-service";
import { ensureAreaSession } from "@/lib/route-guards";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { toast } from "sonner";
import {
  cartActions,
  cartStore,
  cartSubtotal,
  revalidateCart,
  useCartLines,
} from "@/stores/cart-store";
import { menuStore, useMenuCatalog } from "@/stores/menu-store";
import { formatMoney } from "@/lib/pricing";
import { openRazorpayCheckout } from "@/lib/razorpay";
import { shortAddress } from "@/lib/address";
import { pricingService, type PriceQuote } from "@/services/pricing-service";
import { authService, type PersistedCustomerAddress } from "@/services/auth-service";
import { ApiError, createIdempotencyKey, shouldUseBackendApi } from "@/services/api";
import { menuService } from "@/services/menu-service";
import { publicSettingsService, usePublicSettings } from "@/services/public-settings-service";
import {
  validateDeliveryContact,
  type DeliveryErrors,
  storefrontOrdersService,
} from "@/services/storefront-orders-service";
import { CheckoutAddressSelector } from "@/components/storefront/CheckoutAddressSelector";
import { OrderEmptyState } from "@/components/storefront/OrderEmptyState";
import { StorefrontFooter } from "@/components/layout/StorefrontFooter";
import { Icon } from "@/components/common/Icon";
import { BrandLogo } from "@/components/common/BrandLogo";

export const Route = createFileRoute("/checkout")({
  ssr: false,
  beforeLoad: ({ location }) => ensureAreaSession("customer", location.pathname),
  head: () => siteContentService.head("checkout"),
  component: CheckoutPage,
});

function CheckoutPage() {
  const navigate = useNavigate();
  const lines = useCartLines();
  const catalog = useMenuCatalog();
  const validation = revalidateCart(lines, catalog);
  const details = validation.details;
  const hasUnavailable = validation.unavailableLines.length > 0;
  const subtotal = cartSubtotal(lines, catalog);
  const localQuote = pricingService.quote(subtotal);
  const session = authService.getSession("customer");
  const paymentAvailable = storefrontOrdersService.isOnlinePaymentAvailable();

  const [form, setForm] = useState({
    address: "",
    landmark: "",
    contact: session?.phone ?? "",
    mapPinLabel: "",
    deliveryInstructions: "",
    orderNotes: "",
    formattedAddress: "",
    latitudeText: "",
    longitudeText: "",
  });
  const [errors, setErrors] = useState<DeliveryErrors>({});
  const [checkoutError, setCheckoutError] = useState("");
  const [selectingAddress, setSelectingAddress] = useState(false);
  const [selectedAddress, setSelectedAddress] = useState("home");
  const [savedAddresses, setSavedAddresses] = useState<PersistedCustomerAddress[]>([]);
  const [savedAddressesLoading, setSavedAddressesLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [serverQuote, setServerQuote] = useState<PriceQuote | null>(null);
  const [quoteLoading, setQuoteLoading] = useState(false);
  const [quoteError, setQuoteError] = useState<string | null>(null);
  const submittingRef = useRef(false);
  const idempotencyKeyRef = useRef<string | null>(null);

  useEffect(() => {
    idempotencyKeyRef.current = null;
  }, [
    lines,
    form.address,
    form.landmark,
    form.contact,
    form.mapPinLabel,
    form.deliveryInstructions,
    form.orderNotes,
    form.formattedAddress,
    form.latitudeText,
    form.longitudeText,
  ]);

  useEffect(() => {
    if (session?.phone && !form.contact) {
      setForm((prev) => ({ ...prev, contact: session.phone ?? "" }));
    }
  }, [session?.phone, form.contact]);

  useEffect(() => {
    if (!shouldUseBackendApi()) return;
    if (catalog.categories.length === 0 && catalog.products.length === 0) {
      void Promise.all([menuService.listCategories(), menuService.listProducts()]).catch(() => {});
    }
    void cartActions.syncFromBackend(true).catch(() => {});
    let cancelled = false;
    setSavedAddressesLoading(true);
    void authService
      .listSavedAddresses()
      .then((list) => {
        if (cancelled) return;
        setSavedAddresses(list);
        const preferred = list.find((a) => a.isDefault) ?? list[0];
        if (preferred) {
          setSelectedAddress(preferred.id);
          setForm((prev) =>
            prev.address.trim()
              ? prev
              : {
                  ...prev,
                  address: preferred.address,
                  landmark: preferred.landmark,
                  contact: preferred.contact || prev.contact,
                  mapPinLabel: preferred.mapPinLabel ?? "",
                  deliveryInstructions: preferred.deliveryInstructions ?? "",
                  formattedAddress: preferred.formattedAddress ?? "",
                  latitudeText: preferred.latitude !== undefined ? String(preferred.latitude) : "",
                  longitudeText:
                    preferred.longitude !== undefined ? String(preferred.longitude) : "",
                },
          );
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setSavedAddressesLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [catalog.categories.length, catalog.products.length]);

  useEffect(() => {
    if (!shouldUseBackendApi() || lines.length === 0 || hasUnavailable) {
      setServerQuote(null);
      setQuoteError(null);
      return;
    }
    let cancelled = false;
    setQuoteLoading(true);
    setQuoteError(null);
    pricingService
      .quoteFromBackend(
        lines.map((line) => ({
          productId: line.productId,
          addOnIds: [...line.addOnIds],
          quantity: line.quantity,
        })),
      )
      .then((q) => {
        if (!cancelled) setServerQuote(q);
      })
      .catch((err) => {
        if (!cancelled) {
          setServerQuote(null);
          setQuoteError(
            err instanceof Error ? err.message : "Could not calculate server checkout quote.",
          );
        }
      })
      .finally(() => {
        if (!cancelled) setQuoteLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [lines, hasUnavailable]);

  const publicSettings = usePublicSettings();
  const storeAvailability = publicSettings.availability;
  const storeClosed = storeAvailability
    ? !storeAvailability.storeOpen
    : publicSettings.status
      ? !publicSettings.status.storeOpen
      : false;

  useEffect(() => {
    void publicSettingsService.getAvailability({ force: true });
  }, []);

  const quote = shouldUseBackendApi() ? (serverQuote ?? localQuote) : localQuote;

  const placeOrder = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submittingRef.current) return;

    const next = validateDeliveryContact(form);
    setErrors(next);
    setCheckoutError("");
    if (hasUnavailable) {
      const names = validation.unavailableLines.map((item) => item.product.name).join(", ");
      const msg = `Cannot place order while unavailable items are in your bag: ${names}.`;
      setCheckoutError(msg);
      toast.error(msg);
      return;
    }
    if (Object.keys(next).length || !details.length) {
      const formElement = event.currentTarget;
      requestAnimationFrame(() => {
        formElement.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
      });
      toast.error("Please check the highlighted delivery fields.");
      return;
    }

    submittingRef.current = true;
    setSubmitting(true);
    const idempotencyKey = idempotencyKeyRef.current ?? createIdempotencyKey();
    idempotencyKeyRef.current = idempotencyKey;

    try {
      const latestAvailability = await publicSettingsService.getAvailability({ force: true });
      if (latestAvailability && !latestAvailability.storeOpen) {
        const closedMsg =
          latestAvailability.closedMessage ||
          "House Of Munch is currently closed. Ordering will resume when we reopen.";
        setCheckoutError(closedMsg);
        toast.error(closedMsg);
        return;
      }
      if (shouldUseBackendApi()) {
        await Promise.all([
          menuService.listCategories(),
          menuService.listProducts(),
          cartActions.syncFromBackend(true),
        ]);
        const freshValidation = revalidateCart(cartStore.get(), menuStore.get());
        if (freshValidation.unavailableLines.length > 0) {
          const names = freshValidation.unavailableLines
            .map((item) => item.product.name)
            .join(", ");
          const soldOutMsg = `Some items in your bag are sold out or unavailable: ${names}. Please remove them before placing your order.`;
          setCheckoutError(soldOutMsg);
          toast.error(soldOutMsg);
          return;
        }
      }
      const lat = form.latitudeText.trim() ? Number(form.latitudeText.trim()) : undefined;
      const lng = form.longitudeText.trim() ? Number(form.longitudeText.trim()) : undefined;
      const deliveryContact: Parameters<typeof storefrontOrdersService.createCheckoutOrder>[1] = {
        address: form.address,
        landmark: form.landmark,
        contact: form.contact,
      };
      if (lat !== undefined && Number.isFinite(lat)) deliveryContact.latitude = lat;
      if (lng !== undefined && Number.isFinite(lng)) deliveryContact.longitude = lng;
      if (form.formattedAddress.trim()) {
        deliveryContact.formattedAddress = form.formattedAddress.trim();
      }
      if (form.mapPinLabel.trim()) deliveryContact.mapPinLabel = form.mapPinLabel.trim();
      if (form.deliveryInstructions.trim()) {
        deliveryContact.deliveryInstructions = form.deliveryInstructions.trim();
      }
      if (form.orderNotes.trim()) deliveryContact.orderNotes = form.orderNotes.trim();

      const paymentSession = await storefrontOrdersService.createCheckoutOrder(
        lines,
        deliveryContact,
        idempotencyKey,
      );
      if (!paymentSession.razorpayOrderId) {
        throw new Error("Unable to initialize payment gateway session.");
      }

      const rzpCustomer: { name?: string; email?: string; phone?: string } = {
        phone: form.contact || session?.phone || "",
      };
      if (session?.name) rzpCustomer.name = session.name;
      if (session?.email) rzpCustomer.email = session.email;

      const rzpResponse = await openRazorpayCheckout({
        keyId: paymentSession.keyId,
        amountPaise: paymentSession.amountPaise,
        currency: paymentSession.currency,
        razorpayOrderId: paymentSession.razorpayOrderId,
        orderNumber: paymentSession.orderNumber ?? paymentSession.orderId,
        customer: rzpCustomer,
      });

      const verifiedOrder = await storefrontOrdersService.verifyRazorpayPayment({
        orderId: paymentSession.orderId,
        razorpayOrderId: rzpResponse.razorpay_order_id,
        razorpayPaymentId: rzpResponse.razorpay_payment_id,
        razorpaySignature: rzpResponse.razorpay_signature,
      });

      if (verifiedOrder.paymentStatus !== "paid") {
        throw new Error(
          "Payment verification did not confirm payment yet. Your bag has been preserved.",
        );
      }

      await cartActions.clearViaApi();
      idempotencyKeyRef.current = null;
      toast.success(`Order #${verifiedOrder.id} confirmed!`);
      void navigate({ to: "/order-success" });
    } catch (err) {
      if (
        err instanceof ApiError &&
        (err.status === 400 || err.status === 404 || err.status === 409)
      ) {
        // Clear stale idempotency key when the prior order was cancelled or is no longer payable.
        idempotencyKeyRef.current = null;
      }
      const message =
        err instanceof Error
          ? err.message
          : "Checkout failed. Your cart items have not been charged or cleared.";
      setCheckoutError(message);
      toast.error(message);
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  if (!details.length)
    return (
      <OrderEmptyState
        title="Your Munch Bag is Empty"
        message="Add something delicious from our menu before checking out."
      />
    );

  return (
    <div className="bg-light-surface text-light-on-surface font-body antialiased min-h-screen flex flex-col">
      {/* Task Flow Header */}
      <header className="bg-primary-red text-light-on-primary border-b border-light-on-primary-container/10">
        <div className="max-w-6xl mx-auto px-gutter-lg py-gutter-md flex items-center justify-between gap-gutter-md">
          <Link
            to="/cart"
            className="inline-flex items-center gap-gutter-xs py-1 font-label text-label-lg text-light-on-primary hover:text-light-primary-container"
          >
            <Icon name="arrow_back" className="text-title-lg" />
            <span>Back to Cart</span>
          </Link>
          <Link to="/" className="flex items-center gap-gutter-sm shrink-0">
            <BrandLogo variant="header" compact surface="red" />
            <span className="hidden sm:inline font-display text-title-md text-light-on-primary whitespace-nowrap">
              House of Munch
            </span>
          </Link>
          <span className="font-display text-title-sm sm:text-title-lg px-gutter-md py-gutter-xs rounded-full bg-primary-yellow text-light-on-secondary whitespace-nowrap">
            Secure Checkout
          </span>
        </div>
      </header>
      <main id="main-content" tabIndex={-1} className="flex-1">
        <form
          noValidate
          onSubmit={(e) => void placeOrder(e)}
          className="flex-1 max-w-6xl mx-auto w-full px-gutter-lg py-section-sm grid grid-cols-1 lg:grid-cols-12 gap-gutter-xl items-start"
        >
          {/* Left Column: Customer, Delivery Address & Online Payment */}
          <div className="lg:col-span-7 flex flex-col gap-gutter-lg">
            {/* Verified Customer Details (No Guest Checkout) */}
            <section className="rounded-2xl bg-light-surface-lowest p-gutter-xl shadow-sm flex flex-col gap-gutter-md">
              <div className="flex items-center justify-between">
                <h1 className="font-headline text-headline-md text-light-on-surface">
                  1. Verified Customer
                </h1>
                <span className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded-full bg-success text-on-success font-label text-label-sm">
                  <Icon name="verified" className="text-body-md" />
                  <span>{session?.emailVerified ? "Email Verified" : "Signed In"}</span>
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md p-gutter-md rounded-xl bg-light-surface">
                <div>
                  <span className="font-label text-label-sm text-light-on-surface-variant">
                    Account Name
                  </span>
                  <p className="font-title text-title-md text-light-on-surface">
                    {session?.name ?? "Verified Customer"}
                  </p>
                </div>
                <div>
                  <span className="font-label text-label-sm text-light-on-surface-variant">
                    Account Role
                  </span>
                  <p className="font-title text-title-md text-light-on-surface">
                    {session?.roleLabel ?? "Customer"}
                  </p>
                </div>
              </div>
            </section>
            {/* Delivery Address + Map Pin */}
            <section className="rounded-2xl bg-light-surface-lowest p-gutter-xl shadow-sm flex flex-col gap-gutter-md">
              <h2 className="font-headline text-headline-md text-light-on-surface">
                2. Delivery Address
              </h2>
              {/* Map Pin Container */}
              <div className="relative w-full h-48 rounded-xl bg-light-secondary-container border border-light-outline-variant overflow-hidden flex items-center justify-center">
                <div className="flex flex-col items-center gap-gutter-xs text-center px-gutter-md">
                  <span className="w-12 h-12 rounded-full bg-primary-red text-light-on-primary flex items-center justify-center shadow-md">
                    <Icon name="location_on" className="text-headline-md" />
                  </span>
                  <span className="font-label text-label-lg text-light-on-secondary-container">
                    {form.address
                      ? `Pinned: ${shortAddress(form.address)}`
                      : "Enter or select your delivery address"}
                  </span>
                  <button
                    type="button"
                    onClick={() => setSelectingAddress((value) => !value)}
                    aria-expanded={selectingAddress}
                    className="py-1 font-label text-label-sm text-light-primary underline"
                  >
                    Choose Saved Address
                  </button>
                </div>
              </div>
              {selectingAddress ? (
                <CheckoutAddressSelector
                  selectedId={selectedAddress}
                  {...(shouldUseBackendApi() ? { addresses: savedAddresses } : {})}
                  loading={savedAddressesLoading}
                  onSelect={(address) => {
                    setSelectedAddress(address.id);
                    setForm((prev) => ({
                      ...prev,
                      address: address.address,
                      landmark: address.landmark,
                      contact: address.contact || prev.contact,
                      mapPinLabel: "mapPinLabel" in address ? (address.mapPinLabel ?? "") : "",
                      deliveryInstructions:
                        "deliveryInstructions" in address
                          ? (address.deliveryInstructions ?? "")
                          : "",
                      formattedAddress:
                        "formattedAddress" in address ? (address.formattedAddress ?? "") : "",
                      latitudeText:
                        "latitude" in address && address.latitude !== undefined
                          ? String(address.latitude)
                          : "",
                      longitudeText:
                        "longitude" in address && address.longitude !== undefined
                          ? String(address.longitude)
                          : "",
                    }));
                    setErrors({});
                    setSelectingAddress(false);
                  }}
                />
              ) : null}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
                <label className="flex flex-col gap-gutter-xs sm:col-span-2">
                  <span className="font-label text-label-sm text-light-on-surface">
                    Full Street Address
                  </span>
                  <input
                    type="text"
                    autoComplete="street-address"
                    maxLength={250}
                    placeholder="Flat / House No., Street, Area"
                    value={form.address}
                    onChange={(event) => setForm({ ...form, address: event.target.value })}
                    aria-invalid={Boolean(errors.address)}
                    aria-describedby={errors.address ? "address-error" : undefined}
                    className="rounded-md border border-light-outline-variant bg-light-surface-lowest px-gutter-md py-gutter-sm font-body text-body-md text-light-on-surface"
                  />
                  {errors.address ? (
                    <span
                      id="address-error"
                      className="text-error font-body text-body-sm"
                      role="alert"
                    >
                      {errors.address}
                    </span>
                  ) : null}
                </label>
                <label className="flex flex-col gap-gutter-xs">
                  <span className="font-label text-label-sm text-light-on-surface">Landmark</span>
                  <input
                    type="text"
                    maxLength={200}
                    placeholder="Near park, school, or gate"
                    value={form.landmark}
                    onChange={(event) => setForm({ ...form, landmark: event.target.value })}
                    aria-invalid={Boolean(errors.landmark)}
                    aria-describedby={errors.landmark ? "landmark-error" : undefined}
                    className="rounded-md border border-light-outline-variant bg-light-surface-lowest px-gutter-md py-gutter-sm font-body text-body-md text-light-on-surface"
                  />
                  {errors.landmark ? (
                    <span
                      id="landmark-error"
                      className="text-error font-body text-body-sm"
                      role="alert"
                    >
                      {errors.landmark}
                    </span>
                  ) : null}
                </label>
                <label className="flex flex-col gap-gutter-xs">
                  <span className="font-label text-label-sm text-light-on-surface">
                    Handoff Contact
                  </span>
                  <input
                    type="tel"
                    autoComplete="tel"
                    maxLength={30}
                    placeholder="+91 98765 43210"
                    value={form.contact}
                    onChange={(event) => setForm({ ...form, contact: event.target.value })}
                    aria-invalid={Boolean(errors.contact)}
                    aria-describedby={errors.contact ? "contact-error" : undefined}
                    className="rounded-md border border-light-outline-variant bg-light-surface-lowest px-gutter-md py-gutter-sm font-body text-body-md text-light-on-surface"
                  />
                  {errors.contact ? (
                    <span
                      id="contact-error"
                      className="text-error font-body text-body-sm"
                      role="alert"
                    >
                      {errors.contact}
                    </span>
                  ) : null}
                </label>
                <label className="flex flex-col gap-gutter-xs">
                  <span className="font-label text-label-sm text-light-on-surface">
                    Map Pin Label (Optional)
                  </span>
                  <input
                    type="text"
                    maxLength={120}
                    placeholder="e.g. Main Gate / Tower B"
                    value={form.mapPinLabel}
                    onChange={(event) => setForm({ ...form, mapPinLabel: event.target.value })}
                    className="rounded-md border border-light-outline-variant bg-light-surface-lowest px-gutter-md py-gutter-sm font-body text-body-md text-light-on-surface"
                  />
                </label>
                <label className="flex flex-col gap-gutter-xs">
                  <span className="font-label text-label-sm text-light-on-surface">
                    Delivery Instructions (Optional)
                  </span>
                  <input
                    type="text"
                    maxLength={250}
                    placeholder="Call upon arrival"
                    value={form.deliveryInstructions}
                    onChange={(event) =>
                      setForm({ ...form, deliveryInstructions: event.target.value })
                    }
                    className="rounded-md border border-light-outline-variant bg-light-surface-lowest px-gutter-md py-gutter-sm font-body text-body-md text-light-on-surface"
                  />
                </label>
                <label className="flex flex-col gap-gutter-xs">
                  <span className="font-label text-label-sm text-light-on-surface">
                    Latitude (Optional Map Pin)
                  </span>
                  <input
                    type="text"
                    inputMode="decimal"
                    placeholder="28.6139"
                    value={form.latitudeText}
                    onChange={(event) => setForm({ ...form, latitudeText: event.target.value })}
                    className="rounded-md border border-light-outline-variant bg-light-surface-lowest px-gutter-md py-gutter-sm font-body text-body-md text-light-on-surface tabular-nums"
                  />
                </label>
                <label className="flex flex-col gap-gutter-xs">
                  <span className="font-label text-label-sm text-light-on-surface">
                    Longitude (Optional Map Pin)
                  </span>
                  <input
                    type="text"
                    inputMode="decimal"
                    placeholder="77.2090"
                    value={form.longitudeText}
                    onChange={(event) => setForm({ ...form, longitudeText: event.target.value })}
                    className="rounded-md border border-light-outline-variant bg-light-surface-lowest px-gutter-md py-gutter-sm font-body text-body-md text-light-on-surface tabular-nums"
                  />
                </label>
                <label className="flex flex-col gap-gutter-xs sm:col-span-2">
                  <span className="font-label text-label-sm text-light-on-surface">
                    Kitchen / Order Notes (Optional)
                  </span>
                  <input
                    type="text"
                    maxLength={300}
                    placeholder="Extra napkins, less spice"
                    value={form.orderNotes}
                    onChange={(event) => setForm({ ...form, orderNotes: event.target.value })}
                    className="rounded-md border border-light-outline-variant bg-light-surface-lowest px-gutter-md py-gutter-sm font-body text-body-md text-light-on-surface"
                  />
                </label>
              </div>
              <div className="p-gutter-md rounded-xl bg-light-secondary-container text-light-on-secondary-container flex items-start gap-gutter-sm">
                <Icon name="local_shipping" className="text-title-lg shrink-0" />
                <p className="font-body text-body-sm">
                  <strong>External Delivery Arrangement:</strong> House of Munch arranges dispatch
                  via an external delivery partner. Delivery charges are paid directly to the
                  delivery partner at handoff.
                </p>
              </div>
            </section>
            {/* Online Payment Only (Razorpay Hosted Checkout — No Raw Card Fields) */}
            <section className="rounded-2xl bg-light-surface-lowest p-gutter-xl shadow-sm flex flex-col gap-gutter-md">
              <div className="flex items-center justify-between">
                <h2 className="font-headline text-headline-md text-light-on-surface">
                  3. Online Payment
                </h2>
                <span className="font-label text-label-sm text-light-on-surface-variant">
                  Online Payment Only
                </span>
              </div>
              {hasUnavailable ? (
                <div
                  role="alert"
                  className="p-gutter-md rounded-xl bg-error text-on-error flex flex-col gap-gutter-sm"
                >
                  <span className="font-label text-label-lg">
                    Unavailable items in your bag must be removed before checkout:{" "}
                    {validation.unavailableLines.map((item) => item.product.name).join(", ")}
                  </span>
                  <div className="flex flex-wrap gap-gutter-sm">
                    <button
                      type="button"
                      onClick={() => {
                        void cartActions
                          .removeUnavailableViaApi(catalog)
                          .then(() => toast.info("Removed unavailable items from your bag."))
                          .catch((err) =>
                            toast.error(
                              err instanceof Error ? err.message : "Could not remove items.",
                            ),
                          );
                      }}
                      className="px-gutter-md py-gutter-xs rounded-full bg-light-surface-lowest text-light-on-surface font-label text-label-sm"
                    >
                      Remove Unavailable Items
                    </button>
                    <Link
                      to="/cart"
                      className="px-gutter-md py-gutter-xs rounded-full bg-primary-yellow text-light-on-secondary font-label text-label-sm"
                    >
                      Review Cart
                    </Link>
                  </div>
                </div>
              ) : null}
              {storeClosed ? (
                <div
                  role="alert"
                  className="mb-gutter-md rounded-xl border border-primary-red/30 bg-[#FFF7DB] px-gutter-md py-gutter-sm flex items-start gap-2 text-[#2b1810]"
                >
                  <Icon name="schedule" className="text-title-md text-primary-red shrink-0 mt-0.5" />
                  <span className="font-body text-body-sm">
                    {storeAvailability?.closedMessage ||
                      "House Of Munch is currently closed. Ordering will resume when we reopen."}
                  </span>
                </div>
              ) : null}
              {checkoutError ? (
                <div
                  id="payment-failed-alert"
                  role="alert"
                  className="p-gutter-md rounded-xl bg-error text-on-error flex items-center gap-gutter-sm"
                >
                  <Icon name="error" className="text-title-lg shrink-0" />
                  <span className="font-label text-label-lg">{checkoutError}</span>
                </div>
              ) : null}
              <div className="p-gutter-md rounded-xl border border-light-outline-variant bg-light-surface flex flex-col gap-gutter-xs">
                <div className="flex items-center gap-gutter-sm">
                  <Icon name="verified_user" className="text-title-lg text-light-primary" />
                  <span className="font-title text-title-md text-light-on-surface">
                    Razorpay Hosted Checkout (UPI, Cards, NetBanking &amp; Wallets)
                  </span>
                </div>
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  Card and UPI details are entered exclusively inside Razorpay&apos;s encrypted
                  hosted checkout modal after the backend creates and prices your order. House of
                  Munch never collects raw card numbers or CVV codes.
                </p>
                {!paymentAvailable ? (
                  <p role="status" className="mt-gutter-xs font-label text-label-sm text-error">
                    Online payment is currently unavailable because the backend payment service is
                    not connected yet.
                  </p>
                ) : null}
              </div>
            </section>
          </div>
          {/* Right Column: Order Summary */}
          <aside className="lg:col-span-5 rounded-2xl bg-light-surface-lowest p-gutter-xl shadow-md flex flex-col gap-gutter-lg sticky top-8">
            <h2 className="font-headline text-headline-md text-light-on-surface">Order Summary</h2>
            <div className="flex flex-col gap-gutter-sm divide-y divide-light-outline-variant">
              {details.map((line) => (
                <div
                  key={line.lineId}
                  className="flex justify-between py-gutter-xs font-body text-body-md"
                >
                  <span>
                    {line.quantity}x {line.product.name}
                    {line.shortNote ? ` (${line.shortNote})` : ""}
                  </span>
                  <span className="tabular-nums font-bold">{formatMoney(line.lineTotal)}</span>
                </div>
              ))}
            </div>
            <div className="flex flex-col gap-gutter-sm border-t border-light-outline-variant pt-gutter-md">
              <div className="flex justify-between font-body text-body-md text-light-on-surface-variant">
                <span>{shouldUseBackendApi() ? "Server Item Subtotal" : "Item Subtotal"}</span>
                <span className="tabular-nums">{formatMoney(quote.subtotal)}</span>
              </div>
              {quoteLoading ? (
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  Calculating authoritative taxes from server...
                </p>
              ) : quoteError ? (
                <div
                  role="alert"
                  className="p-gutter-sm rounded-lg bg-error text-on-error text-body-sm"
                >
                  {quoteError}
                </div>
              ) : (
                quote.taxLines.map((tax) => (
                  <div
                    key={tax.id}
                    className="flex justify-between font-body text-body-md text-light-on-surface-variant"
                  >
                    <span>{tax.label}</span>
                    <span className="tabular-nums">{formatMoney(tax.amount)}</span>
                  </div>
                ))
              )}
              <div className="flex justify-between font-body text-body-sm text-light-on-surface-variant">
                <span>External Delivery Charge</span>
                <span>Paid to delivery partner</span>
              </div>
              <div className="flex justify-between font-headline text-headline-md text-light-on-surface pt-gutter-sm border-t border-light-outline-variant">
                <span>{shouldUseBackendApi() ? "Payable Total" : "Estimated Payable"}</span>
                <span className="tabular-nums text-light-primary">
                  {quote.total !== null ? formatMoney(quote.total) : "Unavailable"}
                </span>
              </div>
              <p className="font-body text-body-sm text-light-on-surface-variant">
                Final payable amount and taxes are confirmed by the backend before payment is
                initiated.
              </p>
            </div>
            <button
              type="submit"
              disabled={
                submitting ||
                storeClosed ||
                hasUnavailable ||
                (shouldUseBackendApi() && (Boolean(quoteError) || quote.total === null))
              }
              className="w-full inline-flex items-center justify-center gap-gutter-sm px-gutter-xl py-gutter-md rounded-full bg-primary-red text-light-on-primary font-label text-label-lg shadow-sm hover:opacity-90 disabled:opacity-60"
            >
              <Icon name={storeClosed ? "schedule" : "lock"} className="text-title-lg" />
              <span>
                {storeClosed
                  ? "Store Currently Closed"
                  : hasUnavailable
                    ? "Remove Unavailable Items First"
                    : submitting
                      ? "Processing Checkout..."
                      : `Proceed to Online Payment (${formatMoney(quote.total ?? subtotal)})`}
              </span>
            </button>
            <p className="font-body text-body-sm text-light-on-surface-variant text-center">
              By placing an order, you agree to our{" "}
              <Link to="/terms" className="text-light-primary hover:underline">
                Terms
              </Link>
              ,{" "}
              <Link to="/privacy-policy" className="text-light-primary hover:underline">
                Privacy Policy
              </Link>{" "}
              &amp;{" "}
              <Link to="/refund-policy" className="text-light-primary hover:underline">
                Refund Policy
              </Link>
              .
            </p>
          </aside>
        </form>
      </main>
      <StorefrontFooter />
    </div>
  );
}
