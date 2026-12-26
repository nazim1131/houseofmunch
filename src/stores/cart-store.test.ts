import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { cartActions, cartCount, cartStore, cartSubtotal, revalidateCart } from "./cart-store";
import { menuActions } from "./menu-store";

describe("cart", () => {
  beforeEach(() => {
    menuActions.reset();
    cartActions.clear();
  });

  afterEach(() => {
    menuActions.reset();
  });

  it("prices add-ons per unit: 2x Double Smash Melt + cheddar is ₹30", () => {
    cartActions.add("double-smash-melt", ["extra-cheddar"], 2);
    expect(cartSubtotal(cartStore.get())).toBe(30);
  });

  it("matches the design bag: 4 items, ₹42.25 subtotal", () => {
    cartActions.add("double-smash-melt", ["extra-cheddar"], 2);
    cartActions.add("crispy-peri-fries");
    cartActions.add("belgian-choco-shake");
    expect(cartCount(cartStore.get())).toBe(4);
    expect(cartSubtotal(cartStore.get())).toBe(42.25);
  });

  it("removes a line when its quantity drops to zero", () => {
    cartActions.add("crispy-peri-fries");
    cartActions.changePlainQuantity("crispy-peri-fries", -1);
    expect(cartStore.get()).toHaveLength(0);
  });

  it("blocks adding unavailable products or products under inactive categories", () => {
    menuActions.setProductAvailability("belgian-choco-shake", false);
    const soldOutResult = cartActions.add("belgian-choco-shake");
    expect(soldOutResult.ok).toBe(false);
    expect(soldOutResult.reason).toMatch(/unavailable|sold out/i);
    expect(cartStore.get()).toHaveLength(0);

    menuActions.setCategoryActive("parathas", false);
    const inactiveCatResult = cartActions.add("aloo-pyaaz-stuffed-paratha");
    expect(inactiveCatResult.ok).toBe(false);
    expect(inactiveCatResult.reason).toMatch(/inactive/i);
    expect(cartStore.get()).toHaveLength(0);
  });

  it("flags unavailable items in cart without silently deleting them and allows manual removal", () => {
    cartActions.add("belgian-choco-shake");
    cartActions.add("crispy-peri-fries");
    menuActions.setProductAvailability("belgian-choco-shake", false);

    // Item remains in cart so customer isn't surprised
    expect(cartStore.get()).toHaveLength(2);

    const validation = revalidateCart(cartStore.get());
    expect(validation.valid).toBe(false);
    expect(validation.unavailableLines).toHaveLength(1);
    expect(validation.unavailableLines[0]?.productId).toBe("belgian-choco-shake");

    // Increasing quantity is blocked while decreasing / removing works
    const inc = cartActions.changeQuantity("belgian-choco-shake|", 1);
    expect(inc.ok).toBe(false);

    cartActions.removeUnavailable();
    expect(cartStore.get()).toHaveLength(1);
    expect(cartStore.get()[0]?.productId).toBe("crispy-peri-fries");
  });
});
