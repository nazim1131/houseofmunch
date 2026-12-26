import { createFileRoute, Link } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { AdminShell } from "@/components/layout/AdminShell";
import { OpsError } from "@/components/admin/OpsControls";
import { shouldUseBackendApi } from "@/services/api";
import { settingsService } from "@/services/admin-settings-service";
import { publicSettingsService } from "@/services/public-settings-service";
import { privateHead } from "@/lib/seo";

export const Route = createFileRoute("/admin/settings")({
  head: () =>
    privateHead(
      "Admin — Store Settings | House of Munch",
      "House of Munch owner admin settings workspace.",
    ),
  component: OpsSettingsPage,
});

function OpsSettingsPage() {
  const apiMode = shouldUseBackendApi();
  const [form, setForm] = useState(() => ({
    ...settingsService.get(),
    supportEmail: "",
    addressLine1: "",
    addressLine2: "",
    city: "",
    state: "",
    pinCode: "",
    country: "India",
    taxLabel: "GST",
    taxShortLabel: "GST",
  }));
  const [loading, setLoading] = useState(() => apiMode);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [gaps, setGaps] = useState<string[]>([]);

  const loadSettings = useCallback(async () => {
    if (!apiMode) return;
    setLoading(true);
    setError("");
    try {
      const s = await settingsService.getAdminSettings();
      setForm({
        open: s.manualStoreOpen ?? s.storeOpen,
        businessName: s.businessName,
        phone: s.supportPhone,
        supportEmail: s.supportEmail,
        addressLine1: s.addressLine1 ?? "",
        addressLine2: s.addressLine2 ?? "",
        city: s.city ?? "",
        state: s.state ?? "",
        pinCode: s.pinCode ?? "",
        country: s.country || "India",
        opening: s.openingTime,
        closing: s.closingTime,
        maxPrep: String(s.maxPrepExtensionMinutes),
        tax: s.taxRatePercent !== null ? String(s.taxRatePercent) : "",
        taxLabel: s.taxLabel,
        taxShortLabel: s.taxShortLabel,
      });
      setGaps(s.configurationGaps ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load store settings.");
    } finally {
      setLoading(false);
    }
  }, [apiMode]);

  useEffect(() => {
    void loadSettings();
  }, [loadSettings]);

  async function save() {
    if (saving) return;
    const time = /^(0?[1-9]|1[0-2]):[0-5]\d\s?(AM|PM)$/i;
    if (!form.businessName.trim()) {
      setError("Business name is required.");
      return;
    }
    const phoneTrimmed = form.phone.trim();
    if (
      phoneTrimmed &&
      (phoneTrimmed.replace(/\D/g, "").length < 10 || phoneTrimmed.replace(/\D/g, "").length > 15)
    ) {
      setError("Enter a valid support phone number (10–15 digits).");
      return;
    }
    if (form.supportEmail.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.supportEmail.trim())) {
      setError("Enter a valid support email address.");
      return;
    }
    const openTrimmed = form.opening.trim();
    const closeTrimmed = form.closing.trim();
    if (Boolean(openTrimmed) !== Boolean(closeTrimmed)) {
      setError("Provide both opening and closing times, such as 11:00 AM and 11:30 PM.");
      return;
    }
    if (
      openTrimmed &&
      closeTrimmed &&
      (!time.test(openTrimmed) ||
        !time.test(closeTrimmed) ||
        openTrimmed.toUpperCase() === closeTrimmed.toUpperCase())
    ) {
      setError("Enter different opening and closing times, such as 11:00 AM and 11:30 PM.");
      return;
    }
    const line1 = form.addressLine1.trim();
    const line2 = form.addressLine2.trim();
    const city = form.city.trim();
    const state = form.state.trim();
    const pinCode = form.pinCode.trim();
    const country = form.country.trim() || "India";
    const hasAnyAddress = Boolean(line1 || line2 || city || state || pinCode);
    if (hasAnyAddress) {
      if (line1.length < 3 || city.length < 2 || state.length < 2) {
        setError("Complete kitchen address requires Address Line 1, City, and State.");
        return;
      }
      if (!/^\d{6}$/.test(pinCode)) {
        setError("Enter a valid 6-digit kitchen PIN code.");
        return;
      }
    }
    if (
      !form.tax.trim() ||
      !Number.isFinite(Number(form.tax)) ||
      Number(form.tax) < 0 ||
      Number(form.tax) > 100
    ) {
      setError("Tax rate must be between 0 and 100.");
      return;
    }
    setError("");
    if (!apiMode) {
      toast.success("Demo: store settings saved for this page session only.");
      return;
    }
    setSaving(true);
    try {
      const updated = await settingsService.updateAdminSettings({
        storeOpen: form.open,
        businessName: form.businessName.trim(),
        supportPhone: phoneTrimmed,
        supportEmail: form.supportEmail.trim(),
        addressLine1: line1,
        addressLine2: line2,
        city,
        state,
        pinCode,
        country,
        openingTime: openTrimmed,
        closingTime: closeTrimmed,
        taxRatePercent: Number(form.tax),
        taxLabel: form.taxLabel.trim() || "Taxes",
        taxShortLabel: form.taxShortLabel.trim() || "Taxes",
      });
      setForm({
        open: updated.manualStoreOpen ?? updated.storeOpen,
        businessName: updated.businessName,
        phone: updated.supportPhone,
        supportEmail: updated.supportEmail,
        addressLine1: updated.addressLine1 ?? "",
        addressLine2: updated.addressLine2 ?? "",
        city: updated.city ?? "",
        state: updated.state ?? "",
        pinCode: updated.pinCode ?? "",
        country: updated.country || "India",
        opening: updated.openingTime,
        closing: updated.closingTime,
        maxPrep: String(updated.maxPrepExtensionMinutes),
        tax: updated.taxRatePercent !== null ? String(updated.taxRatePercent) : "",
        taxLabel: updated.taxLabel,
        taxShortLabel: updated.taxShortLabel,
      });
      publicSettingsService.applyPublicSnapshot(updated);
      setGaps(updated.configurationGaps ?? []);
      toast.success("Store settings saved to backend.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save store settings.");
    } finally {
      setSaving(false);
    }
  }
  return (
    <AdminShell active="settings">
      <header className="bg-light-surface-lowest border-b border-light-outline-variant px-gutter-lg py-gutter-md flex flex-wrap items-center justify-between gap-gutter-md">
        <div className="flex flex-wrap items-center gap-gutter-md">
          <h1 className="font-headline text-headline-md text-light-on-surface">Store Settings</h1>
          <nav aria-label="Settings sections" className="flex items-center gap-gutter-xs">
            <span className="px-gutter-md py-1 rounded-full bg-primary-red text-light-on-primary font-label text-label-sm">
              Store Settings
            </span>
            <Link
              to="/admin/settings/legal-pages"
              className="px-gutter-md py-1 rounded-full border border-light-outline-variant bg-light-surface-lowest font-label text-label-sm text-light-on-surface hover:bg-light-surface-container"
            >
              Legal Pages
            </Link>
          </nav>
        </div>
        <button
          type="button"
          disabled={saving || loading}
          className="min-h-11 px-gutter-xl py-gutter-sm rounded-full bg-primary-red text-light-on-primary font-label text-label-sm disabled:opacity-60"
          onClick={() => void save()}
        >
          {saving ? "Saving..." : "Save Store Settings"}
        </button>
      </header>
      <main className="p-gutter-lg max-w-4xl flex flex-col gap-gutter-lg">
        {loading ? (
          <p role="status" className="font-body text-body-sm text-light-on-surface-variant">
            Loading store configuration...
          </p>
        ) : null}
        {gaps.length > 0 ? (
          <div
            role="note"
            className="rounded-xl bg-light-secondary-container text-light-on-secondary-container p-gutter-md font-body text-body-sm"
          >
            Configuration attention required: {gaps.join(" • ")}
          </div>
        ) : null}
        <OpsError message={error} />
        <section className="rounded-xl bg-light-surface-lowest p-gutter-xl border border-light-outline-variant flex items-center justify-between">
          <div>
            <h2 className="font-headline text-headline-md">Store Open / Closed Status</h2>
            <p className="font-body text-body-sm text-light-on-surface-variant">
              Controls whether customers can place new orders on House of Munch.
            </p>
          </div>
          <label className="inline-flex items-center gap-gutter-sm cursor-pointer">
            <input
              type="checkbox"
              checked={form.open}
              onChange={(e) => setForm((value) => ({ ...value, open: e.target.checked }))}
              className="rounded-sm text-success focus:ring-success"
            />
            <span
              className={`px-gutter-md py-gutter-xs rounded-full font-label text-label-sm ${form.open ? "bg-success text-on-success" : "bg-error text-on-error"}`}
            >
              {form.open ? "Open Now" : "Closed"}
            </span>
          </label>
        </section>
        <section className="rounded-xl bg-light-surface-lowest p-gutter-xl border border-light-outline-variant grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
          <h2 className="font-headline text-headline-md sm:col-span-2">Business &amp; Hours</h2>
          <label className="flex flex-col gap-gutter-xs">
            <span className="font-label text-label-sm">Business Name</span>
            <input
              type="text"
              value={form.businessName}
              onChange={(e) => setForm((value) => ({ ...value, businessName: e.target.value }))}
              className="rounded-md border border-light-outline-variant px-gutter-md py-gutter-sm"
            />
          </label>
          <label className="flex flex-col gap-gutter-xs">
            <span className="font-label text-label-sm">Support Phone</span>
            <input
              type="tel"
              value={form.phone}
              onChange={(e) => setForm((value) => ({ ...value, phone: e.target.value }))}
              className="rounded-md border border-light-outline-variant px-gutter-md py-gutter-sm"
            />
          </label>
          <label className="flex flex-col gap-gutter-xs">
            <span className="font-label text-label-sm">Support Email</span>
            <input
              type="email"
              value={form.supportEmail}
              placeholder="Not configured yet"
              onChange={(e) => setForm((value) => ({ ...value, supportEmail: e.target.value }))}
              className="rounded-md border border-light-outline-variant px-gutter-md py-gutter-sm"
            />
          </label>
          <label className="flex flex-col gap-gutter-xs">
            <span className="font-label text-label-sm">Opening Time</span>
            <input
              type="text"
              value={form.opening}
              placeholder="e.g. 11:00 AM"
              onChange={(e) => setForm((value) => ({ ...value, opening: e.target.value }))}
              className="rounded-md border border-light-outline-variant px-gutter-md py-gutter-sm"
            />
          </label>
          <label className="flex flex-col gap-gutter-xs">
            <span className="font-label text-label-sm">Closing Time</span>
            <input
              type="text"
              value={form.closing}
              placeholder="e.g. 11:30 PM"
              onChange={(e) => setForm((value) => ({ ...value, closing: e.target.value }))}
              className="rounded-md border border-light-outline-variant px-gutter-md py-gutter-sm"
            />
          </label>
        </section>
        <section className="rounded-xl bg-light-surface-lowest p-gutter-xl border border-light-outline-variant grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
          <h2 className="font-headline text-headline-md sm:col-span-2">Kitchen Address</h2>
          <label className="flex flex-col gap-gutter-xs sm:col-span-2">
            <span className="font-label text-label-sm">Address Line 1</span>
            <input
              type="text"
              value={form.addressLine1}
              placeholder="Building / Street / Shop No."
              onChange={(e) => setForm((value) => ({ ...value, addressLine1: e.target.value }))}
              className="rounded-md border border-light-outline-variant px-gutter-md py-gutter-sm"
            />
          </label>
          <label className="flex flex-col gap-gutter-xs sm:col-span-2">
            <span className="font-label text-label-sm">Address Line 2 (Optional)</span>
            <input
              type="text"
              value={form.addressLine2}
              placeholder="Landmark, Floor or Area (optional)"
              onChange={(e) => setForm((value) => ({ ...value, addressLine2: e.target.value }))}
              className="rounded-md border border-light-outline-variant px-gutter-md py-gutter-sm"
            />
          </label>
          <label className="flex flex-col gap-gutter-xs">
            <span className="font-label text-label-sm">City</span>
            <input
              type="text"
              value={form.city}
              placeholder="e.g. Noida"
              onChange={(e) => setForm((value) => ({ ...value, city: e.target.value }))}
              className="rounded-md border border-light-outline-variant px-gutter-md py-gutter-sm"
            />
          </label>
          <label className="flex flex-col gap-gutter-xs">
            <span className="font-label text-label-sm">State</span>
            <input
              type="text"
              value={form.state}
              placeholder="e.g. Uttar Pradesh"
              onChange={(e) => setForm((value) => ({ ...value, state: e.target.value }))}
              className="rounded-md border border-light-outline-variant px-gutter-md py-gutter-sm"
            />
          </label>
          <label className="flex flex-col gap-gutter-xs">
            <span className="font-label text-label-sm">PIN Code</span>
            <input
              type="text"
              inputMode="numeric"
              maxLength={6}
              value={form.pinCode}
              placeholder="6-digit PIN"
              onChange={(e) => setForm((value) => ({ ...value, pinCode: e.target.value }))}
              className="rounded-md border border-light-outline-variant px-gutter-md py-gutter-sm"
            />
          </label>
          <label className="flex flex-col gap-gutter-xs">
            <span className="font-label text-label-sm">Country</span>
            <input
              type="text"
              value={form.country}
              placeholder="India"
              onChange={(e) => setForm((value) => ({ ...value, country: e.target.value }))}
              className="rounded-md border border-light-outline-variant px-gutter-md py-gutter-sm"
            />
          </label>
        </section>
        <section className="rounded-xl bg-light-surface-lowest p-gutter-xl border border-light-outline-variant grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
          <h2 className="font-headline text-headline-md sm:col-span-2">
            Preparation, Tax &amp; Delivery
          </h2>
          <label className="flex flex-col gap-gutter-xs">
            <span className="font-label text-label-sm">Max Prep Extension (mins)</span>
            <input
              type="number"
              value={form.maxPrep}
              readOnly
              disabled
              className="rounded-md border border-light-outline-variant bg-light-surface px-gutter-md py-gutter-sm"
            />
          </label>
          <label className="flex flex-col gap-gutter-xs">
            <span className="font-label text-label-sm">Tax Rate (%)</span>
            <input
              type="number"
              value={form.tax}
              onChange={(e) => setForm((value) => ({ ...value, tax: e.target.value }))}
              className="rounded-md border border-light-outline-variant px-gutter-md py-gutter-sm"
            />
          </label>
          <p className="sm:col-span-2 font-body text-body-sm text-light-on-surface-variant">
            Delivery Mode: External Delivery Service (Customer pays delivery partner directly).
          </p>
        </section>
      </main>
    </AdminShell>
  );
}
