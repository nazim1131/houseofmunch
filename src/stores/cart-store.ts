import { createStore } from "@/lib/create-store";
import { getProductAvailability } from "@/lib/availability";
import { apiClient, shouldUseBackendApi } from "@/services/api";
import { authService } from "@/services/auth-service";
import {
  mapServerPriceQuote,
  type BackendServerPriceQuote,
  type PriceQuote,
} from "@/services/pricing-service";
import { menuStore, type MenuCatalog } from "@/stores/menu-store";
import type { CartLine, Product } from "@/types";

export interface BackendCartLineView {
  lineId: string;
  productId: string;
  productSlug: string;
  name: string;
  image: string;
  veg: boolean;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
  note: string;
  addOnIds: string[];
  addOns: Array<{
    id: string;
    groupId: string;
    groupName: string;
    name: string;
    shortName?: string;
    price: number;
  }>;
  orderable: boolean;
  unavailableReason?: string;
}

export interface BackendCartView {
  customerId: string;
  items: BackendCartLineView[];
  itemCount: number;
  allOrderable: boolean;
  quote: BackendServerPriceQuote;
  updatedAt?: string;
}

/** Starting bag only for isolated non-API unit tests; live mode starts empty. */
const initialCart: CartLine[] = shouldUseBackendApi()
  ? []
  : [
      {
        lineId: "double-smash-melt|extra-cheddar",
        productId: "double-smash-melt",
        addOnIds: ["extra-cheddar"],
        quantity: 2,
      },
      {
        lineId: "crispy-peri-fries|",
        productId: "crispy-peri-fries",
        addOnIds: [],
        quantity: 1,
      },
      {
        lineId: "belgian-choco-shake|",
        productId: "belgian-choco-shake",
        addOnIds: [],
        quantity: 1,
      },
    ];

export const cartStore = createStore<CartLine[]>(
  initialCart,
  shouldUseBackendApi() ? undefined : "hom-cart-v1",
);
export const cartQuoteStore = createStore<PriceQuote | null>(null);
export const cartSyncStore = createStore<{ loading: boolean; error: string | null }>({
  loading: false,
  error: null,
});

const makeLineId = (productId: string, addOnIds: string[]) =>
  `${productId}|${[...addOnIds].sort().join(",")}`;

function isAuthenticatedCustomer(): boolean {
  const state = authService.getAuthState();
  return state.status === "authenticated" && state.session?.role === "customer";
}

function applyBackendCartView(view: BackendCartView): void {
  const mapped: CartLine[] = view.items.map((item) => ({
    lineId: item.lineId,
    productId: item.productSlug || item.productId,
    productSlug: item.productSlug,
    addOnIds: [...item.addOnIds],
    quantity: item.quantity,
    serverSynced: true,
    name: item.name,
    image: item.image,
    veg: item.veg,
    unitPrice: item.unitPrice,
    lineTotal: item.lineTotal,
    note: item.note,
    orderable: item.orderable,
    unavailableReason: item.unavailableReason ?? null,
  }));
  cartStore.set(mapped);
  cartQuoteStore.set(mapServerPriceQuote(view.quote));
  cartSyncStore.set({ loading: false, error: null });
}

export interface CartLineDetail extends CartLine {
  product: Product;
  /** Add-on names, or the product's default note when none are chosen. */
  note: string;
  /** Compact add-on list for narrow summaries, e.g. "+Cheddar". */
  shortNote: string;
  unitPrice: number;
  lineTotal: number;
  orderable: boolean;
  unavailableReason: string | null;
}

export interface CartValidationResult {
  valid: boolean;
  details: CartLineDetail[];
  unavailableLines: CartLineDetail[];
  missingProductIds: string[];
}

export function describeLine(
  line: CartLine,
  catalog: MenuCatalog = menuStore.get(),
): CartLineDetail | null {
  const product = catalog.products.find(
    (p) => p.id === line.productId || p._id === line.productId || p.slug === line.productId,
  );
  if (!product) {
    if (!line.serverSynced || !line.name) return null;
    const fallbackProduct: Product = {
      id: line.productSlug || line.productId,
      _id: line.productId,
      ...(line.productSlug ? { slug: line.productSlug } : {}),
      name: line.name,
      categoryId: "",
      description: "",
      longDescription: "",
      price: line.unitPrice ?? 0,
      veg: line.veg ?? true,
      image: line.image || "smashBurger",
      gallery: [line.image || "smashBurger"],
      addOns: [],
      defaultNote: line.note ?? "",
      prepMinutes: 15,
      available: line.orderable ?? true,
      pairsWith: [],
    };
    return {
      ...line,
      product: fallbackProduct,
      note: line.note ?? "",
      shortNote: "",
      unitPrice: line.unitPrice ?? 0,
      lineTotal: line.lineTotal ?? Math.round((line.unitPrice ?? 0) * line.quantity * 100) / 100,
      orderable: line.orderable ?? false,
      unavailableReason: line.unavailableReason ?? null,
    };
  }
  const availability = getProductAvailability(product, catalog.categories);
  const addOns = product.addOns.filter((a) => line.addOnIds.includes(a.id));
  const unitPrice =
    line.serverSynced && typeof line.unitPrice === "number"
      ? line.unitPrice
      : product.price + addOns.reduce((sum, a) => sum + a.price, 0);
  const effectiveOrderable = line.serverSynced ? Boolean(line.orderable) : availability.orderable;
  const effectiveReason = line.serverSynced
    ? (line.unavailableReason ?? availability.reason)
    : availability.reason;
  return {
    ...line,
    product,
    note:
      line.note ??
      (addOns.length ? addOns.map((a) => `+ ${a.name}`).join(", ") : product.defaultNote),
    shortNote: addOns.map((a) => `+${a.shortName ?? a.name}`).join(", "),
    unitPrice,
    lineTotal: line.lineTotal ?? Math.round(unitPrice * line.quantity * 100) / 100,
    orderable: effectiveOrderable,
    unavailableReason: effectiveReason,
  };
}

export function cartDetails(
  lines: CartLine[],
  catalog: MenuCatalog = menuStore.get(),
): CartLineDetail[] {
  return lines
    .map((line) => describeLine(line, catalog))
    .filter((l): l is CartLineDetail => l !== null);
}

export function revalidateCart(
  lines: CartLine[],
  catalog: MenuCatalog = menuStore.get(),
): CartValidationResult {
  const details: CartLineDetail[] = [];
  const missingProductIds: string[] = [];
  for (const line of lines) {
    const detail = describeLine(line, catalog);
    if (!detail) {
      missingProductIds.push(line.productId);
    } else {
      details.push(detail);
    }
  }
  const unavailableLines = details.filter((d) => !d.orderable);
  return {
    valid: details.length > 0 && unavailableLines.length === 0 && missingProductIds.length === 0,
    details,
    unavailableLines,
    missingProductIds,
  };
}

export function cartCount(lines: CartLine[]): number {
  return lines.reduce((sum, l) => sum + l.quantity, 0);
}

export function cartSubtotal(lines: CartLine[], catalog: MenuCatalog = menuStore.get()): number {
  const quote = cartQuoteStore.get();
  if (shouldUseBackendApi() && quote && lines.length > 0 && lines.every((l) => l.serverSynced)) {
    return quote.subtotal;
  }
  return (
    Math.round(cartDetails(lines, catalog).reduce((sum, l) => sum + l.lineTotal, 0) * 100) / 100
  );
}

/** Quantity of a product in the bag with no add-ons (used by menu cards). */
export function plainQuantity(lines: CartLine[], productId: string): number {
  return (
    lines.find(
      (l) =>
        (l.lineId === makeLineId(productId, []) ||
          l.productId === productId ||
          l.productSlug === productId) &&
        l.addOnIds.length === 0,
    )?.quantity ?? 0
  );
}

export interface CartMutationResult {
  ok: boolean;
  reason?: string;
}

export const cartActions = {
  add(
    productId: string,
    addOnIds: string[] = [],
    quantity = 1,
    catalog: MenuCatalog = menuStore.get(),
  ): CartMutationResult {
    const product = catalog.products.find((p) => p.id === productId);
    const availability = getProductAvailability(product, catalog.categories);
    if (!availability.orderable) {
      return {
        ok: false,
        reason: availability.reason ?? "This item cannot be added right now.",
      };
    }

    const validQuantity = Math.max(1, Math.floor(quantity));
    const lineId = makeLineId(productId, addOnIds);
    cartStore.set((lines) => {
      const existing = lines.find((l) => l.lineId === lineId);
      if (existing) {
        return lines.map((l) =>
          l.lineId === lineId ? { ...l, quantity: l.quantity + validQuantity } : l,
        );
      }
      return [
        ...lines,
        {
          lineId,
          productId,
          addOnIds: [...addOnIds].sort(),
          quantity: validQuantity,
        },
      ];
    });
    return { ok: true };
  },
  /** Changes a line's quantity by `delta`; decreases always work, increases check availability. */
  changeQuantity(
    lineId: string,
    delta: number,
    catalog: MenuCatalog = menuStore.get(),
  ): CartMutationResult {
    if (delta > 0) {
      const existing = cartStore.get().find((l) => l.lineId === lineId);
      if (existing) {
        const product = catalog.products.find((p) => p.id === existing.productId);
        const availability = getProductAvailability(product, catalog.categories);
        if (!availability.orderable) {
          return {
            ok: false,
            reason: availability.reason ?? "This item is currently unavailable.",
          };
        }
      }
    }
    cartStore.set((lines) =>
      lines
        .map((l) => (l.lineId === lineId ? { ...l, quantity: l.quantity + delta } : l))
        .filter((l) => l.quantity > 0),
    );
    return { ok: true };
  },
  /** Same as changeQuantity, addressed by product (plain line without add-ons). */
  changePlainQuantity(
    productId: string,
    delta: number,
    catalog: MenuCatalog = menuStore.get(),
  ): CartMutationResult {
    const lineId = makeLineId(productId, []);
    if (delta > 0 && !cartStore.get().some((l) => l.lineId === lineId)) {
      return cartActions.add(productId, [], delta, catalog);
    }
    return cartActions.changeQuantity(lineId, delta, catalog);
  },
  remove(lineId: string) {
    cartStore.set((lines) => lines.filter((l) => l.lineId !== lineId));
  },
  /** Removes only unavailable or missing items when explicitly requested by the customer. */
  removeUnavailable(catalog: MenuCatalog = menuStore.get()) {
    cartStore.set((lines) =>
      lines.filter((line) => {
        const detail = describeLine(line, catalog);
        return Boolean(detail?.orderable);
      }),
    );
  },
  clear() {
    cartStore.set([]);
    cartQuoteStore.set(null);
  },
  async syncFromBackend(mergeGuestItems = false): Promise<BackendCartView | null> {
    if (!shouldUseBackendApi() || !isAuthenticatedCustomer()) {
      return null;
    }
    cartSyncStore.set({ loading: true, error: null });
    try {
      if (mergeGuestItems) {
        const guestLines = cartStore.get().filter((l) => !l.serverSynced);
        for (const guest of guestLines) {
          await apiClient.post<BackendCartView>("/cart/items", {
            productId: guest.productId,
            addOnIds: guest.addOnIds,
            quantity: guest.quantity,
          });
        }
      }
      const view = await apiClient.get<BackendCartView>("/cart");
      applyBackendCartView(view);
      return view;
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Could not load your bag.";
      cartSyncStore.set({ loading: false, error: msg });
      throw err;
    }
  },
  async addViaApi(
    productId: string,
    addOnIds: string[] = [],
    quantity = 1,
    catalog: MenuCatalog = menuStore.get(),
  ): Promise<CartMutationResult> {
    if (!shouldUseBackendApi()) {
      return cartActions.add(productId, addOnIds, quantity, catalog);
    }
    const product = catalog.products.find(
      (p) => p.id === productId || p._id === productId || p.slug === productId,
    );
    const availability = getProductAvailability(product, catalog.categories);
    if (!availability.orderable) {
      return {
        ok: false,
        reason: availability.reason ?? "This item cannot be added right now.",
      };
    }
    if (!isAuthenticatedCustomer()) {
      return cartActions.add(product?.id ?? productId, addOnIds, quantity, catalog);
    }
    try {
      const view = await apiClient.post<BackendCartView>("/cart/items", {
        productId: product?._id ?? productId,
        addOnIds,
        quantity: Math.max(1, Math.floor(quantity)),
      });
      applyBackendCartView(view);
      return { ok: true };
    } catch (err) {
      return {
        ok: false,
        reason: err instanceof Error ? err.message : "Could not add item to bag.",
      };
    }
  },
  async changeQuantityViaApi(
    lineId: string,
    delta: number,
    catalog: MenuCatalog = menuStore.get(),
  ): Promise<CartMutationResult> {
    if (!shouldUseBackendApi() || !isAuthenticatedCustomer()) {
      return cartActions.changeQuantity(lineId, delta, catalog);
    }
    const existing = cartStore.get().find((l) => l.lineId === lineId);
    if (!existing) return { ok: false, reason: "Cart item not found." };
    const nextQty = existing.quantity + delta;
    try {
      const view =
        nextQty <= 0
          ? await apiClient.delete<BackendCartView>(`/cart/items/${encodeURIComponent(lineId)}`)
          : await apiClient.patch<BackendCartView>(`/cart/items/${encodeURIComponent(lineId)}`, {
              quantity: nextQty,
            });
      applyBackendCartView(view);
      return { ok: true };
    } catch (err) {
      return {
        ok: false,
        reason: err instanceof Error ? err.message : "Could not update item quantity.",
      };
    }
  },
  async changePlainQuantityViaApi(
    productId: string,
    delta: number,
    catalog: MenuCatalog = menuStore.get(),
  ): Promise<CartMutationResult> {
    if (!shouldUseBackendApi() || !isAuthenticatedCustomer()) {
      return cartActions.changePlainQuantity(productId, delta, catalog);
    }
    const existing = cartStore
      .get()
      .find(
        (l) =>
          (l.productId === productId || l.productSlug === productId) && l.addOnIds.length === 0,
      );
    if (!existing && delta > 0) {
      return cartActions.addViaApi(productId, [], delta, catalog);
    }
    if (!existing) return { ok: false, reason: "Cart item not found." };
    return cartActions.changeQuantityViaApi(existing.lineId, delta, catalog);
  },
  async removeViaApi(lineId: string): Promise<void> {
    if (!shouldUseBackendApi() || !isAuthenticatedCustomer()) {
      cartActions.remove(lineId);
      return;
    }
    const view = await apiClient.delete<BackendCartView>(
      `/cart/items/${encodeURIComponent(lineId)}`,
    );
    applyBackendCartView(view);
  },
  async removeUnavailableViaApi(catalog: MenuCatalog = menuStore.get()): Promise<void> {
    if (!shouldUseBackendApi() || !isAuthenticatedCustomer()) {
      cartActions.removeUnavailable(catalog);
      return;
    }
    const details = revalidateCart(cartStore.get(), catalog).unavailableLines;
    for (const line of details) {
      await cartActions.removeViaApi(line.lineId);
    }
  },
  async clearViaApi(): Promise<void> {
    if (!shouldUseBackendApi() || !isAuthenticatedCustomer()) {
      cartActions.clear();
      return;
    }
    try {
      const view = await apiClient.delete<BackendCartView>("/cart");
      applyBackendCartView(view);
    } catch {
      cartActions.clear();
    }
  },
};

export const useCartLines = () => cartStore.use((s) => s);
export const useCartCount = () => cartStore.use(cartCount);
export const useCartQuote = () => cartQuoteStore.use((s) => s);
export const useCartSync = () => cartSyncStore.use((s) => s);

if (typeof window !== "undefined") {
  let prevStatus = authService.getAuthState().status;
  authService.subscribeAuthState(() => {
    const next = authService.getAuthState();
    if (
      shouldUseBackendApi() &&
      next.status === "unauthenticated" &&
      prevStatus !== "unauthenticated"
    ) {
      cartStore.set([]);
      cartQuoteStore.set(null);
    }
    prevStatus = next.status;
  });
}
