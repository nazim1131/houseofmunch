import type { Model } from "mongoose";
import type {
  LegalAuditLogDocument,
  LegalPageDocument,
  LegalPageSlug,
  LegalPageSnapshot,
} from "./schemas/legal-page.schema";
import { sanitizeLegalSnapshot } from "./utils/legal-sanitizer";

export interface LegalPageSeedSpec {
  slug: LegalPageSlug;
  draft: LegalPageSnapshot;
}

/**
 * Initial legal content migrated verbatim from the legacy hardcoded storefront policies.
 * All records start as DRAFT (`published: null`) because they contain unresolved business
 * configuration placeholders that must be reviewed and filled by an Admin before publishing.
 */
export const INITIAL_LEGAL_PAGE_SEEDS: readonly LegalPageSeedSpec[] = [
  {
    slug: "privacy-policy",
    draft: {
      title: "Privacy Policy",
      subtitle: "",
      lastUpdatedDate: "2026-12-01",
      sections: [
        {
          id: "privacy-sec-1",
          heading: "1. Data Fiduciary & Business Details",
          order: 0,
          paragraphs: [
            {
              id: "privacy-sec-1-p-1",
              html: "<p>This ordering platform is operated by [LEGAL_ENTITY_NAME], trading as House of Munch, at [REGISTERED_ADDRESS_INDIA] (FSSAI License: [FSSAI_LICENSE_NUMBER] | GSTIN: [GSTIN_NUMBER]). This policy explains how customer personal data is handled for orders placed in India.</p>",
            },
          ],
          lists: [],
          links: [],
          subsections: [],
        },
        {
          id: "privacy-sec-2",
          heading: "2. Information We Collect",
          order: 1,
          paragraphs: [
            {
              id: "privacy-sec-2-p-1",
              html: "<p>We collect your full name, email-OTP-verified email address, Indian mobile number (+91), saved delivery addresses and landmarks, order history, and essential session cookies (HttpOnly authentication session cookies) strictly to create accounts and fulfill orders.</p>",
            },
          ],
          lists: [],
          links: [],
          subsections: [],
        },
        {
          id: "privacy-sec-3",
          heading: "3. How We Use Your Data",
          order: 2,
          paragraphs: [
            {
              id: "privacy-sec-3-p-1",
              html: "<p>Your information is used to verify customer accounts via single-use email OTP and authenticate email/password logins, prepare and dispatch food orders, provide order tracking updates, process verified payment/refund status updates, respond to support requests, and maintain statutory accounting and GST billing records.</p>",
            },
          ],
          lists: [],
          links: [],
          subsections: [],
        },
        {
          id: "privacy-sec-4",
          heading: "4. Online Payment Processing (Razorpay)",
          order: 3,
          paragraphs: [
            {
              id: "privacy-sec-4-p-1",
              html: "<p>Online payments (UPI, cards, netbanking, wallets) are processed through Razorpay hosted checkout. House of Munch never collects or stores raw card numbers, expiry dates, CVV codes, or UPI PINs in browser storage or application servers.</p>",
            },
          ],
          lists: [],
          links: [],
          subsections: [],
        },
        {
          id: "privacy-sec-5",
          heading: "5. Delivery Partner & Third-Party Sharing",
          order: 4,
          paragraphs: [
            {
              id: "privacy-sec-5-p-1",
              html: "<p>Your recipient name, delivery address, landmark, and contact phone number are shared with the assigned external delivery partner solely to complete order handoff. We do not sell customer data to marketers.</p>",
            },
          ],
          lists: [],
          links: [],
          subsections: [],
        },
        {
          id: "privacy-sec-6",
          heading: "6. Data Retention, Security & Customer Rights",
          order: 5,
          paragraphs: [
            {
              id: "privacy-sec-6-p-1",
              html: "<p>Order invoices and transaction audit records are retained as required under applicable Indian tax and food-safety regulations. You may review or update profile details from My Account, or request account deletion from My Account (or by emailing [GRIEVANCE_OFFICER_NAME] at [GRIEVANCE_EMAIL] / [SUPPORT_EMAIL]) once backend account services are connected.</p>",
            },
          ],
          lists: [],
          links: [],
          subsections: [],
        },
      ],
    },
  },
  {
    slug: "terms",
    draft: {
      title: "Terms & Conditions",
      subtitle: "",
      lastUpdatedDate: "2026-12-01",
      sections: [
        {
          id: "terms-sec-1",
          heading: "1. Business Operator & Platform Scope",
          order: 0,
          paragraphs: [
            {
              id: "terms-sec-1-p-1",
              html: "<p>This platform enables direct food ordering from [LEGAL_ENTITY_NAME] (House of Munch), [REGISTERED_ADDRESS_INDIA], FSSAI License [FSSAI_LICENSE_NUMBER], GSTIN [GSTIN_NUMBER]. Service availability is restricted to configured kitchen delivery zones and operating hours.</p>",
            },
          ],
          lists: [],
          links: [],
          subsections: [],
        },
        {
          id: "terms-sec-2",
          heading: "2. Customer Account & OTP Verification",
          order: 1,
          paragraphs: [
            {
              id: "terms-sec-2-p-1",
              html: "<p>Placing an order requires a registered customer account verified via time-bound email OTP authentication and secured by password login. Customers are responsible for providing accurate delivery addresses, landmarks, and reachable contact numbers.</p>",
            },
          ],
          lists: [],
          links: [],
          subsections: [],
        },
        {
          id: "terms-sec-3",
          heading: "3. INR Pricing, GST/Taxes & Prepaid Online Orders",
          order: 2,
          paragraphs: [
            {
              id: "terms-sec-3-p-1",
              html: "<p>All menu prices are listed in Indian Rupees (₹). Applicable GST/taxes and authoritative order totals are calculated and verified on our backend server before payment capture. Only verified online payments via Razorpay are accepted; Cash on Delivery is not supported.</p>",
            },
          ],
          lists: [],
          links: [],
          subsections: [],
        },
        {
          id: "terms-sec-4",
          heading: "4. External Delivery Partner Handoff",
          order: 3,
          paragraphs: [
            {
              id: "terms-sec-4-p-1",
              html: "<p>Orders are prepared fresh upon payment confirmation and dispatched through external delivery services. Applicable external delivery partner terms and direct handoff charges (where applicable) are shown prior to dispatch.</p>",
            },
          ],
          lists: [],
          links: [],
          subsections: [],
        },
        {
          id: "terms-sec-5",
          heading: "5. Acceptable Use & Account Suspension",
          order: 4,
          paragraphs: [
            {
              id: "terms-sec-5-p-1",
              html: "<p>Automated scraping, payment tampering, abusive conduct, or unauthorized access attempts against ordering, kitchen, or admin systems are strictly prohibited and may result in account suspension.</p>",
            },
          ],
          lists: [],
          links: [],
          subsections: [],
        },
        {
          id: "terms-sec-6",
          heading: "6. Governing Law & Customer Support",
          order: 5,
          paragraphs: [
            {
              id: "terms-sec-6-p-1",
              html: "<p>These terms are governed by the laws of India, with jurisdiction in [CITY_STATE], India. For order or account support, contact [SUPPORT_EMAIL] or [SUPPORT_PHONE].</p>",
            },
          ],
          lists: [],
          links: [],
          subsections: [],
        },
      ],
    },
  },
  {
    slug: "refund-policy",
    draft: {
      title: "Cancellation & Refund Policy",
      subtitle: "",
      lastUpdatedDate: "2026-12-01",
      sections: [
        {
          id: "refund-sec-1",
          heading: "1. Cancelling Before Kitchen Preparation Starts",
          order: 0,
          highlight: true,
          paragraphs: [
            {
              id: "refund-sec-1-p-1",
              html: "<p>Customers may request cancellation from their Order Details page before the kitchen moves the order into Preparing status. Verified pre-preparation cancellations qualify for a 100% refund to the original payment source.</p>",
            },
          ],
          lists: [],
          links: [],
          subsections: [],
        },
        {
          id: "refund-sec-2",
          heading: "2. Orders Once Preparation Has Started",
          order: 1,
          paragraphs: [
            {
              id: "refund-sec-2-p-1",
              html: "<p>Every House of Munch dish is freshly cooked to order. Once the kitchen accepts and marks an order as Preparing, the order cannot be cancelled or refunded unless rejected by the kitchen or affected by an unfulfilled order issue.</p>",
            },
          ],
          lists: [],
          links: [],
          subsections: [],
        },
        {
          id: "refund-sec-3",
          heading: "3. Store-Rejected or Failed Payment Transactions",
          order: 2,
          paragraphs: [
            {
              id: "refund-sec-3-p-1",
              html: "<p>If an order is rejected by the kitchen or if a payment debit does not result in a confirmed order on our backend verification check, a full refund is initiated automatically.</p>",
            },
          ],
          lists: [],
          links: [],
          subsections: [],
        },
        {
          id: "refund-sec-4",
          heading: "4. Refund Method & Processing Timeline",
          order: 3,
          paragraphs: [
            {
              id: "refund-sec-4-p-1",
              html: "<p>Approved refunds are credited exclusively to the original payment instrument (UPI, card, or netbanking account) via Razorpay within [REFUND_TIMELINE_BUSINESS_DAYS — typically 5–7 business days depending on your bank/UPI issuer].</p>",
            },
          ],
          lists: [],
          links: [],
          subsections: [],
        },
        {
          id: "refund-sec-5",
          heading: "5. Missing, Incorrect, or Damaged Items",
          order: 4,
          paragraphs: [
            {
              id: "refund-sec-5-p-1",
              html: "<p>Report missing, incorrect, or quality-affected items promptly through the Contact Us page with your Order ID (e.g. #HOM-4099) or email [SUPPORT_EMAIL] / call [SUPPORT_PHONE] within [CLAIM_WINDOW_HOURS] of delivery.</p>",
            },
          ],
          lists: [],
          links: [],
          subsections: [],
        },
      ],
    },
  },
];

export interface MigrateLegalPagesResult {
  insertedSlugs: LegalPageSlug[];
  skippedSlugs: LegalPageSlug[];
}

/**
 * Idempotent migration of the three initial legal policies.
 * Inserts missing legal page documents as DRAFT (`published: null`) and never overwrites
 * existing documents or Admin edits.
 */
export async function migrateLegalPagesData(models: {
  legalPageModel: Model<LegalPageDocument>;
  auditLogModel?: Model<LegalAuditLogDocument> | null;
}): Promise<MigrateLegalPagesResult> {
  const { legalPageModel, auditLogModel } = models;
  const insertedSlugs: LegalPageSlug[] = [];
  const skippedSlugs: LegalPageSlug[] = [];

  for (const seed of INITIAL_LEGAL_PAGE_SEEDS) {
    const existing = await legalPageModel.findOne({ slug: seed.slug }).exec();
    if (existing) {
      skippedSlugs.push(seed.slug);
      continue;
    }

    try {
      const sanitizedDraft = sanitizeLegalSnapshot(structuredClone(seed.draft));
      await legalPageModel.create({
        slug: seed.slug,
        status: "DRAFT",
        draft: sanitizedDraft,
        published: null,
        adminEdited: false,
        publishedAt: null,
      });
      insertedSlugs.push(seed.slug);

      if (auditLogModel) {
        await auditLogModel.create({
          action: "MIGRATE",
          slug: seed.slug,
          actorId: "system-migration",
          actorName: "System Migration",
          actorRole: "SYSTEM",
          summary: `Migrated initial ${sanitizedDraft.title} (${sanitizedDraft.sections.length} sections) as DRAFT.`,
          details: { sectionCount: sanitizedDraft.sections.length },
        });
      }
    } catch (error: unknown) {
      const code =
        typeof error === "object" && error !== null && "code" in error
          ? (error as { code?: number }).code
          : undefined;
      if (code === 11000) {
        skippedSlugs.push(seed.slug);
        continue;
      }
      throw error;
    }
  }

  return { insertedSlugs, skippedSlugs };
}
