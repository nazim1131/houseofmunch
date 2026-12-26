import { Link } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import { StorefrontHeader } from "@/components/layout/StorefrontHeader";
import { StorefrontFooter } from "@/components/layout/StorefrontFooter";
import { LegalDocumentRenderer } from "@/components/legal/LegalDocumentRenderer";
import {
  findUnresolvedPlaceholdersInSnapshot,
  LEGAL_PAGE_META,
  type PublicLegalPage,
} from "@/lib/legal-content";
import { ApiError, shouldUseBackendApi } from "@/services/api";
import { legalPagesService } from "@/services/legal-pages-service";
import { storefrontPoliciesService, type PolicyKey } from "@/services/storefront-policies-service";

const POLICY_NAV: {
  key: PolicyKey;
  label: string;
  to: "/privacy-policy" | "/terms" | "/refund-policy";
}[] = [
  { key: "privacy", label: "Privacy Policy", to: "/privacy-policy" },
  { key: "terms", label: "Terms & Conditions", to: "/terms" },
  { key: "refund", label: "Cancellation & Refund Policy", to: "/refund-policy" },
];

export function PolicyPage({ policyKey }: { policyKey: PolicyKey }) {
  const apiMode = shouldUseBackendApi();
  const slug = storefrontPoliciesService.toSlug(policyKey);
  const meta = LEGAL_PAGE_META[slug];
  const fallbackMockPolicy = storefrontPoliciesService.get(policyKey);

  const [publicDoc, setPublicDoc] = useState<PublicLegalPage | null>(null);
  const [loading, setLoading] = useState<boolean>(() => apiMode);
  const [unavailableReason, setUnavailableReason] = useState<"unpublished" | "error" | null>(null);

  const loadPolicy = useCallback(async () => {
    if (!apiMode) return;
    setLoading(true);
    setUnavailableReason(null);
    try {
      const data = await legalPagesService.getPublicPage(slug);
      const unresolved = findUnresolvedPlaceholdersInSnapshot({
        title: data.title,
        subtitle: data.subtitle,
        lastUpdatedDate: data.lastUpdatedDate,
        sections: data.sections,
      });
      if (unresolved.length > 0) {
        setPublicDoc(null);
        setUnavailableReason("unpublished");
        return;
      }
      setPublicDoc(data);
    } catch (err) {
      setPublicDoc(null);
      if (err instanceof ApiError && err.status === 404) {
        setUnavailableReason("unpublished");
      } else {
        setUnavailableReason("error");
      }
    } finally {
      setLoading(false);
    }
  }, [apiMode, slug]);

  useEffect(() => {
    void loadPolicy();
  }, [loadPolicy]);

  return (
    <div className="bg-light-surface text-light-on-surface font-body antialiased min-h-screen flex flex-col">
      <StorefrontHeader compact />
      <main
        id="main-content"
        tabIndex={-1}
        className="flex-1 max-w-4xl mx-auto w-full px-gutter-lg py-section-sm flex flex-col gap-gutter-md"
      >
        <nav aria-label="Legal policies" className="flex flex-wrap items-center gap-gutter-sm">
          {POLICY_NAV.map((item) => (
            <Link
              key={item.key}
              to={item.to}
              aria-current={item.key === policyKey ? "page" : undefined}
              className={`px-gutter-md py-1.5 rounded-full font-label text-label-sm ${
                item.key === policyKey
                  ? "bg-primary-red text-light-on-primary"
                  : "bg-light-surface-lowest border border-light-outline-variant text-light-on-surface hover:bg-light-surface-container"
              }`}
            >
              {item.label}
            </Link>
          ))}
          <Link
            to="/contact"
            className="px-gutter-md py-1.5 rounded-full bg-light-surface-lowest border border-light-outline-variant font-label text-label-sm text-light-on-surface hover:bg-light-surface-container"
          >
            Contact Support
          </Link>
        </nav>

        <article className="rounded-2xl bg-light-surface-lowest p-gutter-xl shadow-sm flex flex-col gap-gutter-lg">
          {apiMode ? (
            loading ? (
              <div role="status" className="flex flex-col gap-gutter-md py-gutter-md">
                <div className="h-4 w-40 rounded bg-light-surface-container animate-pulse" />
                <div className="h-10 w-64 rounded bg-light-surface-container animate-pulse" />
                <div className="h-24 w-full rounded bg-light-surface animate-pulse" />
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  Loading {meta.label}...
                </p>
              </div>
            ) : publicDoc ? (
              <LegalDocumentRenderer
                document={{
                  title: publicDoc.title,
                  subtitle: publicDoc.subtitle,
                  lastUpdatedDate: publicDoc.lastUpdatedDate,
                  sections: publicDoc.sections,
                }}
              />
            ) : (
              <div className="flex flex-col gap-gutter-md py-gutter-md">
                <div className="border-b border-light-outline-variant pb-gutter-md">
                  <span className="font-label text-label-sm text-light-primary">Policy Notice</span>
                  <h1 className="font-display text-display-md-mobile md:text-display-md text-light-on-surface mt-gutter-xs">
                    {meta.label}
                  </h1>
                </div>
                <div
                  role="status"
                  className="rounded-xl bg-light-surface-container p-gutter-lg text-light-on-surface-variant flex flex-col gap-gutter-sm"
                >
                  <p className="font-title text-title-md text-light-on-surface">
                    {unavailableReason === "error"
                      ? `${meta.label} is temporarily unavailable`
                      : `${meta.label} is currently being updated`}
                  </p>
                  <p className="font-body text-body-md max-w-prose">
                    {unavailableReason === "error"
                      ? "We could not load this policy right now. Please try again shortly or reach out to our support team."
                      : "This policy has not been published yet or is under review by our team. Please check back shortly or contact our support team for assistance."}
                  </p>
                  {unavailableReason === "error" ? (
                    <div>
                      <button
                        type="button"
                        onClick={() => void loadPolicy()}
                        className="px-gutter-lg py-gutter-xs rounded-full bg-primary-red text-light-on-primary font-label text-label-sm"
                      >
                        Retry
                      </button>
                    </div>
                  ) : null}
                </div>
              </div>
            )
          ) : (
            <>
              <div className="border-b border-light-outline-variant pb-gutter-md">
                <span className="font-label text-label-sm text-light-primary">
                  {fallbackMockPolicy.updated}
                </span>
                <h1 className="font-display text-display-md-mobile md:text-display-md text-light-on-surface mt-gutter-xs">
                  {fallbackMockPolicy.title}
                </h1>
              </div>

              <div
                role="note"
                className="rounded-xl bg-light-surface-container p-gutter-md font-body text-body-sm text-light-on-surface-variant"
              >
                {fallbackMockPolicy.draftNotice}
              </div>

              {fallbackMockPolicy.sections.map((section) =>
                section.highlight ? (
                  <section
                    key={section.heading}
                    className="p-gutter-lg rounded-xl bg-light-secondary-container text-light-on-secondary-container flex flex-col gap-gutter-xs"
                  >
                    <h2 className="font-headline text-headline-md">{section.heading}</h2>
                    <p className="font-body text-body-md max-w-prose">{section.text}</p>
                  </section>
                ) : (
                  <section key={section.heading} className="flex flex-col gap-gutter-xs">
                    <h2 className="font-headline text-headline-md text-light-on-surface">
                      {section.heading}
                    </h2>
                    <p className="font-body text-body-md text-light-on-surface-variant max-w-prose">
                      {section.text}
                    </p>
                  </section>
                ),
              )}
            </>
          )}

          <div className="pt-gutter-md border-t border-light-outline-variant flex flex-wrap items-center justify-between gap-gutter-sm">
            <Link
              to="/account"
              className="font-label text-label-md text-light-primary hover:underline"
            >
              Manage Account &amp; Deletion Request →
            </Link>
            <Link
              to="/menu"
              className="px-gutter-lg py-gutter-xs rounded-full bg-primary-yellow text-light-on-secondary font-label text-label-md"
            >
              Browse Menu
            </Link>
          </div>
        </article>
      </main>
      <StorefrontFooter />
    </div>
  );
}
