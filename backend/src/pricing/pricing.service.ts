import { Injectable, Optional, ServiceUnavailableException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { InjectModel } from "@nestjs/mongoose";
import { Model } from "mongoose";
import {
  StoreSettings,
  type StoreSettingsDocument,
} from "../settings/schemas/store-settings.schema";

export interface EffectiveTaxConfiguration {
  configured: boolean;
  source: "DATABASE" | "ENVIRONMENT" | "UNCONFIGURED";
  taxRatePercent: number | null;
  taxRateBps: number | null;
  taxLabel: string;
  taxShortLabel: string;
}

export interface TaxLineQuote {
  id: string;
  label: string;
  shortLabel: string;
  ratePercent: number;
  amountPaise: number;
  amount: number;
}

export interface ServerPriceQuote {
  currency: "INR";
  taxConfigured: boolean;
  itemsSubtotalPaise: number;
  addOnsSubtotalPaise: number;
  subtotalPaise: number;
  deliveryFeePaise: number;
  taxTotalPaise: number | null;
  totalPaise: number | null;
  itemsSubtotal: number;
  addOnsSubtotal: number;
  subtotal: number;
  deliveryFee: number;
  taxTotal: number | null;
  total: number | null;
  taxLines: TaxLineQuote[];
}

export function rupeesToPaise(amount: number): number {
  if (!Number.isFinite(amount)) {
    throw new Error("Invalid monetary amount.");
  }
  return Math.round(amount * 100);
}

export function paiseToRupees(paise: number): number {
  return Math.round(paise) / 100;
}

@Injectable()
export class PricingService {
  constructor(
    private readonly configService: ConfigService,
    @Optional()
    @InjectModel(StoreSettings.name)
    private readonly settingsModel: Model<StoreSettingsDocument> | null = null,
  ) {}

  async getTaxConfiguration(): Promise<EffectiveTaxConfiguration> {
    const doc = this.settingsModel
      ? await this.settingsModel.findOne({ key: "default" }).exec()
      : null;

    const envBps = this.configService.get<number | null>("pricing.taxRateBps") ?? null;
    const envPercent = this.configService.get<number | null>("pricing.taxRatePercent") ?? null;
    const envTaxLabel = this.configService.get<string>("pricing.taxLabel") ?? "Applicable Taxes";
    const envTaxShortLabel = this.configService.get<string>("pricing.taxShortLabel") ?? "Taxes";

    const taxLabel = doc?.taxLabel?.trim() || envTaxLabel;
    const taxShortLabel = doc?.taxShortLabel?.trim() || envTaxShortLabel;

    if (
      doc &&
      doc.taxRatePercent !== null &&
      doc.taxRatePercent !== undefined &&
      Number.isFinite(Number(doc.taxRatePercent))
    ) {
      const ratePercent = Number(doc.taxRatePercent);
      return {
        configured: true,
        source: "DATABASE",
        taxRatePercent: ratePercent,
        taxRateBps: Math.round(ratePercent * 100),
        taxLabel,
        taxShortLabel,
      };
    }

    if (envBps !== null && envPercent !== null) {
      return {
        configured: true,
        source: "ENVIRONMENT",
        taxRatePercent: envPercent,
        taxRateBps: envBps,
        taxLabel,
        taxShortLabel,
      };
    }

    return {
      configured: false,
      source: "UNCONFIGURED",
      taxRatePercent: null,
      taxRateBps: null,
      taxLabel,
      taxShortLabel,
    };
  }

  async quoteTotals(
    itemsSubtotalPaise: number,
    addOnsSubtotalPaise: number,
    options: { requireTaxConfig?: boolean } = {},
  ): Promise<ServerPriceQuote> {
    const subtotalPaise =
      Math.max(0, Math.round(itemsSubtotalPaise)) + Math.max(0, Math.round(addOnsSubtotalPaise));
    // House of Munch dispatches via external delivery partners settled directly at handoff.
    const deliveryFeePaise = 0;
    const taxConfig = await this.getTaxConfiguration();

    if (
      !taxConfig.configured ||
      taxConfig.taxRateBps === null ||
      taxConfig.taxRatePercent === null
    ) {
      if (options.requireTaxConfig) {
        throw new ServiceUnavailableException(
          "Checkout is temporarily unavailable because mandatory tax configuration (TAX_RATE_PERCENT or Store Settings tax rate) is missing.",
        );
      }
      return {
        currency: "INR",
        taxConfigured: false,
        itemsSubtotalPaise: Math.max(0, Math.round(itemsSubtotalPaise)),
        addOnsSubtotalPaise: Math.max(0, Math.round(addOnsSubtotalPaise)),
        subtotalPaise,
        deliveryFeePaise,
        taxTotalPaise: null,
        totalPaise: null,
        itemsSubtotal: paiseToRupees(itemsSubtotalPaise),
        addOnsSubtotal: paiseToRupees(addOnsSubtotalPaise),
        subtotal: paiseToRupees(subtotalPaise),
        deliveryFee: 0,
        taxTotal: null,
        total: null,
        taxLines: [],
      };
    }

    const taxTotalPaise = Math.round((subtotalPaise * taxConfig.taxRateBps) / 10_000);
    const totalPaise = subtotalPaise + deliveryFeePaise + taxTotalPaise;
    const rateStr = `${taxConfig.taxRatePercent}%`;

    const taxLines: TaxLineQuote[] = [
      {
        id: "configured-tax",
        label: `${taxConfig.taxLabel} (${rateStr})`,
        shortLabel: `${taxConfig.taxShortLabel} (${rateStr})`,
        ratePercent: taxConfig.taxRatePercent,
        amountPaise: taxTotalPaise,
        amount: paiseToRupees(taxTotalPaise),
      },
    ];

    return {
      currency: "INR",
      taxConfigured: true,
      itemsSubtotalPaise: Math.max(0, Math.round(itemsSubtotalPaise)),
      addOnsSubtotalPaise: Math.max(0, Math.round(addOnsSubtotalPaise)),
      subtotalPaise,
      deliveryFeePaise,
      taxTotalPaise,
      totalPaise,
      itemsSubtotal: paiseToRupees(itemsSubtotalPaise),
      addOnsSubtotal: paiseToRupees(addOnsSubtotalPaise),
      subtotal: paiseToRupees(subtotalPaise),
      deliveryFee: 0,
      taxTotal: paiseToRupees(taxTotalPaise),
      total: paiseToRupees(totalPaise),
      taxLines,
    };
  }
}
