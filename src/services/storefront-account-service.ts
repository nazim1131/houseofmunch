import {
  savedAddresses,
  contactDetails,
  otpDemoConfig,
  type SavedAddress,
} from "@/mocks/storefront-account";
import { shouldUseBackendApi } from "@/services/api";

// A presentation-only draft, not an authenticated or verified session.
let pendingEmail = otpDemoConfig.email;
let addresses: SavedAddress[] = shouldUseBackendApi()
  ? []
  : savedAddresses.map((address) => ({ ...address }));
export const storefrontAccountService = {
  getOtpDemo: () => ({
    ...otpDemoConfig,
    email: pendingEmail,
    initialDigits: shouldUseBackendApi() ? [] : [...otpDemoConfig.initialDigits],
  }),
  setPendingEmail: (email: string): void => {
    pendingEmail = email.trim().toLowerCase();
  },
  clearSessionData: (): void => {
    pendingEmail = "";
    addresses = shouldUseBackendApi() ? [] : savedAddresses.map((address) => ({ ...address }));
  },
  getContact: () => ({ ...contactDetails }),
  listAddresses: (): SavedAddress[] => addresses.map((address) => ({ ...address })),
  saveAddress: (next: SavedAddress): void => {
    addresses = addresses.some((address) => address.id === next.id)
      ? addresses.map((address) => (address.id === next.id ? { ...next } : address))
      : [...addresses, { ...next }];
  },
};
