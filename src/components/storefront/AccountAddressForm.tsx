import { useState } from "react";
import { AuthError, useAuthForm } from "@/components/storefront/AuthForm";
import { MapLocationPicker } from "@/components/storefront/MapLocationPicker";
import { areValidCoordinates } from "@/lib/maps/providers";
import type { SavedAddress } from "@/mocks/storefront-account";

export interface EditableAddress extends SavedAddress {
  contact?: string;
  mapPinLabel?: string;
  deliveryInstructions?: string;
}

export function AccountAddressForm({
  address,
  saving = false,
  onSave,
  onCancel,
}: {
  address: EditableAddress;
  saving?: boolean;
  onSave: (address: EditableAddress) => void | Promise<void>;
  onCancel: () => void;
}) {
  const form = useAuthForm({
    label: address.label,
    address: address.address,
    landmark: address.landmark,
    contact: address.contact ?? "",
    mapPinLabel: address.mapPinLabel ?? "",
    deliveryInstructions: address.deliveryInstructions ?? "",
  });
  const [isDefault, setIsDefault] = useState(Boolean(address.isDefault));
  const [latitude, setLatitude] = useState<number | undefined>(
    areValidCoordinates(address.latitude, address.longitude) ? address.latitude : undefined,
  );
  const [longitude, setLongitude] = useState<number | undefined>(
    areValidCoordinates(address.latitude, address.longitude) ? address.longitude : undefined,
  );
  const [formattedAddress, setFormattedAddress] = useState<string>(address.formattedAddress ?? "");
  const [suggestedAddress, setSuggestedAddress] = useState<string>("");

  return (
    <form
      noValidate
      className="flex flex-col gap-gutter-md"
      onSubmit={(event) => {
        event.preventDefault();
        const errors: Record<string, string> = {};
        for (const key of ["label", "address"])
          if (!(form.values[key] ?? "").trim()) errors[key] = "This field is required.";
        form.setErrors(errors);
        if (Object.keys(errors).length) return;
        const hasCoords = areValidCoordinates(latitude, longitude);
        const nextAddress: EditableAddress = {
          id: address.id,
          label: (form.values["label"] ?? "").trim(),
          address: (form.values["address"] ?? "").trim(),
          landmark: (form.values["landmark"] ?? "").trim(),
          contact: (form.values["contact"] ?? "").trim(),
          mapPinLabel: (form.values["mapPinLabel"] ?? "").trim(),
          deliveryInstructions: (form.values["deliveryInstructions"] ?? "").trim(),
          isDefault,
          ...(hasCoords && latitude !== undefined && longitude !== undefined
            ? { latitude, longitude }
            : {}),
          ...(hasCoords && formattedAddress.trim()
            ? { formattedAddress: formattedAddress.trim() }
            : {}),
        };
        void onSave(nextAddress);
      }}
    >
      <h3 className="font-headline text-headline-md text-[#2b1810]">
        {address.id ? "Edit Address" : "Add Address"}
      </h3>
      <label className="flex flex-col gap-gutter-xs">
        <span className="font-label text-label-sm">Label</span>
        <input
          {...form.bind("label", "Label")}
          className="min-w-0 w-full rounded-md border border-light-outline-variant bg-white px-gutter-md py-gutter-sm font-body text-body-md"
        />
        <AuthError id={form.errorId("label")} message={form.errors["label"]} />
      </label>
      <label className="flex flex-col gap-gutter-xs">
        <span className="font-label text-label-sm">Address</span>
        <input
          {...form.bind("address", "Address")}
          className="min-w-0 w-full rounded-md border border-light-outline-variant bg-white px-gutter-md py-gutter-sm font-body text-body-md"
        />
        <AuthError id={form.errorId("address")} message={form.errors["address"]} />
      </label>

      {suggestedAddress && suggestedAddress !== (form.values["address"] ?? "").trim() ? (
        <div className="rounded-xl border border-[#ebdfd2] bg-[#fdf5e9] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2">
          <p className="font-body text-xs text-[#2b1810] min-w-0">
            Reverse-geocoded address: <span className="font-semibold">{suggestedAddress}</span>
          </p>
          <button
            type="button"
            onClick={() => {
              form.setValues((prev) => ({ ...prev, address: suggestedAddress }));
              setSuggestedAddress("");
            }}
            className="px-3 py-1 rounded-full bg-primary-yellow text-[#23150e] font-label text-xs font-semibold shrink-0"
          >
            Use Map Address
          </button>
        </div>
      ) : null}

      {/* Interactive Map Picker directly below the Address field */}
      <MapLocationPicker
        latitude={latitude}
        longitude={longitude}
        formattedAddress={formattedAddress}
        onCoordinatesChange={(coords) => {
          if (coords) {
            setLatitude(coords.latitude);
            setLongitude(coords.longitude);
          } else {
            setLatitude(undefined);
            setLongitude(undefined);
            setFormattedAddress("");
            setSuggestedAddress("");
          }
        }}
        onConfirmReverseGeocode={(result) => {
          setLatitude(result.latitude);
          setLongitude(result.longitude);
          if (result.formattedAddress) {
            setFormattedAddress(result.formattedAddress);
            const currentAddress = (form.values["address"] ?? "").trim();
            if (!currentAddress) {
              form.setValues((prev) => ({ ...prev, address: result.formattedAddress ?? "" }));
              form.setErrors((prev) => ({ ...prev, address: "" }));
              setSuggestedAddress("");
            } else if (currentAddress !== result.formattedAddress) {
              setSuggestedAddress(result.formattedAddress);
            }
          }
        }}
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
        <label className="flex flex-col gap-gutter-xs">
          <span className="font-label text-label-sm">Landmark (Optional)</span>
          <input
            {...form.bind("landmark", "Landmark (Optional)")}
            className="min-w-0 w-full rounded-md border border-light-outline-variant bg-white px-gutter-md py-gutter-sm font-body text-body-md"
          />
        </label>
        <label className="flex flex-col gap-gutter-xs">
          <span className="font-label text-label-sm">Handoff Contact (Optional)</span>
          <input
            {...form.bind("contact", "Handoff Contact (Optional)")}
            placeholder="+91 98765 43210"
            className="min-w-0 w-full rounded-md border border-light-outline-variant bg-white px-gutter-md py-gutter-sm font-body text-body-md"
          />
        </label>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
        <label className="flex flex-col gap-gutter-xs">
          <span className="font-label text-label-sm">Map Pin Label (Optional)</span>
          <input
            {...form.bind("mapPinLabel", "Map Pin Label (Optional)")}
            className="min-w-0 w-full rounded-md border border-light-outline-variant bg-white px-gutter-md py-gutter-sm font-body text-body-md"
          />
        </label>
        <label className="flex flex-col gap-gutter-xs">
          <span className="font-label text-label-sm">Delivery Instructions (Optional)</span>
          <input
            {...form.bind("deliveryInstructions", "Delivery Instructions (Optional)")}
            className="min-w-0 w-full rounded-md border border-light-outline-variant bg-white px-gutter-md py-gutter-sm font-body text-body-md"
          />
        </label>
      </div>
      <label className="flex items-center gap-gutter-xs font-body text-body-sm">
        <input
          type="checkbox"
          checked={isDefault}
          onChange={(event) => setIsDefault(event.target.checked)}
          className="rounded-sm border-light-outline text-light-primary focus:ring-light-primary"
        />
        <span>Set as default delivery address</span>
      </label>
      <div className="flex flex-wrap gap-gutter-sm">
        <button
          type="submit"
          disabled={saving}
          className="px-gutter-lg py-gutter-sm rounded-full bg-primary-red text-light-on-primary font-label text-label-lg disabled:opacity-60"
        >
          {saving ? "Saving..." : "Save Address"}
        </button>
        <button
          type="button"
          onClick={onCancel}
          className="px-gutter-lg py-gutter-sm rounded-full bg-primary-yellow text-light-on-secondary font-label text-label-lg"
        >
          Cancel
        </button>
      </div>
    </form>
  );
}
