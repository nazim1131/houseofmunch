import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { siteContentService } from "@/services/site-content-service";
import { ensureAreaSession } from "@/lib/route-guards";
import {
  authService,
  type CustomerAccountDeletionRequest,
  type PersistedCustomerAddress,
} from "@/services/auth-service";
import { isApiConfigured } from "@/services/api";
import { toast } from "sonner";
import { AuthError, useAuthForm } from "@/components/storefront/AuthForm";
import { useEffect, useRef, useState } from "react";
import { StorefrontHeader } from "@/components/layout/StorefrontHeader";
import { StorefrontFooter } from "@/components/layout/StorefrontFooter";
import { Icon } from "@/components/common/Icon";
import { BrandLogo } from "@/components/common/BrandLogo";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import {
  AccountAddressForm,
  type EditableAddress,
} from "@/components/storefront/AccountAddressForm";
import {
  AccountHeaderChefHat,
  AccountHeadingAccent,
  AccountSidebarBottomArt,
  EmptyAddressMapArt,
  ProfileSummaryWave,
} from "@/components/storefront/AccountDecorations";
import { storefrontAccountService } from "@/services/storefront-account-service";

export const Route = createFileRoute("/account")({
  ssr: false,
  beforeLoad: ({ location }) => ensureAreaSession("customer", location.pathname),
  head: () => siteContentService.head("account"),
  component: Page,
});

type AccountSectionKey = "account" | "addresses";

function getCustomerInitials(name: string): string {
  const initials = (name || "U")
    .split(/\s+/)
    .filter(Boolean)
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
  return initials || "U";
}

interface AccountSidebarContentProps {
  activeSection: AccountSectionKey;
  onSelectSection: (section: AccountSectionKey) => void;
  onLogout: () => void;
  onCloseMobile?: () => void;
}

function AccountSidebarContent({
  activeSection,
  onSelectSection,
  onLogout,
  onCloseMobile,
}: AccountSidebarContentProps) {
  const activeItemClass =
    "bg-gradient-to-r from-[#fff9ed] to-[#ffefc2] text-primary-red font-semibold shadow-sm";
  const inactiveItemClass = "text-white/95 hover:bg-white/10 font-medium";

  return (
    <div className="flex flex-col flex-1 h-full text-white">
      <div className="px-6 pt-6 pb-5 flex justify-center">
        <BrandLogo variant="sidebar" surface="red" compact />
      </div>
      <div className="mx-6 border-t border-white/15" />

      <nav aria-label="Account navigation" className="px-4 pt-5 flex flex-col gap-1.5">
        <button
          type="button"
          onClick={() => {
            onSelectSection("account");
            onCloseMobile?.();
            document.getElementById("profile")?.scrollIntoView({ behavior: "smooth" });
          }}
          aria-current={activeSection === "account" ? "page" : undefined}
          className={`w-full min-h-11 flex items-center gap-3 px-4 py-2.5 rounded-xl font-label text-label-lg transition-colors text-left ${
            activeSection === "account" ? activeItemClass : inactiveItemClass
          }`}
        >
          <Icon name="person" className="text-xl shrink-0" />
          <span>My Account</span>
        </button>

        <button
          type="button"
          onClick={() => {
            onSelectSection("addresses");
            onCloseMobile?.();
            document.getElementById("saved-addresses")?.scrollIntoView({ behavior: "smooth" });
          }}
          aria-current={activeSection === "addresses" ? "page" : undefined}
          className={`w-full min-h-11 flex items-center gap-3 px-4 py-2.5 rounded-xl font-label text-label-lg transition-colors text-left ${
            activeSection === "addresses" ? activeItemClass : inactiveItemClass
          }`}
        >
          <Icon name="location_on" className="text-xl shrink-0" />
          <span>Saved Addresses</span>
        </button>

        <Link
          to="/orders"
          onClick={() => onCloseMobile?.()}
          className={`w-full min-h-11 flex items-center gap-3 px-4 py-2.5 rounded-xl font-label text-label-lg transition-colors ${inactiveItemClass}`}
        >
          <Icon name="receipt_long" className="text-xl shrink-0" />
          <span>My Orders</span>
        </Link>

        <div className="mx-2 my-3 border-t border-white/15" />

        <button
          type="button"
          onClick={() => {
            onCloseMobile?.();
            onLogout();
          }}
          className={`w-full min-h-11 flex items-center gap-3 px-4 py-2.5 rounded-xl font-label text-label-lg transition-colors text-left ${inactiveItemClass}`}
        >
          <Icon name="logout" className="text-xl shrink-0" />
          <span>Logout</span>
        </button>
      </nav>

      <AccountSidebarBottomArt />
    </div>
  );
}

function Page() {
  const navigate = useNavigate();
  const apiConfigured = isApiConfigured();
  const authState = authService.useAuthState();
  const activeSession =
    authState.session?.role === "customer" ? authState.session : authService.getSession("customer");
  const [verifyingSession, setVerifyingSession] = useState(() => apiConfigured && !activeSession);
  const [activeSection, setActiveSection] = useState<AccountSectionKey>("account");
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const mobileToggleRef = useRef<HTMLButtonElement>(null);
  const mobileDrawerRef = useRef<HTMLDivElement>(null);

  const form = useAuthForm({
    name: activeSession?.name ?? "",
    phone: activeSession?.phone ?? "",
    email: activeSession?.email ?? "",
  });
  const { setValues } = form;
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileError, setProfileError] = useState("");
  const [addresses, setAddresses] = useState<Array<EditableAddress | PersistedCustomerAddress>>(
    () => (apiConfigured ? [] : storefrontAccountService.listAddresses()),
  );
  const [addressesLoading, setAddressesLoading] = useState(() => apiConfigured);
  const [addressError, setAddressError] = useState("");
  const [savingAddress, setSavingAddress] = useState(false);
  const [editing, setEditing] = useState<EditableAddress | null>(null);
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState("");
  const [deleteError, setDeleteError] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [deletionRequest, setDeletionRequest] = useState<CustomerAccountDeletionRequest | null>(
    null,
  );
  const deletingRef = useRef(false);

  useEffect(() => {
    if (!mobileNavOpen) return;
    const previous =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : mobileToggleRef.current;
    const closeBtn = mobileDrawerRef.current?.querySelector<HTMLElement>("button");
    closeBtn?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        setMobileNavOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      if (previous?.isConnected) previous.focus();
    };
  }, [mobileNavOpen]);

  useEffect(() => {
    if (!apiConfigured) return;
    let cancelled = false;
    void (async () => {
      const refreshed = await authService.refreshSession();
      if (cancelled) return;
      setVerifyingSession(false);
      if (!refreshed || refreshed.role !== "customer") {
        void navigate({ to: "/login" });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [apiConfigured, navigate]);

  useEffect(() => {
    setValues({
      name: activeSession?.name ?? "",
      phone: activeSession?.phone ?? "",
      email: activeSession?.email ?? "",
    });
  }, [
    activeSession?.id,
    activeSession?.name,
    activeSession?.phone,
    activeSession?.email,
    setValues,
  ]);

  const activeCustomerId = activeSession?.role === "customer" ? activeSession.id : undefined;

  useEffect(() => {
    if (!apiConfigured || !activeCustomerId) return;
    let cancelled = false;
    setAddressesLoading(true);
    setAddressError("");
    void authService
      .listSavedAddresses()
      .then((list) => {
        if (!cancelled) setAddresses(list);
      })
      .catch((error) => {
        if (!cancelled) {
          setAddressError(
            error instanceof Error ? error.message : "Could not load saved addresses.",
          );
        }
      })
      .finally(() => {
        if (!cancelled) setAddressesLoading(false);
      });
    void authService
      .getAccountDeletionRequest()
      .then((req) => {
        if (!cancelled) setDeletionRequest(req);
      })
      .catch(() => {
        // Non-blocking: deletion status banner simply hides if endpoint unavailable.
      });
    return () => {
      cancelled = true;
    };
  }, [apiConfigured, activeCustomerId]);

  const displayName = activeSession?.name ?? "";
  const displayPhone = activeSession?.phone ?? "";
  const isEmailVerified = Boolean(activeSession?.emailVerified);
  const customerInitials = getCustomerInitials(displayName);

  function handleLogout() {
    void authService.logout().then(() => {
      toast("Signed out.");
      void navigate({ to: "/login" });
    });
  }

  async function submitDeleteAccount(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (deletingRef.current) return;
    if (deleteConfirmText.trim() !== "DELETE") {
      setDeleteError('Type "DELETE" in all caps to continue.');
      return;
    }
    deletingRef.current = true;
    setDeleting(true);
    setDeleteError("");
    try {
      const result = await authService.requestAccountDeletion(deleteConfirmText);
      setDeletionRequest(result.request);
      setDeleteModalOpen(false);
      setDeleteConfirmText("");
      toast.success(
        result.message ||
          "Your account deletion request has been submitted. Your account will be deleted after Admin approval.",
      );
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : "Account deletion could not be completed. Your account has NOT been deleted.";
      setDeleteError(message);
      toast.error(message);
    } finally {
      deletingRef.current = false;
      setDeleting(false);
    }
  }

  async function saveProfile(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (savingProfile) return;
    const trimmedName = (form.values["name"] ?? "").trim();
    const errors: Record<string, string> = {};
    if (!trimmedName) errors["name"] = "Enter your full name.";
    form.setErrors(errors);
    if (Object.keys(errors).length) return;
    setSavingProfile(true);
    setProfileError("");
    try {
      const updated = await authService.updateProfile({ name: trimmedName });
      setValues({
        name: updated.name,
        phone: updated.phone ?? "",
        email: updated.email ?? "",
      });
      toast.success("Profile updated.");
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Unable to update profile right now.";
      setProfileError(message);
      toast.error(message);
    } finally {
      setSavingProfile(false);
    }
  }

  async function saveAddress(address: EditableAddress) {
    if (!apiConfigured) {
      storefrontAccountService.saveAddress({
        ...address,
        id: address.id || `address-${Date.now()}`,
      });
      setAddresses(storefrontAccountService.listAddresses());
      setEditing(null);
      toast("Demo: address saved for this visit.");
      return;
    }
    if (savingAddress) return;
    setSavingAddress(true);
    setAddressError("");
    try {
      const contactValue = address.contact || activeSession?.phone;
      const hasCoordinates =
        typeof address.latitude === "number" &&
        Number.isFinite(address.latitude) &&
        typeof address.longitude === "number" &&
        Number.isFinite(address.longitude);
      const payload = {
        label: address.label,
        address: address.address,
        landmark: address.landmark,
        isDefault: address.isDefault,
        ...(contactValue ? { contact: contactValue } : {}),
        ...(hasCoordinates ? { latitude: address.latitude, longitude: address.longitude } : {}),
        ...(hasCoordinates && address.formattedAddress?.trim()
          ? { formattedAddress: address.formattedAddress.trim() }
          : {}),
        ...(address.mapPinLabel ? { mapPinLabel: address.mapPinLabel } : {}),
        ...(address.deliveryInstructions
          ? { deliveryInstructions: address.deliveryInstructions }
          : {}),
      };
      const updated = address.id
        ? await authService.updateSavedAddress(address.id, payload)
        : await authService.createSavedAddress(payload);
      setAddresses(updated);
      setEditing(null);
      toast.success("Delivery address saved.");
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unable to save address right now.";
      setAddressError(message);
      toast.error(message);
    } finally {
      setSavingAddress(false);
    }
  }

  async function setDefaultAddress(addressId: string) {
    if (!apiConfigured || savingAddress) return;
    setSavingAddress(true);
    setAddressError("");
    try {
      const updated = await authService.updateSavedAddress(addressId, { isDefault: true });
      setAddresses(updated);
      toast.success("Default delivery address updated.");
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Unable to update default address right now.";
      setAddressError(message);
      toast.error(message);
    } finally {
      setSavingAddress(false);
    }
  }

  async function deleteAddress(addressId: string) {
    if (!apiConfigured) return;
    setAddressError("");
    try {
      const updated = await authService.deleteSavedAddress(addressId);
      setAddresses(updated);
      if (editing?.id === addressId) setEditing(null);
      toast.success("Saved address removed.");
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unable to remove address.";
      setAddressError(message);
      toast.error(message);
    }
  }

  if (apiConfigured && (verifyingSession || !activeSession)) {
    return (
      <div className="bg-light-surface text-light-on-surface font-body antialiased min-h-screen flex flex-col">
        <StorefrontHeader active="account" compact />
        <main
          id="main-content"
          tabIndex={-1}
          className="flex-1 max-w-6xl mx-auto w-full px-gutter-lg py-section-sm flex items-center justify-center"
        >
          <p role="status" className="font-body text-body-md text-light-on-surface-variant">
            Loading your account...
          </p>
        </main>
        <StorefrontFooter />
      </div>
    );
  }

  return (
    <div className="bg-warm-cream text-light-on-surface font-body antialiased min-h-screen flex flex-col">
      <StorefrontHeader active="account" compact />

      <main
        id="main-content"
        tabIndex={-1}
        className="flex-1 w-full bg-warm-cream overflow-x-clip flex flex-col lg:flex-row"
      >
        {/* Mobile & Tablet Account Navigation Header */}
        <div className="lg:hidden bg-gradient-to-r from-[#9c150e] to-primary-red text-white px-4 py-3 flex items-center justify-between gap-3 border-t border-white/15">
          <div className="flex items-center gap-3 min-w-0">
            <button
              ref={mobileToggleRef}
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open account navigation"
              aria-expanded={mobileNavOpen}
              aria-controls="account-mobile-drawer"
              className="w-10 h-10 rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center shrink-0"
            >
              <Icon name="menu" className="text-xl" />
            </button>
            <span className="font-display text-base font-bold truncate">
              {displayName || "My Account"}
            </span>
          </div>
          <Link
            to="/orders"
            className="shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/15 hover:bg-white/25 font-label text-xs font-semibold"
          >
            <Icon name="receipt_long" className="text-sm" />
            <span>My Orders</span>
          </Link>
        </div>

        {/* Mobile / Tablet Slide-In Drawer */}
        {mobileNavOpen ? (
          <div className="lg:hidden fixed inset-0 z-50 flex">
            <div
              className="fixed inset-0 bg-black/50"
              onClick={() => setMobileNavOpen(false)}
              aria-hidden="true"
            />
            <aside
              id="account-mobile-drawer"
              ref={mobileDrawerRef}
              aria-label="Account navigation drawer"
              className="relative w-72 max-w-[85vw] h-full bg-gradient-to-b from-[#9c150e] via-primary-red to-[#8f120b] shadow-2xl flex flex-col overflow-y-auto"
            >
              <button
                type="button"
                aria-label="Close account navigation"
                onClick={() => setMobileNavOpen(false)}
                className="absolute top-3 right-3 w-9 h-9 rounded-full bg-white/15 text-white flex items-center justify-center hover:bg-white/25"
              >
                <Icon name="close" className="text-lg" />
              </button>
              <AccountSidebarContent
                activeSection={activeSection}
                onSelectSection={setActiveSection}
                onLogout={handleLogout}
                onCloseMobile={() => setMobileNavOpen(false)}
              />
            </aside>
          </div>
        ) : null}

        {/* Desktop Left Crimson Sidebar */}
        <aside className="hidden lg:flex lg:w-[248px] xl:w-[268px] shrink-0 bg-gradient-to-b from-[#9c150e] via-primary-red to-[#8f120b] shadow-lg flex-col">
          <AccountSidebarContent
            activeSection={activeSection}
            onSelectSection={setActiveSection}
            onLogout={handleLogout}
          />
        </aside>

        {/* Right Main Content */}
        <div className="flex-1 min-w-0 relative px-4 sm:px-6 lg:px-10 py-6 sm:py-8">
          <div className="absolute top-0 right-4 sm:right-8 pointer-events-none">
            <AccountHeaderChefHat />
          </div>

          <div className="relative z-10 max-w-5xl mx-auto flex flex-col gap-5 sm:gap-6">
            {/* Page Heading */}
            <header className="pr-16 sm:pr-36">
              <h1 className="font-display text-3xl sm:text-[34px] leading-tight font-bold text-[#2b1810] inline-flex items-center flex-wrap">
                <span>My Account</span>
                <AccountHeadingAccent />
              </h1>
              <p className="font-body text-body-md text-[#6b5a52] mt-1">
                Manage your profile, addresses and account settings.
              </p>
            </header>

            {/* Top Two-Column Row: Profile Summary & Edit Profile */}
            <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-stretch">
              {/* Profile Summary Card */}
              <section
                aria-label="Profile Summary"
                className="md:col-span-5 rounded-2xl bg-white border border-[#f2e8dc] shadow-[0_4px_20px_rgba(61,32,20,0.06)] relative overflow-hidden p-6 pb-14 flex flex-col justify-center min-h-[210px]"
              >
                <div className="relative z-10 flex items-center gap-4 sm:gap-5">
                  <span
                    aria-hidden="true"
                    className="w-20 h-20 rounded-full bg-primary-yellow text-[#23150e] flex items-center justify-center font-display text-2xl font-bold shrink-0 shadow-xs"
                  >
                    {customerInitials}
                  </span>
                  <div className="min-w-0">
                    <h2 className="font-display text-xl sm:text-[22px] font-bold text-[#2b1810] break-words leading-snug">
                      {displayName || "Customer Account"}
                    </h2>
                    {displayPhone ? (
                      <p className="font-body text-body-sm text-[#6b5a52] tabular-nums break-words mt-0.5">
                        {displayPhone}
                      </p>
                    ) : null}
                    <span
                      className={`mt-2.5 inline-flex items-center gap-1.5 px-3 py-1 rounded-full font-label text-xs font-semibold ${
                        isEmailVerified
                          ? "bg-[#e6f4ea] text-[#15803d]"
                          : "bg-warm-cream text-light-on-surface-variant border border-light-outline-variant"
                      }`}
                    >
                      <Icon
                        name={isEmailVerified ? "check_circle" : "info"}
                        filled={isEmailVerified}
                        solid={isEmailVerified}
                        className="text-sm"
                      />
                      <span>{isEmailVerified ? "Email Verified" : "Email Unverified"}</span>
                    </span>
                  </div>
                </div>
                <ProfileSummaryWave />
              </section>

              {/* Edit Profile Card */}
              <form
                noValidate
                onSubmit={(event) => void saveProfile(event)}
                id="profile"
                className="md:col-span-7 scroll-mt-24 rounded-2xl bg-white border border-[#f2e8dc] shadow-[0_4px_20px_rgba(61,32,20,0.06)] p-6 flex flex-col justify-between gap-5"
              >
                <div className="flex flex-col gap-5">
                  <div className="flex items-start gap-3">
                    <span className="mt-0.5 text-primary-red shrink-0">
                      <Icon name="manage_accounts" className="text-2xl" />
                    </span>
                    <div>
                      <h2 className="font-display text-xl font-bold text-[#2b1810] leading-snug">
                        Edit Profile
                      </h2>
                      <p className="font-body text-body-sm text-[#6b5a52]">
                        Update your personal details.
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <label className="flex flex-col gap-1.5">
                      <span className="font-label text-label-sm font-semibold text-[#2b1810]">
                        Full Name
                      </span>
                      <div className="relative flex items-center">
                        <Icon
                          name="person"
                          className="text-base text-[#6b5a52] absolute left-3.5 pointer-events-none"
                        />
                        <input
                          type="text"
                          className="min-w-0 w-full rounded-xl border border-[#e6dcd0] bg-white pl-10 pr-3.5 py-2.5 font-body text-body-md text-[#2b1810] focus:border-primary-red focus:ring-primary-red"
                          {...form.bind("name", "Full Name")}
                        />
                      </div>
                      <AuthError id={form.errorId("name")} message={form.errors["name"]} />
                    </label>

                    <label className="flex flex-col gap-1.5">
                      <span className="font-label text-label-sm font-semibold text-[#2b1810]">
                        Mobile Number
                      </span>
                      <div className="relative flex items-center">
                        <Icon
                          name="call"
                          className="text-base text-[#6b5a52] absolute left-3.5 pointer-events-none"
                        />
                        <input
                          type="tel"
                          disabled
                          className="min-w-0 w-full rounded-xl border border-[#ebdfd2] bg-[#fdf5e9] pl-10 pr-3.5 py-2.5 font-body text-body-md text-[#5c4b43] cursor-not-allowed"
                          {...form.bind("phone", "Mobile Number")}
                        />
                      </div>
                      <AuthError id={form.errorId("phone")} message={form.errors["phone"]} />
                    </label>

                    <label className="flex flex-col gap-1.5 sm:col-span-2">
                      <span className="font-label text-label-sm font-semibold text-[#2b1810]">
                        Email Address
                      </span>
                      <div className="relative flex items-center">
                        <Icon
                          name="mail"
                          className="text-base text-[#6b5a52] absolute left-3.5 pointer-events-none"
                        />
                        <input
                          type="email"
                          disabled
                          className="min-w-0 w-full rounded-xl border border-[#ebdfd2] bg-[#fdf5e9] pl-10 pr-3.5 py-2.5 font-body text-body-md text-[#5c4b43] cursor-not-allowed"
                          {...form.bind("email", "Email")}
                        />
                      </div>
                      <AuthError id={form.errorId("email")} message={form.errors["email"]} />
                    </label>
                  </div>
                  <AuthError message={profileError} />
                </div>

                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={savingProfile}
                    className="min-h-11 inline-flex items-center gap-2 px-6 py-2.5 rounded-full bg-primary-red hover:bg-[#b0251b] text-light-on-primary font-label text-label-md font-semibold shadow-sm transition-colors disabled:opacity-60"
                  >
                    <Icon name="save" className="text-base" />
                    <span>{savingProfile ? "Saving..." : "Save Changes"}</span>
                  </button>
                </div>
              </form>
            </div>

            {/* Saved Addresses Card */}
            <section
              id="saved-addresses"
              className="scroll-mt-24 rounded-2xl bg-white border border-[#f2e8dc] shadow-[0_4px_20px_rgba(61,32,20,0.06)] p-6 flex flex-col gap-5"
            >
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-start gap-3">
                  <span className="mt-0.5 text-primary-red shrink-0">
                    <Icon name="location_on" className="text-2xl" />
                  </span>
                  <div>
                    <h2 className="font-display text-xl font-bold text-[#2b1810] leading-snug">
                      Saved Addresses
                    </h2>
                    <p className="font-body text-body-sm text-[#6b5a52]">
                      Manage your delivery addresses for a faster checkout.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setActiveSection("addresses");
                    setEditing({
                      id: "",
                      label: "",
                      address: "",
                      landmark: "",
                      contact: activeSession?.phone ?? "",
                      formattedAddress: "",
                      mapPinLabel: "",
                      deliveryInstructions: "",
                      isDefault: addresses.length === 0,
                    });
                  }}
                  className="min-h-11 px-5 py-2 rounded-full bg-gradient-to-b from-[#ffe27a] to-[#f5b900] text-[#2b1810] font-label text-label-md font-semibold shadow-xs hover:brightness-95 transition shrink-0"
                >
                  + Add Address
                </button>
              </div>

              {addressError ? (
                <p role="alert" className="text-error font-body text-body-sm">
                  {addressError}
                </p>
              ) : null}

              {addressesLoading ? (
                <p role="status" className="font-body text-body-sm text-[#6b5a52]">
                  Loading saved addresses...
                </p>
              ) : addresses.length === 0 && !editing ? (
                <div className="py-6 flex flex-col items-center justify-center text-center">
                  <EmptyAddressMapArt />
                  <h3 className="font-display text-lg font-bold text-[#2b1810]">
                    No Addresses Saved Yet
                  </h3>
                  <p className="font-body text-body-sm text-[#6b5a52] mt-1">
                    Add a delivery address to get started.
                  </p>
                </div>
              ) : null}

              {addresses.length > 0 ? (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {addresses.map((address) => (
                    <div
                      key={address.id}
                      className={`text-left p-4 rounded-xl flex flex-col justify-between gap-3 ${
                        address.isDefault
                          ? "border-2 border-primary-red bg-light-primary-container"
                          : "border border-[#e6dcd0] bg-warm-cream/40"
                      }`}
                    >
                      <div>
                        <span
                          className={`inline-block font-label text-label-sm font-semibold ${
                            address.isDefault ? "text-light-on-primary-container" : "text-[#6b5a52]"
                          }`}
                        >
                          {address.label}
                          {address.isDefault ? " (Default)" : ""}
                        </span>
                        <p className="font-title text-title-md text-[#2b1810] mt-1 break-words">
                          {address.address}
                        </p>
                        {address.landmark ? (
                          <p className="font-body text-body-sm text-[#6b5a52] mt-0.5">
                            Landmark: {address.landmark}
                          </p>
                        ) : null}
                        {"contact" in address && address.contact ? (
                          <p className="font-body text-body-sm text-[#6b5a52]">
                            Contact: {address.contact}
                          </p>
                        ) : null}
                        {typeof address.latitude === "number" &&
                        typeof address.longitude === "number" ? (
                          <p className="font-mono text-xs text-[#6b5a52] mt-1 tabular-nums">
                            Pin: {address.latitude.toFixed(6)}, {address.longitude.toFixed(6)}
                          </p>
                        ) : null}
                      </div>
                      <div className="flex flex-wrap items-center gap-3">
                        <button
                          type="button"
                          onClick={() => setEditing(address)}
                          aria-label={`Edit ${address.label} address`}
                          className="font-label text-label-sm text-light-primary underline"
                        >
                          Edit
                        </button>
                        {apiConfigured && !address.isDefault ? (
                          <button
                            type="button"
                            disabled={savingAddress}
                            onClick={() => void setDefaultAddress(address.id)}
                            aria-label={`Set ${address.label} as default address`}
                            className="font-label text-label-sm text-[#2b1810] underline disabled:opacity-50"
                          >
                            Set Default
                          </button>
                        ) : null}
                        {apiConfigured ? (
                          <button
                            type="button"
                            onClick={() => void deleteAddress(address.id)}
                            aria-label={`Delete ${address.label} address`}
                            className="font-label text-label-sm text-error underline"
                          >
                            Delete
                          </button>
                        ) : null}
                      </div>
                    </div>
                  ))}
                </div>
              ) : null}

              {editing ? (
                <div className="rounded-xl border border-[#e6dcd0] bg-warm-cream/40 p-5">
                  <AccountAddressForm
                    key={editing.id || "new"}
                    address={editing}
                    saving={savingAddress}
                    onSave={saveAddress}
                    onCancel={() => setEditing(null)}
                  />
                </div>
              ) : null}
            </section>

            {/* Delete Account Card */}
            <section className="rounded-2xl bg-white border border-[#f2e8dc] shadow-[0_4px_20px_rgba(61,32,20,0.06)] p-6 flex flex-col gap-4">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                <div className="flex items-start gap-3">
                  <span className="mt-0.5 text-error shrink-0">
                    <Icon name="delete" className="text-2xl" />
                  </span>
                  <div>
                    <h2 className="font-display text-xl font-bold text-error leading-snug">
                      Delete Account
                    </h2>
                    <p className="font-body text-body-sm text-[#6b5a52] mt-0.5">
                      Permanently remove your account, saved profile and address data. This action
                      cannot be undone.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={deletionRequest?.status === "PENDING"}
                  onClick={() => {
                    setDeleteConfirmText("");
                    setDeleteError("");
                    setDeleteModalOpen(true);
                  }}
                  className="min-h-11 shrink-0 px-6 py-2.5 rounded-full border border-error text-error font-label text-label-md font-semibold hover:bg-light-primary-container transition-colors w-fit disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {deletionRequest?.status === "PENDING"
                    ? "Deletion Request Pending"
                    : "Request Account Deletion"}
                </button>
              </div>
              {deletionRequest?.status === "PENDING" ? (
                <div
                  role="status"
                  className="rounded-xl bg-[#fff8e6] border border-[#f0d998] px-4 py-3 font-body text-body-sm text-[#5c4200]"
                >
                  Your account deletion request has been submitted. Your account will be deleted
                  after Admin approval.
                </div>
              ) : null}
              {deletionRequest?.status === "REJECTED" ? (
                <div
                  role="status"
                  className="rounded-xl bg-[#fef2f2] border border-[#fecaca] px-4 py-3 font-body text-body-sm text-[#991b1b]"
                >
                  Your previous account deletion request was rejected by Admin.
                  {deletionRequest.rejectionReason
                    ? ` Reason: ${deletionRequest.rejectionReason}`
                    : " Your account remains active."}
                </div>
              ) : null}
            </section>
          </div>
        </div>
      </main>

      <StorefrontFooter />

      {deleteModalOpen ? (
        <Dialog
          open
          onOpenChange={(open) => {
            if (!open && !deleting) setDeleteModalOpen(false);
          }}
        >
          <DialogContent className="bg-light-surface-lowest text-light-on-surface rounded-xl border border-light-outline-variant p-gutter-lg max-h-[90vh] overflow-y-auto">
            <DialogTitle className="font-headline text-headline-md text-error">
              Confirm Account Deletion
            </DialogTitle>
            <DialogDescription className="font-body text-body-sm text-light-on-surface-variant">
              Submitting this request sends it to Owner Admin for approval. Your account remains
              active until Admin approves deletion. Once approved, your personal profile, saved
              addresses, and active sessions are permanently removed, historical financial records
              are anonymized, and your email and mobile number are released for future registration.
            </DialogDescription>
            <form
              noValidate
              onSubmit={(event) => void submitDeleteAccount(event)}
              className="flex flex-col gap-gutter-md mt-gutter-sm"
            >
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-sm text-light-on-surface">
                  Type DELETE to confirm
                </span>
                <input
                  type="text"
                  value={deleteConfirmText}
                  onChange={(e) => {
                    setDeleteConfirmText(e.target.value);
                    setDeleteError("");
                  }}
                  placeholder="DELETE"
                  className="min-w-0 w-full rounded-md border border-light-outline-variant px-gutter-md py-gutter-sm font-mono text-mono-md"
                />
              </label>
              {deleteError ? (
                <p role="alert" className="font-body text-body-sm text-error">
                  {deleteError}
                </p>
              ) : null}
              <div className="flex flex-wrap justify-end gap-gutter-sm">
                <button
                  type="button"
                  disabled={deleting}
                  onClick={() => setDeleteModalOpen(false)}
                  className="px-gutter-md py-gutter-xs rounded-full border border-light-outline-variant font-label text-label-sm disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={deleting}
                  className="px-gutter-lg py-gutter-xs rounded-full bg-error text-on-error font-label text-label-sm hover:opacity-90 disabled:opacity-50"
                >
                  {deleting ? "Submitting Request..." : "Submit Deletion Request"}
                </button>
              </div>
            </form>
          </DialogContent>
        </Dialog>
      ) : null}
    </div>
  );
}
