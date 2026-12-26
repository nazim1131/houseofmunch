import type {
  LegalLinkItem,
  LegalListBlock,
  LegalPageSnapshot,
  LegalParagraphBlock,
  LegalSection,
  LegalSubsection,
} from "../schemas/legal-page.schema";

export interface LegalBusinessDetailsValues {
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
}

export interface LegalPlaceholderDefinition {
  key: string;
  field: keyof LegalBusinessDetailsValues;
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

const PLACEHOLDER_FIELD_BY_KEY = new Map<string, keyof LegalBusinessDetailsValues>(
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

export function escapeHtmlAttribute(value: string): string {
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

  // Reject protocol-relative URLs like //evil.com
  if (decoded.startsWith("//")) return false;

  // Relative internal path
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

/**
 * Strict allowlist HTML sanitizer for legal rich-text content.
 * Preserves only: p, br, strong, em, u, h3, h4, ul, ol, li, and safe a[href].
 * Strips all scripts, styles, iframes, SVGs, event handlers, inline styles, and unsafe URLs.
 */
export function sanitizeLegalHtml(raw: string): string {
  if (typeof raw !== "string") return "";
  let input = raw
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "")
    .replace(/<!--[\s\S]*?-->/g, "");

  // Strip dangerous block tags including inner payload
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
      // Unclosed '<' -> encode literally so no broken tag leaks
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

    if (!/^[a-z][a-z0-9]*$/.test(rawName)) {
      continue;
    }

    const mappedName = TAG_ALIASES[rawName] ?? rawName;
    if (!ALLOWED_TAGS.has(mappedName)) {
      continue;
    }

    if (isClosing) {
      if (mappedName === "br") continue;
      if (mappedName === "a") {
        if (openUnsafeAnchorDepth > 0) {
          openUnsafeAnchorDepth -= 1;
          continue;
        }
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
        // Unsafe or missing href: unwrap anchor safely (keep inner text without <a>)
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

    // All other allowed tags carry zero attributes
    output += `<${mappedName}>`;
  }

  return output.trim();
}

export function sanitizeLegalParagraph(paragraph: LegalParagraphBlock): LegalParagraphBlock {
  return {
    id: stripHtmlTags(paragraph.id) || `p-${Math.random().toString(36).slice(2, 10)}`,
    html: sanitizeLegalHtml(paragraph.html),
  };
}

export function sanitizeLegalList(list: LegalListBlock): LegalListBlock {
  const cleanTitle = list.title !== undefined ? stripHtmlTags(list.title) : "";
  return {
    id: stripHtmlTags(list.id) || `list-${Math.random().toString(36).slice(2, 10)}`,
    ordered: Boolean(list.ordered),
    ...(cleanTitle ? { title: cleanTitle } : {}),
    items: (list.items ?? [])
      .map((item) => sanitizeLegalHtml(item))
      .filter((item) => stripHtmlTags(item).length > 0),
  };
}

export function sanitizeLegalLink(link: LegalLinkItem): LegalLinkItem | null {
  const label = stripHtmlTags(link.label);
  const rawUrl = decodeHtmlEntities(String(link.url ?? ""))
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u001f\u007f]+/g, "")
    .trim();
  if (!label || !isSafeLegalUrl(rawUrl)) {
    return null;
  }
  return {
    id: stripHtmlTags(link.id) || `link-${Math.random().toString(36).slice(2, 10)}`,
    label,
    url: rawUrl,
  };
}

export function sanitizeLegalSubsection(
  subsection: LegalSubsection,
  index: number,
): LegalSubsection {
  return {
    id: stripHtmlTags(subsection.id) || `sub-${index + 1}`,
    heading: stripHtmlTags(subsection.heading),
    order: index,
    paragraphs: (subsection.paragraphs ?? []).map(sanitizeLegalParagraph),
    lists: (subsection.lists ?? []).map(sanitizeLegalList),
    links: (subsection.links ?? [])
      .map(sanitizeLegalLink)
      .filter((item): item is LegalLinkItem => item !== null),
  };
}

export function sanitizeLegalSection(section: LegalSection, index: number): LegalSection {
  return {
    id: stripHtmlTags(section.id) || `sec-${index + 1}`,
    heading: stripHtmlTags(section.heading),
    order: index,
    ...(section.highlight ? { highlight: true } : {}),
    paragraphs: (section.paragraphs ?? []).map(sanitizeLegalParagraph),
    lists: (section.lists ?? []).map(sanitizeLegalList),
    links: (section.links ?? [])
      .map(sanitizeLegalLink)
      .filter((item): item is LegalLinkItem => item !== null),
    subsections: (section.subsections ?? [])
      .slice()
      .sort((a, b) => a.order - b.order)
      .map((sub, subIdx) => sanitizeLegalSubsection(sub, subIdx)),
  };
}

export function sanitizeLegalSnapshot(snapshot: LegalPageSnapshot): LegalPageSnapshot {
  const sortedSections = (snapshot.sections ?? [])
    .slice()
    .sort((a, b) => a.order - b.order)
    .map((sec, idx) => sanitizeLegalSection(sec, idx));

  return {
    title: stripHtmlTags(snapshot.title),
    subtitle: stripHtmlTags(snapshot.subtitle ?? ""),
    lastUpdatedDate: stripHtmlTags(snapshot.lastUpdatedDate),
    sections: sortedSections,
  };
}

const CURLY_PLACEHOLDER_RE = /\{\{([A-Z][A-Z0-9_]{2,})\}\}/g;
const BRACKET_PLACEHOLDER_RE = /\[([A-Z][A-Z0-9_]{2,})(?:\s*[—–-][^\]]*)?\]/g;

export function resolvePlaceholdersInText(
  text: string,
  details?: Partial<LegalBusinessDetailsValues> | null,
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
  details?: Partial<LegalBusinessDetailsValues> | null,
): LegalPageSnapshot {
  const resolveHtml = (html: string) =>
    sanitizeLegalHtml(resolvePlaceholdersInText(html, details, { htmlEscape: true }));
  const resolvePlain = (text: string) =>
    resolvePlaceholdersInText(text, details, { htmlEscape: false });

  const resolveLists = (lists: LegalListBlock[]): LegalListBlock[] =>
    lists.map((list) => ({
      ...list,
      ...(list.title ? { title: resolvePlain(list.title) } : {}),
      items: list.items.map(resolveHtml),
    }));

  const resolveLinks = (links: LegalLinkItem[]): LegalLinkItem[] =>
    links
      .map((link) => {
        const resolvedUrl = resolvePlain(link.url);
        const resolvedLabel = resolvePlain(link.label);
        if (!resolvedLabel || !isSafeLegalUrl(resolvedUrl)) return null;
        return { ...link, label: resolvedLabel, url: resolvedUrl };
      })
      .filter((item): item is LegalLinkItem => item !== null);

  return sanitizeLegalSnapshot({
    title: resolvePlain(snapshot.title),
    subtitle: resolvePlain(snapshot.subtitle),
    lastUpdatedDate: resolvePlain(snapshot.lastUpdatedDate),
    sections: snapshot.sections.map((section) => ({
      ...section,
      heading: resolvePlain(section.heading),
      paragraphs: section.paragraphs.map((p) => ({ ...p, html: resolveHtml(p.html) })),
      lists: resolveLists(section.lists ?? []),
      links: resolveLinks(section.links ?? []),
      subsections: (section.subsections ?? []).map((sub) => ({
        ...sub,
        heading: resolvePlain(sub.heading),
        paragraphs: sub.paragraphs.map((p) => ({ ...p, html: resolveHtml(p.html) })),
        lists: resolveLists(sub.lists ?? []),
        links: resolveLinks(sub.links ?? []),
      })),
    })),
  });
}

export interface UnresolvedPlaceholderRef {
  key: string;
  token: string;
  location: string;
  label: string;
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

export function findUnresolvedPlaceholders(
  snapshot: LegalPageSnapshot,
  details?: Partial<LegalBusinessDetailsValues> | null,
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
    for (const p of section.paragraphs) {
      scan(p.html, secLabel);
    }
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
