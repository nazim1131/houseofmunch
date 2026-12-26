import { ServiceUnavailableException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { InMemoryModel } from "../../test/helpers/in-memory-auth-models";
import { paiseToRupees, PricingService, rupeesToPaise } from "./pricing.service";

describe("PricingService", () => {
  function makeConfig(config: Record<string, unknown>): ConfigService {
    return {
      get: (key: string) => config[key],
    } as unknown as ConfigService;
  }

  function makeService(config: Record<string, unknown>, settingsModel?: InMemoryModel) {
    return new PricingService(makeConfig(config), settingsModel as never);
  }

  it("converts INR to integer paise cleanly without IEEE-754 floating-point drift", () => {
    expect(rupeesToPaise(299.99)).toBe(29999);
    expect(rupeesToPaise(0.1 + 0.2)).toBe(30);
    expect(paiseToRupees(30049)).toBe(300.49);
  });

  it("handles missing tax configuration honestly on cart preview and blocks checkout", async () => {
    const settingsModel = new InMemoryModel(["key"]);
    const service = makeService(
      {
        "pricing.taxRateBps": null,
        "pricing.taxRatePercent": null,
      },
      settingsModel,
    );

    const taxConfig = await service.getTaxConfiguration();
    expect(taxConfig.configured).toBe(false);
    expect(taxConfig.source).toBe("UNCONFIGURED");

    const cartPreview = await service.quoteTotals(50000, 4500);
    expect(cartPreview).toMatchObject({
      taxConfigured: false,
      itemsSubtotalPaise: 50000,
      addOnsSubtotalPaise: 4500,
      subtotalPaise: 54500,
      subtotal: 545,
      taxTotalPaise: null,
      totalPaise: null,
    });

    await expect(service.quoteTotals(50000, 4500, { requireTaxConfig: true })).rejects.toThrow(
      ServiceUnavailableException,
    );
  });

  it("uses environment fallback when no database setting exists", async () => {
    const settingsModel = new InMemoryModel(["key"]);
    const service = makeService(
      {
        "pricing.taxRateBps": 500,
        "pricing.taxRatePercent": 5,
        "pricing.taxLabel": "GST",
        "pricing.taxShortLabel": "GST",
      },
      settingsModel,
    );

    const taxConfig = await service.getTaxConfiguration();
    expect(taxConfig).toEqual({
      configured: true,
      source: "ENVIRONMENT",
      taxRatePercent: 5,
      taxRateBps: 500,
      taxLabel: "GST",
      taxShortLabel: "GST",
    });

    const quote = await service.quoteTotals(29900, 4500, { requireTaxConfig: true });
    expect(quote).toMatchObject({
      taxConfigured: true,
      itemsSubtotalPaise: 29900,
      addOnsSubtotalPaise: 4500,
      subtotalPaise: 34400,
      deliveryFeePaise: 0,
      taxTotalPaise: 1720,
      totalPaise: 36120,
      subtotal: 344,
      taxTotal: 17.2,
      total: 361.2,
    });
    expect(quote.taxLines[0]).toMatchObject({
      label: "GST (5%)",
      shortLabel: "GST (5%)",
      ratePercent: 5,
      amountPaise: 1720,
      amount: 17.2,
    });
  });

  it("prioritizes persisted store_settings over environment config without stale state", async () => {
    const settingsModel = new InMemoryModel(["key"]);
    const service = makeService(
      {
        "pricing.taxRateBps": 500,
        "pricing.taxRatePercent": 5,
        "pricing.taxLabel": "GST",
        "pricing.taxShortLabel": "GST",
      },
      settingsModel,
    );

    // Initially falls back to 5% env
    const initialQuote = await service.quoteTotals(10000, 0, { requireTaxConfig: true });
    expect(initialQuote.totalPaise).toBe(10500);

    // Persisted DB setting (12%, custom label) immediately overrides env
    const created = await settingsModel.create({
      key: "default",
      taxRatePercent: 12,
      taxLabel: "Restaurant GST",
      taxShortLabel: "GST",
    });

    const updatedQuote = await service.quoteTotals(10000, 0, { requireTaxConfig: true });
    expect(updatedQuote.taxTotalPaise).toBe(1200);
    expect(updatedQuote.totalPaise).toBe(11200);
    expect(updatedQuote.taxLines[0]).toMatchObject({
      label: "Restaurant GST (12%)",
      shortLabel: "GST (12%)",
      ratePercent: 12,
    });

    // Updating DB setting to 0% zero-rated tax stays configured (not treated as missing)
    created.taxRatePercent = 0;
    await (created as unknown as { save(): Promise<unknown> }).save();
    const zeroRateQuote = await service.quoteTotals(10000, 0, { requireTaxConfig: true });
    expect(zeroRateQuote.taxConfigured).toBe(true);
    expect(zeroRateQuote.taxTotalPaise).toBe(0);
    expect(zeroRateQuote.totalPaise).toBe(10000);

    // Clearing DB tax override reverts cleanly to env fallback
    created.taxRatePercent = null;
    await (created as unknown as { save(): Promise<unknown> }).save();
    const revertedQuote = await service.quoteTotals(10000, 0, { requireTaxConfig: true });
    expect(revertedQuote.totalPaise).toBe(10500);
  });
});
