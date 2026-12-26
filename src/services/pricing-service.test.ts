import { afterEach, describe, expect, it } from "vitest";
import { mockTaxConfig } from "@/mocks/tax";
import { pricingService } from "./pricing-service";

const original = mockTaxConfig.rules.map((rule) => ({ ...rule }));
afterEach(() => {
  mockTaxConfig.rules = original.map((rule) => ({ ...rule }));
});

describe("checkout quote (demo tax data)", () => {
  it("keeps subtotal, tax breakdown and final payable as separate values", () => {
    const quote = pricingService.quote(42.25);
    expect(quote.subtotal).toBe(42.25);
    expect(quote.taxLines).toHaveLength(1);
    expect(quote.taxLines[0]?.amount).toBe(3.38);
    expect(quote.taxTotal).toBe(3.38);
    expect(quote.total).toBe(45.63);
    expect(quote.isDemo).toBe(true);
  });

  it("follows the configured tax data instead of a fixed 8%", () => {
    mockTaxConfig.rules = [
      { id: "a", label: "State Tax", shortLabel: "State", ratePercent: 5 },
      { id: "b", label: "City Tax", shortLabel: "City", ratePercent: 2.5 },
    ];
    const quote = pricingService.quote(100);
    expect(quote.taxLines.map((line) => line.label)).toEqual(["State Tax (5%)", "City Tax (2.5%)"]);
    expect(quote.taxLines.map((line) => line.amount)).toEqual([5, 2.5]);
    expect(quote.total).toBe(107.5);
  });
});
