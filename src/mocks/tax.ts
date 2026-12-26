/**
 * DEMO TAX DATA — not a real tax rule.
 *
 * Tax rates and tax calculation belong to the NestJS backend. This file only
 * stands in for the tax breakdown the API will return with a checkout quote, so
 * the demo can show realistic numbers. Change the values here to try other
 * breakdowns; nothing else in the app knows a tax rate.
 */
export interface MockTaxRule {
  id: string;
  /** Name shown to the customer at checkout. */
  label: string;
  /** Name shown on order summaries and receipts. */
  shortLabel: string;
  ratePercent: number;
}

export const mockTaxConfig: { isDemo: true; rules: MockTaxRule[] } = {
  isDemo: true,
  rules: [{ id: "demo-tax", label: "Applicable Taxes", shortLabel: "Taxes", ratePercent: 8 }],
};
