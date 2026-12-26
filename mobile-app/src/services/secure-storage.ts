import * as SecureStore from "expo-secure-store";

/**
 * Hardware-backed credential storage wrapper using Expo SecureStore.
 * Never use AsyncStorage or unencrypted local storage for access/refresh tokens.
 */
const KEYS = {
  accessToken: "hom_owner_access_token",
  refreshToken: "hom_owner_refresh_token",
} as const;

const STORE_OPTIONS: SecureStore.SecureStoreOptions = {
  keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
};

export const secureStorage = {
  async getAccessToken(): Promise<string | null> {
    return SecureStore.getItemAsync(KEYS.accessToken, STORE_OPTIONS);
  },

  async setAccessToken(token: string): Promise<void> {
    await SecureStore.setItemAsync(KEYS.accessToken, token, STORE_OPTIONS);
  },

  async getRefreshToken(): Promise<string | null> {
    return SecureStore.getItemAsync(KEYS.refreshToken, STORE_OPTIONS);
  },

  async setRefreshToken(token: string): Promise<void> {
    await SecureStore.setItemAsync(KEYS.refreshToken, token, STORE_OPTIONS);
  },

  async saveSessionTokens(accessToken: string, refreshToken: string): Promise<void> {
    await Promise.all([
      SecureStore.setItemAsync(KEYS.accessToken, accessToken, STORE_OPTIONS),
      SecureStore.setItemAsync(KEYS.refreshToken, refreshToken, STORE_OPTIONS),
    ]);
  },

  async clearSessionTokens(): Promise<void> {
    await Promise.all([
      SecureStore.deleteItemAsync(KEYS.accessToken, STORE_OPTIONS),
      SecureStore.deleteItemAsync(KEYS.refreshToken, STORE_OPTIONS),
    ]);
  },
};
