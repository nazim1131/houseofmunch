import { BadRequestException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { InMemoryModel } from "../../test/helpers/in-memory-auth-models";
import { Role } from "../common/enums/role.enum";
import { PricingService } from "../pricing/pricing.service";
import { SettingsService } from "./settings.service";

describe("SettingsService", () => {
  let settingsModel: InMemoryModel;
  let pricingService: PricingService;
  let service: SettingsService;

  const adminActor = {
    id: "admin-1",
    name: "Owner",
    role: Role.ADMIN,
    permissions: [],
    sessionId: "sess-1",
  };

  function setup(env: Record<string, unknown>) {
    settingsModel = new InMemoryModel(["key"]);
    const configService = {
      get: (key: string) => env[key],
    } as unknown as ConfigService;
    pricingService = new PricingService(configService, settingsModel as never);
    service = new SettingsService(settingsModel as never, pricingService);
  }

  beforeEach(() => {
    setup({
      "pricing.taxRateBps": null,
      "pricing.taxRatePercent": null,
      "pricing.taxLabel": "Applicable Taxes",
      "pricing.taxShortLabel": "Taxes",
    });
  });

  it("reports missing configuration explicitly without inventing business hours or address", async () => {
    const view = await service.getAdminSettings();
    expect(view.storeOpen).toBe(true);
    expect(view.manualStoreOpen).toBe(true);
    expect(view.taxConfigured).toBe(false);
    expect(view.taxRatePercent).toBeNull();
    expect(view.supportPhone).toBe("");
    expect(view.supportEmail).toBe("");
    expect(view.openingTime).toBe("");
    expect(view.closingTime).toBe("");
    expect(view.kitchenAddress).toBe("");
    expect(view.deliveryMode).toBe("EXTERNAL_PARTNER");
    expect(view.configurationGaps.length).toBeGreaterThanOrEqual(5);

    const pub = await service.getPublicStatus();
    expect(pub).toEqual({
      storeOpen: true,
      manualStoreOpen: true,
      withinScheduledHours: null,
      timezone: "Asia/Kolkata",
      businessName: "House Of Munch",
      openingTime: "",
      closingTime: "",
      supportPhone: "",
      supportEmail: "",
      addressLine1: "",
      addressLine2: "",
      city: "",
      state: "",
      pinCode: "",
      country: "India",
      kitchenAddress: "",
      deliveryMode: "EXTERNAL_PARTNER",
      taxConfigured: false,
    });
  });

  it("validates kitchen address & timings, unifies tax updates, and computes Asia/Kolkata open status", async () => {
    await expect(service.updateAdminSettings({ supportPhone: "123" }, adminActor)).rejects.toThrow(
      BadRequestException,
    );

    await expect(
      service.updateAdminSettings({ openingTime: "11:00 AM", closingTime: "11:00 AM" }, adminActor),
    ).rejects.toThrow(BadRequestException);

    await expect(
      service.updateAdminSettings(
        { openingTime: "invalid-time", closingTime: "11:30 PM" },
        adminActor,
      ),
    ).rejects.toThrow(BadRequestException);

    await expect(
      service.updateAdminSettings({ addressLine1: "Shop 4", city: "Noida" }, adminActor),
    ).rejects.toThrow(BadRequestException);

    const updated = await service.updateAdminSettings(
      {
        storeOpen: true,
        businessName: "House Of Munch Kitchen",
        supportPhone: "+91 98111 22233",
        supportEmail: "Support@HouseOfMunch.in",
        addressLine1: "Shop 4, Main Market",
        addressLine2: "Near Metro Gate 2",
        city: "Noida",
        state: "Uttar Pradesh",
        pinCode: "201301",
        country: "India",
        openingTime: "10:30 AM",
        closingTime: "11:45 PM",
        maxPrepExtensionMinutes: 8,
        taxRatePercent: 5,
        taxLabel: "GST",
        taxShortLabel: "GST",
        deliveryNotes: "Hand off at counter 2.",
      },
      adminActor,
    );

    expect(updated.supportEmail).toBe("support@houseofmunch.in");
    expect(updated.kitchenAddress).toBe(
      "Shop 4, Main Market, Near Metro Gate 2, Noida, Uttar Pradesh, 201301, India",
    );
    expect(updated.taxConfigured).toBe(true);
    expect(updated.taxRatePercent).toBe(5);
    expect(updated.configurationGaps).toEqual([]);
    expect(updated.updatedBy).toBe("admin-1");

    // 10:29 AM IST == 04:59 UTC -> closed before opening
    const beforeOpen = await service.getPublicStatus(new Date("2026-12-16T04:59:00Z"));
    expect(beforeOpen.withinScheduledHours).toBe(false);
    expect(beforeOpen.storeOpen).toBe(false);

    // 12:00 PM IST == 06:30 UTC -> open within schedule
    const midDay = await service.getPublicStatus(new Date("2026-12-16T06:30:00Z"));
    expect(midDay.withinScheduledHours).toBe(true);
    expect(midDay.storeOpen).toBe(true);
    expect(midDay.supportPhone).toBe("+91 98111 22233");
    expect(midDay.supportEmail).toBe("support@houseofmunch.in");
    expect(midDay.kitchenAddress).toBe(
      "Shop 4, Main Market, Near Metro Gate 2, Noida, Uttar Pradesh, 201301, India",
    );

    // Manual storeOpen: false closes kitchen even during scheduled open hours
    await service.updateAdminSettings({ storeOpen: false }, adminActor);
    const closedManually = await service.getPublicStatus(new Date("2026-12-16T06:30:00Z"));
    expect(closedManually.manualStoreOpen).toBe(false);
    expect(closedManually.storeOpen).toBe(false);

    const quote = await pricingService.quoteTotals(20000, 0, { requireTaxConfig: true });
    expect(quote.taxTotalPaise).toBe(1000);
    expect(quote.totalPaise).toBe(21000);
    expect(quote.taxLines[0]?.label).toBe("GST (5%)");
  });
});
