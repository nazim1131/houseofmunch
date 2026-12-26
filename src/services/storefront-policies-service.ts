import { storefrontPolicies } from "@/mocks/storefront-policies";
import type { LegalPageSlug } from "@/lib/legal-content";

export type PolicyKey = keyof typeof storefrontPolicies;

export const POLICY_KEY_TO_SLUG: Record<PolicyKey, LegalPageSlug> = {
  privacy: "privacy-policy",
  terms: "terms",
  refund: "refund-policy",
};

export const storefrontPoliciesService = {
  get: (key: PolicyKey) => storefrontPolicies[key],
  toSlug: (key: PolicyKey): LegalPageSlug => POLICY_KEY_TO_SLUG[key],
};
