export type LegalPageSlug = "privacy-policy" | "terms" | "refund-policy";
export type LegalPageStatus = "DRAFT" | "PUBLISHED";

export interface LegalParagraphBlock {
  id: string;
  html: string;
}

export interface LegalListBlock {
  id: string;
  ordered: boolean;
  title?: string;
  items: string[];
}

export interface LegalLinkItem {
  id: string;
  label: string;
  url: string;
}

export interface LegalSubsection {
  id: string;
  heading: string;
  order: number;
  paragraphs: LegalParagraphBlock[];
  lists: LegalListBlock[];
  links: LegalLinkItem[];
}

export interface LegalSection {
  id: string;
  heading: string;
  order: number;
  highlight?: boolean;
  paragraphs: LegalParagraphBlock[];
  lists: LegalListBlock[];
  links: LegalLinkItem[];
  subsections: LegalSubsection[];
}

export interface LegalPageSnapshot {
  title: string;
  subtitle: string;
  lastUpdatedDate: string;
  sections: LegalSection[];
}

export interface LegalBusinessDetails {
  legalEntityName: string;
  registeredAddress: string;
  fssaiLicenseNumber: string;
  gstinNumber: string;
  grievanceOfficerName: string;
  grievanceEmail: string;
  supportEmail: string;
  supportPhone: string;
  cityState: string;
  refundTimelineBusinessDays: string;
  claimWindowHours: string;
  updatedBy?: string;
  updatedByName?: string;
  updatedAt?: string;
}

export interface StoreSettingsContactSuggestion {
  businessName: string;
  supportEmail: string;
  supportPhone: string;
  kitchenAddress: string;
  cityState: string;
}

export interface UnresolvedPlaceholderRef {
  key: string;
  token: string;
  location: string;
  label: string;
}

export type LegalAuditAction =
  "MIGRATE" | "DRAFT_SAVE" | "SECTION_DELETE" | "PUBLISH" | "UNPUBLISH" | "BUSINESS_DETAILS_UPDATE";

export interface LegalAuditLogEntry {
  id: string;
  action: LegalAuditAction;
  slug?: string;
  actorId: string;
  actorName: string;
  actorRole: string;
  summary: string;
  details?: Record<string, unknown>;
  createdAt: string;
}

export interface AdminLegalPageSummary {
  slug: LegalPageSlug;
  title: string;
  subtitle: string;
  lastUpdatedDate: string;
  status: LegalPageStatus;
  hasPublishedVersion: boolean;
  hasUnpublishedChanges: boolean;
  sectionCount: number;
  unresolvedPlaceholders: UnresolvedPlaceholderRef[];
  updatedBy?: string;
  updatedByName?: string;
  updatedAt?: string;
  publishedBy?: string;
  publishedByName?: string;
  publishedAt?: string | null;
}

export interface AdminLegalPagesOverview {
  pages: AdminLegalPageSummary[];
  businessDetails: LegalBusinessDetails;
  storeSettingsSuggestion: StoreSettingsContactSuggestion | null;
  recentAuditLogs: LegalAuditLogEntry[];
}

export interface AdminLegalPageDetail extends AdminLegalPageSummary {
  draft: LegalPageSnapshot;
  published: LegalPageSnapshot | null;
  businessDetails: LegalBusinessDetails;
  storeSettingsSuggestion: StoreSettingsContactSuggestion | null;
  auditLogs: LegalAuditLogEntry[];
}

export interface PublicLegalPage {
  slug: LegalPageSlug;
  title: string;
  subtitle: string;
  lastUpdatedDate: string;
  sections: LegalSection[];
  publishedAt: string | null;
}

export interface LegalPlaceholderDefinition {
  key: string;
  field: keyof Pick<
    LegalBusinessDetails,
    | "legalEntityName"
    | "registeredAddress"
    | "fssaiLicenseNumber"
    | "gstinNumber"
    | "grievanceOfficerName"
    | "grievanceEmail"
    | "supportEmail"
    | "supportPhone"
    | "cityState"
    | "refundTimelineBusinessDays"
    | "claimWindowHours"
  >;
  label: string;
  required: boolean;
  example: string;
}

export const LEGAL_PLACEHOLDER_DEFINITIONS: readonly LegalPlaceholderDefinition[] = [
  {
    key: "LEGAL_ENTITY_NAME",
    field: "legalEntityName",
    label: "Legal Entity Name",
    required: true,
    example: "Registered company / sole proprietorship name",
  },
  {
    key: "REGISTERED_ADDRESS_INDIA",
    field: "registeredAddress",
    label: "Registered Address (India)",
    required: true,
    example: "Full registered business address in India",
  },
  {
    key: "FSSAI_LICENSE_NUMBER",
    field: "fssaiLicenseNumber",
    label: "FSSAI License Number",
    required: true,
    example: "14-digit FSSAI license number",
  },
  {
    key: "GSTIN_NUMBER",
    field: "gstinNumber",
    label: "GSTIN Number",
    required: true,
    example: "15-character GST identification number",
  },
  {
    key: "GRIEVANCE_OFFICER_NAME",
    field: "grievanceOfficerName",
    label: "Grievance Officer Name",
    required: true,
    example: "Full name of designated grievance officer",
  },
  {
    key: "GRIEVANCE_EMAIL",
    field: "grievanceEmail",
    label: "Grievance Email",
    required: true,
    example: "grievance@your-domain.in",
  },
  {
    key: "SUPPORT_EMAIL",
    field: "supportEmail",
    label: "Support Email",
    required: true,
    example: "support@your-domain.in",
  },
  {
    key: "SUPPORT_PHONE",
    field: "supportPhone",
    label: "Support Phone",
    required: true,
    example: "+91 ...",
  },
  {
    key: "CITY_STATE",
    field: "cityState",
    label: "Governing Jurisdiction (City & State)",
    required: true,
    example: "City, State",
  },
  {
    key: "REFUND_TIMELINE_BUSINESS_DAYS",
    field: "refundTimelineBusinessDays",
    label: "Refund Processing Timeline",
    required: false,
    example: "e.g. 5–7 business days",
  },
  {
    key: "CLAIM_WINDOW_HOURS",
    field: "claimWindowHours",
    label: "Order Issue Claim Window",
    required: false,
    example: "e.g. 24 hours",
  },
];

export const LEGAL_PAGE_META: Record<
  LegalPageSlug,
  {
    label: string;
    publicPath: "/privacy-policy" | "/terms" | "/refund-policy";
    description: string;
  }
> = {
  "privacy-policy": {
    label: "Privacy Policy",
    publicPath: "/privacy-policy",
    description:
      "Data fiduciary details, collection, Razorpay payments, retention, and customer rights.",
  },
  terms: {
    label: "Terms & Conditions",
    publicPath: "/terms",
    description:
      "Platform scope, OTP accounts, INR pricing & GST, external delivery, and governing law.",
  },
  "refund-policy": {
    label: "Cancellation & Refund Policy",
    publicPath: "/refund-policy",
    description:
      "Pre-preparation cancellations, Razorpay refund timelines, and order issue claims.",
  },
};

const PLACEHOLDER_FIELD_BY_KEY = new Map(
  LEGAL_PLACEHOLDER_DEFINITIONS.map((def) => [def.key, def.field]),
);

const DANGEROUS_BLOCK_TAGS = [
  "script",
  "style",
  "iframe",
  "object",
  "embed",
  "svg",
  "math",
  "noscript",
  "template",
  "textarea",
  "title",
  "xmp",
];

const ALLOWED_TAGS = new Set([
  "p",
  "br",
  "strong",
  "b",
  "em",
  "i",
  "u",
  "h3",
  "h4",
  "ul",
  "ol",
  "li",
  "a",
]);

const TAG_ALIASES: Record<string, string> = {
  b: "strong",
  i: "em",
  h1: "h3",
  h2: "h3",
  h5: "h4",
  h6: "h4",
};

export function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&#(\d+);?/g, (_match, dec: string) => {
      const code = Number.parseInt(dec, 10);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff
        ? String.fromCodePoint(code)
        : "";
    })
    .replace(/&#x([0-9a-f]+);?/gi, (_match, hex: string) => {
      const code = Number.parseInt(hex, 16);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff
        ? String.fromCodePoint(code)
        : "";
    })
    .replace(/&colon;/gi, ":")
    .replace(/&tab;/gi, "\t")
    .replace(/&newline;/gi, "\n")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'");
}

export function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function escapeHtmlAttribute(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

export function isSafeLegalUrl(rawUrl: string): boolean {
  if (typeof rawUrl !== "string") return false;
  const decoded = decodeHtmlEntities(rawUrl)
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0020\u007f]+/g, "")
    .trim();
  if (!decoded) return false;
  if (decoded.startsWith("//")) return false;
  if (decoded.startsWith("/")) {
    return !decoded.startsWith("/\\");
  }
  const lower = decoded.toLowerCase();
  if (lower.startsWith("https://") || lower.startsWith("http://")) {
    try {
      const parsed = new URL(decoded);
      return parsed.protocol === "https:" || parsed.protocol === "http:";
    } catch {
      return false;
    }
  }
  if (lower.startsWith("mailto:")) {
    const addr = decoded.slice(7).trim();
    return /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(addr);
  }
  if (lower.startsWith("tel:")) {
    const phone = decoded.slice(4).trim();
    return /^[+\d][\d\s()-]{4,24}$/.test(phone);
  }
  return false;
}

function extractHrefAttribute(rawAttrs: string): string | null {
  const match = /\bhref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/i.exec(rawAttrs);
  if (!match) return null;
  const candidate = (match[1] ?? match[2] ?? match[3] ?? "").trim();
  const decoded = decodeHtmlEntities(candidate)
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u001f\u007f]+/g, "")
    .trim();
  return isSafeLegalUrl(decoded) ? decoded : null;
}

export function stripHtmlTags(raw: string): string {
  if (typeof raw !== "string") return "";
  let cleaned = raw.replace(/<!--[\s\S]*?-->/g, "");
  for (const tag of DANGEROUS_BLOCK_TAGS) {
    cleaned = cleaned.replace(new RegExp(`<${tag}\\b[^>]*>[\\s\\S]*?<\\/${tag}\\s*>`, "gi"), "");
    cleaned = cleaned.replace(new RegExp(`<${tag}\\b[^>]*\\/?>`, "gi"), "");
  }
  return (
    decodeHtmlEntities(cleaned.replace(/<[^>]*>/g, ""))
      // eslint-disable-next-line no-control-regex
      .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "")
      .trim()
  );
}

export function sanitizeLegalHtml(raw: string): string {
  if (typeof raw !== "string") return "";
  let input = raw
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "")
    .replace(/<!--[\s\S]*?-->/g, "");

  for (const tag of DANGEROUS_BLOCK_TAGS) {
    input = input.replace(new RegExp(`<${tag}\\b[^>]*>[\\s\\S]*?<\\/${tag}\\s*>`, "gi"), "");
    input = input.replace(new RegExp(`<${tag}\\b[^>]*>`, "gi"), "");
    input = input.replace(new RegExp(`<\\/${tag}\\s*>`, "gi"), "");
  }

  let output = "";
  let i = 0;
  let openUnsafeAnchorDepth = 0;

  while (i < input.length) {
    const lt = input.indexOf("<", i);
    if (lt === -1) {
      output += input.slice(i);
      break;
    }
    if (lt > i) {
      output += input.slice(i, lt);
    }
    const gt = input.indexOf(">", lt + 1);
    if (gt === -1) {
      output += "&lt;";
      i = lt + 1;
      continue;
    }
    const rawTag = input.slice(lt + 1, gt).trim();
    i = gt + 1;
    if (!rawTag) continue;

    const isClosing = rawTag.startsWith("/");
    const tagBody = isClosing ? rawTag.slice(1).trim() : rawTag.replace(/\/\s*$/, "").trim();
    const spaceIdx = tagBody.search(/\s/);
    const rawName = (spaceIdx === -1 ? tagBody : tagBody.slice(0, spaceIdx)).toLowerCase();
    const rawAttrs = spaceIdx === -1 ? "" : tagBody.slice(spaceIdx + 1);

    if (!/^[a-z][a-z0-9]*$/.test(rawName)) continue;
    const mappedName = TAG_ALIASES[rawName] ?? rawName;
    if (!ALLOWED_TAGS.has(mappedName)) continue;

    if (isClosing) {
      if (mappedName === "br") continue;
      if (mappedName === "a" && openUnsafeAnchorDepth > 0) {
        openUnsafeAnchorDepth -= 1;
        continue;
      }
      output += `</${mappedName}>`;
      continue;
    }

    if (mappedName === "br") {
      output += "<br />";
      continue;
    }

    if (mappedName === "a") {
      const safeHref = extractHrefAttribute(rawAttrs);
      if (!safeHref) {
        openUnsafeAnchorDepth += 1;
        continue;
      }
      const isExternal = safeHref.startsWith("http://") || safeHref.startsWith("https://");
      const escapedHref = escapeHtmlAttribute(safeHref);
      output += isExternal
        ? `<a href="${escapedHref}" target="_blank" rel="noopener noreferrer">`
        : `<a href="${escapedHref}">`;
      continue;
    }

    output += `<${mappedName}>`;
  }

  return output.trim();
}

const CURLY_PLACEHOLDER_RE = /\{\{([A-Z][A-Z0-9_]{2,})\}\}/g;
const BRACKET_PLACEHOLDER_RE = /\[([A-Z][A-Z0-9_]{2,})(?:\s*[—–-][^\]]*)?\]/g;

export function resolvePlaceholdersInText(
  text: string,
  details?: Partial<LegalBusinessDetails> | null,
  options: { htmlEscape?: boolean } = {},
): string {
  if (!text || !details) return text;
  const replaceToken = (fullMatch: string, key: string): string => {
    const field = PLACEHOLDER_FIELD_BY_KEY.get(key);
    if (!field) return fullMatch;
    const rawValue = details[field];
    const trimmed = typeof rawValue === "string" ? rawValue.trim() : "";
    if (!trimmed) return fullMatch;
    return options.htmlEscape ? escapeHtml(trimmed) : trimmed;
  };
  return text
    .replace(CURLY_PLACEHOLDER_RE, replaceToken)
    .replace(BRACKET_PLACEHOLDER_RE, replaceToken);
}

export function resolvePlaceholdersInSnapshot(
  snapshot: LegalPageSnapshot,
  details?: Partial<LegalBusinessDetails> | null,
): LegalPageSnapshot {
  const resolveHtml = (html: string) =>
    sanitizeLegalHtml(resolvePlaceholdersInText(html, details, { htmlEscape: true }));
  const resolvePlain = (text: string) =>
    resolvePlaceholdersInText(text, details, { htmlEscape: false });

  return {
    title: resolvePlain(snapshot.title),
    subtitle: resolvePlain(snapshot.subtitle),
    lastUpdatedDate: resolvePlain(snapshot.lastUpdatedDate),
    sections: snapshot.sections.map((section, idx) => ({
      ...section,
      order: idx,
      heading: resolvePlain(section.heading),
      paragraphs: section.paragraphs.map((p) => ({ ...p, html: resolveHtml(p.html) })),
      lists: (section.lists ?? []).map((l) => ({
        ...l,
        ...(l.title ? { title: resolvePlain(l.title) } : {}),
        items: l.items.map(resolveHtml),
      })),
      links: (section.links ?? []).map((link) => ({
        ...link,
        label: resolvePlain(link.label),
        url: resolvePlain(link.url),
      })),
      subsections: (section.subsections ?? []).map((sub, subIdx) => ({
        ...sub,
        order: subIdx,
        heading: resolvePlain(sub.heading),
        paragraphs: sub.paragraphs.map((p) => ({ ...p, html: resolveHtml(p.html) })),
        lists: (sub.lists ?? []).map((l) => ({
          ...l,
          ...(l.title ? { title: resolvePlain(l.title) } : {}),
          items: l.items.map(resolveHtml),
        })),
        links: (sub.links ?? []).map((link) => ({
          ...link,
          label: resolvePlain(link.label),
          url: resolvePlain(link.url),
        })),
      })),
    })),
  };
}

function extractPlaceholderTokens(text: string): Array<{ key: string; token: string }> {
  const matches: Array<{ key: string; token: string }> = [];
  if (!text) return matches;
  for (const m of text.matchAll(CURLY_PLACEHOLDER_RE)) {
    if (m[1]) matches.push({ key: m[1], token: m[0] });
  }
  for (const m of text.matchAll(BRACKET_PLACEHOLDER_RE)) {
    if (m[1]) matches.push({ key: m[1], token: m[0] });
  }
  return matches;
}

export function findUnresolvedPlaceholdersInSnapshot(
  snapshot: LegalPageSnapshot,
  details?: Partial<LegalBusinessDetails> | null,
): UnresolvedPlaceholderRef[] {
  const resolved = details ? resolvePlaceholdersInSnapshot(snapshot, details) : snapshot;
  const found = new Map<string, UnresolvedPlaceholderRef>();
  const defByKey = new Map(LEGAL_PLACEHOLDER_DEFINITIONS.map((d) => [d.key, d]));

  const scan = (text: string, location: string) => {
    for (const item of extractPlaceholderTokens(text)) {
      const dedupe = `${item.key}::${location}`;
      if (!found.has(dedupe)) {
        found.set(dedupe, {
          key: item.key,
          token: item.token,
          location,
          label: defByKey.get(item.key)?.label ?? item.key,
        });
      }
    }
  };

  scan(resolved.title, "Page Title");
  scan(resolved.subtitle, "Page Introduction");
  scan(resolved.lastUpdatedDate, "Last Updated Date");

  for (const section of resolved.sections) {
    const secLabel = section.heading || `Section ${section.order + 1}`;
    scan(section.heading, secLabel);
    for (const p of section.paragraphs) scan(p.html, secLabel);
    for (const l of section.lists ?? []) {
      if (l.title) scan(l.title, secLabel);
      for (const item of l.items) scan(item, secLabel);
    }
    for (const link of section.links ?? []) {
      scan(link.label, secLabel);
      scan(link.url, secLabel);
    }
    for (const sub of section.subsections ?? []) {
      const subLabel = `${secLabel} → ${sub.heading || `Subsection ${sub.order + 1}`}`;
      scan(sub.heading, subLabel);
      for (const p of sub.paragraphs) scan(p.html, subLabel);
      for (const l of sub.lists ?? []) {
        if (l.title) scan(l.title, subLabel);
        for (const item of l.items) scan(item, subLabel);
      }
      for (const link of sub.links ?? []) {
        scan(link.label, subLabel);
        scan(link.url, subLabel);
      }
    }
  }

  return Array.from(found.values());
}

export function formatLegalDate(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return "";
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    const date = new Date(`${trimmed}T00:00:00Z`);
    if (!Number.isNaN(date.getTime())) {
      return new Intl.DateTimeFormat("en-IN", {
        day: "numeric",
        month: "short",
        year: "numeric",
        timeZone: "UTC",
      }).format(date);
    }
  }
  return trimmed;
}

export function createLocalId(prefix: string): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}
