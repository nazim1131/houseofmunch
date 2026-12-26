import { storefrontOrdersService } from "@/services/storefront-orders-service";
import type { SavedAddress } from "@/mocks/storefront-orders";
import type { PersistedCustomerAddress } from "@/services/auth-service";

export type SelectableCheckoutAddress = SavedAddress | PersistedCustomerAddress;

export function CheckoutAddressSelector({
  selectedId,
  addresses,
  loading = false,
  onSelect,
}: {
  selectedId: string;
  addresses?: SelectableCheckoutAddress[];
  loading?: boolean;
  onSelect: (address: SelectableCheckoutAddress) => void;
}) {
  const saved = addresses ?? storefrontOrdersService.savedAddresses();
  if (loading) {
    return (
      <p
        role="status"
        className="rounded-xl border border-light-outline-variant bg-light-surface p-gutter-md font-body text-body-sm text-light-on-surface-variant"
      >
        Loading saved delivery addresses...
      </p>
    );
  }
  if (saved.length === 0) {
    return (
      <p className="rounded-xl border border-light-outline-variant bg-light-surface p-gutter-md font-body text-body-sm text-light-on-surface-variant">
        No saved addresses on your account yet. Enter your delivery address below or save one from
        your account profile.
      </p>
    );
  }
  return (
    <fieldset className="flex flex-col gap-gutter-sm">
      <legend className="font-label text-label-lg">Saved Addresses</legend>
      {saved.map((address) => (
        <label
          key={address.id}
          className="flex items-center gap-gutter-sm p-gutter-md rounded-xl border border-light-outline-variant cursor-pointer"
        >
          <input
            type="radio"
            name="saved-address"
            checked={address.id === selectedId}
            onChange={() => onSelect(address)}
            onClick={() => onSelect(address)}
            className="text-light-primary focus:ring-light-primary"
          />
          <span className="font-body text-body-md">
            {address.label}
            {"isDefault" in address && address.isDefault ? " (Default)" : ""}: {address.address}
          </span>
        </label>
      ))}
    </fieldset>
  );
}
