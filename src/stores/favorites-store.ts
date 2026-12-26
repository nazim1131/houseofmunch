import { createStore } from "@/lib/create-store";

/**
 * Browser-local favourite dish IDs (persisted after hydration for SSR safety).
 * Backend customer favourites persistence is not implemented yet, so toggles save locally on this browser.
 */
export const favoritesStore = createStore<string[]>([], "hom-favorites-v1");

export const favoritesActions = {
  toggle(productId: string): boolean {
    let added = false;
    favoritesStore.set((prev) => {
      if (prev.includes(productId)) {
        added = false;
        return prev.filter((id) => id !== productId);
      }
      added = true;
      return [...prev, productId];
    });
    return added;
  },
};

export function useFavoriteIds(): string[] {
  return favoritesStore.use((ids) => ids);
}
