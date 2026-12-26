import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Icon } from "@/components/common/Icon";
import { OpsError } from "@/components/admin/OpsControls";
import {
  LEGAL_PLACEHOLDER_DEFINITIONS,
  type LegalBusinessDetails,
  type StoreSettingsContactSuggestion,
} from "@/lib/legal-content";
import { legalPagesService } from "@/services/legal-pages-service";

interface LegalBusinessDetailsPanelProps {
  businessDetails: LegalBusinessDetails;
  storeSettingsSuggestion?: StoreSettingsContactSuggestion | null | undefined;
  highlightedKeys?: readonly string[];
  onUpdated: (next: LegalBusinessDetails) => void;
}

export function LegalBusinessDetailsPanel({
  businessDetails,
  storeSettingsSuggestion,
  highlightedKeys = [],
  onUpdated,
}: LegalBusinessDetailsPanelProps) {
  const [form, setForm] = useState<LegalBusinessDetails>(businessDetails);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    setForm(businessDetails);
  }, [businessDetails]);

  const highlightedSet = new Set(highlightedKeys);
  const missingRequiredCount = LEGAL_PLACEHOLDER_DEFINITIONS.filter(
    (def) => def.required && !form[def.field]?.trim(),
  ).length;

  const canImportStoreSettings = Boolean(
    storeSettingsSuggestion &&
    (storeSettingsSuggestion.supportEmail ||
      storeSettingsSuggestion.supportPhone ||
      storeSettingsSuggestion.kitchenAddress ||
      storeSettingsSuggestion.cityState),
  );

  function importFromStoreSettings() {
    if (!storeSettingsSuggestion) return;
    setForm((prev) => ({
      ...prev,
      ...(storeSettingsSuggestion.supportEmail && !prev.supportEmail.trim()
        ? { supportEmail: storeSettingsSuggestion.supportEmail }
        : {}),
      ...(storeSettingsSuggestion.supportPhone && !prev.supportPhone.trim()
        ? { supportPhone: storeSettingsSuggestion.supportPhone }
        : {}),
      ...(storeSettingsSuggestion.kitchenAddress && !prev.registeredAddress.trim()
        ? { registeredAddress: storeSettingsSuggestion.kitchenAddress }
        : {}),
      ...(storeSettingsSuggestion.cityState && !prev.cityState.trim()
        ? { cityState: storeSettingsSuggestion.cityState }
        : {}),
    }));
    toast.info(
      "Imported configured contact & address fields from Store Settings. Review and save.",
    );
  }

  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (saving) return;
    if (form.supportEmail.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.supportEmail.trim())) {
      setError("Enter a valid Support Email address.");
      return;
    }
    if (
      form.grievanceEmail.trim() &&
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.grievanceEmail.trim())
    ) {
      setError("Enter a valid Grievance Email address.");
      return;
    }
    setError("");
    setSaving(true);
    try {
      const res = await legalPagesService.updateBusinessDetails({
        legalEntityName: form.legalEntityName.trim(),
        registeredAddress: form.registeredAddress.trim(),
        fssaiLicenseNumber: form.fssaiLicenseNumber.trim(),
        gstinNumber: form.gstinNumber.trim(),
        grievanceOfficerName: form.grievanceOfficerName.trim(),
        grievanceEmail: form.grievanceEmail.trim(),
        supportEmail: form.supportEmail.trim(),
        supportPhone: form.supportPhone.trim(),
        cityState: form.cityState.trim(),
        refundTimelineBusinessDays: form.refundTimelineBusinessDays.trim(),
        claimWindowHours: form.claimWindowHours.trim(),
      });
      onUpdated(res.businessDetails);
      toast.success("Legal business details saved.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save business details.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form
      onSubmit={(e) => void save(e)}
      className="rounded-xl bg-light-surface-lowest border border-light-outline-variant p-gutter-lg flex flex-col gap-gutter-md"
    >
      <div className="flex flex-wrap items-start justify-between gap-gutter-sm">
        <div>
          <h2 className="font-headline text-headline-md text-light-on-surface">
            Reusable Business &amp; Legal Information
          </h2>
          <p className="font-body text-body-sm text-light-on-surface-variant mt-gutter-xs">
            Configure official legal entity, FSSAI, GSTIN, and grievance details once and insert or
            auto-resolve them across all three legal pages. Leave fields blank if not yet verified —
            nothing is fabricated.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-gutter-sm">
          {missingRequiredCount > 0 ? (
            <span className="inline-flex items-center gap-1.5 px-gutter-md py-1 rounded-full bg-light-secondary-container text-light-on-secondary-container font-label text-label-sm">
              <Icon name="warning" className="text-body-sm" />
              {missingRequiredCount} required detail{missingRequiredCount === 1 ? "" : "s"} missing
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 px-gutter-md py-1 rounded-full bg-success/15 text-success font-label text-label-sm">
              <Icon name="check_circle" className="text-body-sm" />
              All required details filled
            </span>
          )}
          {canImportStoreSettings ? (
            <button
              type="button"
              onClick={importFromStoreSettings}
              className="px-gutter-md py-1.5 rounded-full border border-light-outline-variant bg-light-surface font-label text-label-sm text-light-on-surface hover:bg-light-surface-container"
            >
              Prefill from Store Settings
            </button>
          ) : null}
        </div>
      </div>

      <OpsError message={error} />

      <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-md">
        {LEGAL_PLACEHOLDER_DEFINITIONS.map((def) => {
          const val = form[def.field] ?? "";
          const isMissing = !val.trim();
          const isHighlighted = highlightedSet.has(def.key) && isMissing;
          return (
            <label key={def.key} className="flex flex-col gap-gutter-xs">
              <span className="flex items-center justify-between gap-2 font-label text-label-sm text-light-on-surface">
                <span>
                  {def.label}{" "}
                  <code className="font-mono text-label-sm text-light-on-surface-variant">
                    {`{{${def.key}}}`}
                  </code>
                </span>
                {isHighlighted ? (
                  <span className="px-2 py-0.5 rounded-full bg-error/10 text-error font-label text-label-sm">
                    Required before publish
                  </span>
                ) : def.required && isMissing ? (
                  <span className="text-light-on-surface-variant font-body text-body-sm">
                    Not set
                  </span>
                ) : null}
              </span>
              <input
                type={
                  def.field === "supportEmail" || def.field === "grievanceEmail" ? "email" : "text"
                }
                value={val}
                placeholder={def.example}
                onChange={(e) => setForm((prev) => ({ ...prev, [def.field]: e.target.value }))}
                className={`min-h-11 rounded-md border px-gutter-md py-gutter-sm font-body text-body-md ${
                  isHighlighted
                    ? "border-error bg-light-primary-container/25"
                    : "border-light-outline-variant bg-light-surface-lowest"
                }`}
              />
            </label>
          );
        })}
      </div>

      <div className="flex items-center justify-end gap-gutter-sm pt-gutter-xs border-t border-light-outline-variant">
        <button
          type="submit"
          disabled={saving}
          className="min-h-11 px-gutter-xl py-gutter-sm rounded-full bg-primary-red text-light-on-primary font-label text-label-sm disabled:opacity-60"
        >
          {saving ? "Saving Details..." : "Save Business Details"}
        </button>
      </div>
    </form>
  );
}
