import { mockTaxConfig } from "@/mocks/tax";
import { apiClient, shouldUseBackendApi } from "@/services/api";

export interface TaxLine {
  id: string;
  /** Ready-to-display name, e.g. "Applicable Taxes (5%)". */
  label: string;
  /** Short name for receipts, e.g. "Taxes (5%)". */
  shortLabel: string;
  ratePercent?: number;
  amount: number;
}

/** What the backend returns for a bag: every amount is separate and already final. */
export interface PriceQuote {
  subtotal: number;
  taxLines: TaxLine[];
  taxTotal: number | null;
  total: number | null;
  taxConfigured?: boolean;
  /** True only in isolated local non-API unit tests. */
  isDemo: boolean;
}

export interface BackendServerPriceQuote {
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
  taxLines: Array<{
    id: string;
    label: string;
    shortLabel: string;
    ratePercent: number;
    amountPaise: number;
    amount: number;
  }>;
}

export type BackendQuoteEnvelope =
  | BackendServerPriceQuote
  | {
      items?: unknown[];
      quote: BackendServerPriceQuote;
      prepMinutes?: number;
    };

const round2 = (n: number) => Math.round(n * 100) / 100;
const withRate = (name: string, ratePercent: number) => `${name} (${ratePercent}%)`;

export function unwrapBackendServerQuote(payload: BackendQuoteEnvelope): BackendServerPriceQuote {
  const candidate =
    payload && typeof payload === "object" && "quote" in payload && payload.quote
      ? payload.quote
      : (payload as BackendServerPriceQuote);
  if (!candidate || typeof candidate.subtotal !== "number" || !Array.isArray(candidate.taxLines)) {
    throw new Error("Invalid server checkout quote response.");
  }
  return candidate;
}

export function mapServerPriceQuote(quote: BackendServerPriceQuote): PriceQuote {
  return {
    subtotal: quote.subtotal,
    taxLines: (quote.taxLines ?? []).map((line) => ({
      id: line.id,
      label: line.label,
      shortLabel: line.shortLabel,
      ratePercent: line.ratePercent,
      amount: line.amount,
    })),
    taxTotal: quote.taxTotal,
    total: quote.total,
    taxConfigured: quote.taxConfigured,
    isDemo: false,
  };
}

/**
 * Authoritative pricing seam. In backend API mode, all totals and taxes come
 * strictly from `/orders/quote` or `/cart`.
 */
export const pricingService = {
  async quoteFromBackend(
    items?: Array<{ productId: string; addOnIds: string[]; quantity: number }>,
  ): Promise<PriceQuote> {
    const response = await apiClient.post<BackendQuoteEnvelope>("/orders/quote", {
      ...(items && items.length > 0 ? { items } : {}),
    });
    const unwrapped = unwrapBackendServerQuote(response);
    return mapServerPriceQuote(unwrapped);
  },
  quote(subtotal: number): PriceQuote {
    if (shouldUseBackendApi()) {
      return {
        subtotal,
        taxLines: [],
        taxTotal: null,
        total: null,
        taxConfigured: false,
        isDemo: false,
      };
    }
    const taxLines = mockTaxConfig.rules.map((rule) => ({
      id: rule.id,
      label: withRate(rule.label, rule.ratePercent),
      shortLabel: withRate(rule.shortLabel, rule.ratePercent),
      amount: round2((subtotal * rule.ratePercent) / 100),
    }));
    const taxTotal = round2(taxLines.reduce((sum, line) => sum + line.amount, 0));
    return {
      subtotal,
      taxLines,
      taxTotal,
      total: round2(subtotal + taxTotal),
      taxConfigured: true,
      isDemo: mockTaxConfig.isDemo,
    };
  },
  orderTaxLabel(): string {
    if (shouldUseBackendApi()) return "Taxes";
    return mockTaxConfig.rules
      .map((rule) => withRate(rule.shortLabel, rule.ratePercent))
      .join(" + ");
  },
};
