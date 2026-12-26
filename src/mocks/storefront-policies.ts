// LEGAL POLICY TEMPLATE — update bracketed business placeholders before production launch.
export interface StorefrontPolicy {
  title: string;
  updated: string;
  draftNotice: string;
  sections: { heading: string; text: string; highlight?: boolean }[];
}
export const storefrontPolicies: Record<"privacy" | "terms" | "refund", StorefrontPolicy> = {
  privacy: {
    title: "Privacy Policy",
    updated: "Legal Policy Draft • Prepared for India Operations (Dec 2026)",
    draftNotice:
      "Configuration required: Replace bracketed identifiers (e.g. [LEGAL_ENTITY_NAME], [REGISTERED_ADDRESS_INDIA], [GSTIN_NUMBER], [FSSAI_LICENSE_NUMBER], [SUPPORT_EMAIL], [GRIEVANCE_OFFICER_NAME]) and obtain legal review before publishing.",
    sections: [
      {
        heading: "1. Data Fiduciary & Business Details",
        text: "This ordering platform is operated by [LEGAL_ENTITY_NAME], trading as House of Munch, at [REGISTERED_ADDRESS_INDIA] (FSSAI License: [FSSAI_LICENSE_NUMBER] | GSTIN: [GSTIN_NUMBER]). This policy explains how customer personal data is handled for orders placed in India.",
      },
      {
        heading: "2. Information We Collect",
        text: "We collect your full name, email-OTP-verified email address, Indian mobile number (+91), saved delivery addresses and landmarks, order history, and essential session cookies (HttpOnly authentication session cookies) strictly to create accounts and fulfill orders.",
      },
      {
        heading: "3. How We Use Your Data",
        text: "Your information is used to verify customer accounts via single-use email OTP and authenticate email/password logins, prepare and dispatch food orders, provide order tracking updates, process verified payment/refund status updates, respond to support requests, and maintain statutory accounting and GST billing records.",
      },
      {
        heading: "4. Online Payment Processing (Razorpay)",
        text: "Online payments (UPI, cards, netbanking, wallets) are processed through Razorpay hosted checkout. House of Munch never collects or stores raw card numbers, expiry dates, CVV codes, or UPI PINs in browser storage or application servers.",
      },
      {
        heading: "5. Delivery Partner & Third-Party Sharing",
        text: "Your recipient name, delivery address, landmark, and contact phone number are shared with the assigned external delivery partner solely to complete order handoff. We do not sell customer data to marketers.",
      },
      {
        heading: "6. Data Retention, Security & Customer Rights",
        text: "Order invoices and transaction audit records are retained as required under applicable Indian tax and food-safety regulations. You may review or update profile details from My Account, or request account deletion from My Account (or by emailing [GRIEVANCE_OFFICER_NAME] at [GRIEVANCE_EMAIL] / [SUPPORT_EMAIL]) once backend account services are connected.",
      },
    ],
  },
  terms: {
    title: "Terms & Conditions",
    updated: "Legal Policy Draft • Prepared for India Operations (Dec 2026)",
    draftNotice:
      "Configuration required: Replace bracketed legal entity, tax, FSSAI, and jurisdiction placeholders before production launch.",
    sections: [
      {
        heading: "1. Business Operator & Platform Scope",
        text: "This platform enables direct food ordering from [LEGAL_ENTITY_NAME] (House of Munch), [REGISTERED_ADDRESS_INDIA], FSSAI License [FSSAI_LICENSE_NUMBER], GSTIN [GSTIN_NUMBER]. Service availability is restricted to configured kitchen delivery zones and operating hours.",
      },
      {
        heading: "2. Customer Account & OTP Verification",
        text: "Placing an order requires a registered customer account verified via time-bound email OTP authentication and secured by password login. Customers are responsible for providing accurate delivery addresses, landmarks, and reachable contact numbers.",
      },
      {
        heading: "3. INR Pricing, GST/Taxes & Prepaid Online Orders",
        text: "All menu prices are listed in Indian Rupees (₹). Applicable GST/taxes and authoritative order totals are calculated and verified on our backend server before payment capture. Only verified online payments via Razorpay are accepted; Cash on Delivery is not supported.",
      },
      {
        heading: "4. External Delivery Partner Handoff",
        text: "Orders are prepared fresh upon payment confirmation and dispatched through external delivery services. Applicable external delivery partner terms and direct handoff charges (where applicable) are shown prior to dispatch.",
      },
      {
        heading: "5. Acceptable Use & Account Suspension",
        text: "Automated scraping, payment tampering, abusive conduct, or unauthorized access attempts against ordering, kitchen, or admin systems are strictly prohibited and may result in account suspension.",
      },
      {
        heading: "6. Governing Law & Customer Support",
        text: "These terms are governed by the laws of India, with jurisdiction in [CITY_STATE], India. For order or account support, contact [SUPPORT_EMAIL] or [SUPPORT_PHONE].",
      },
    ],
  },
  refund: {
    title: "Cancellation & Refund Policy",
    updated: "Legal Policy Draft • Prepared for India Operations (Dec 2026)",
    draftNotice:
      "Configuration required: Confirm exact bank/Razorpay refund timeline SLA and grievance contact placeholders before production launch.",
    sections: [
      {
        heading: "1. Cancelling Before Kitchen Preparation Starts",
        highlight: true,
        text: "Customers may request cancellation from their Order Details page before the kitchen moves the order into Preparing status. Verified pre-preparation cancellations qualify for a 100% refund to the original payment source.",
      },
      {
        heading: "2. Orders Once Preparation Has Started",
        text: "Every House of Munch dish is freshly cooked to order. Once the kitchen accepts and marks an order as Preparing, the order cannot be cancelled or refunded unless rejected by the kitchen or affected by an unfulfilled order issue.",
      },
      {
        heading: "3. Store-Rejected or Failed Payment Transactions",
        text: "If an order is rejected by the kitchen or if a payment debit does not result in a confirmed order on our backend verification check, a full refund is initiated automatically.",
      },
      {
        heading: "4. Refund Method & Processing Timeline",
        text: "Approved refunds are credited exclusively to the original payment instrument (UPI, card, or netbanking account) via Razorpay within [REFUND_TIMELINE_BUSINESS_DAYS — typically 5–7 business days depending on your bank/UPI issuer].",
      },
      {
        heading: "5. Missing, Incorrect, or Damaged Items",
        text: "Report missing, incorrect, or quality-affected items promptly through the Contact Us page with your Order ID (e.g. #HOM-4099) or email [SUPPORT_EMAIL] / call [SUPPORT_PHONE] within [CLAIM_WINDOW_HOURS] of delivery.",
      },
    ],
  },
};
