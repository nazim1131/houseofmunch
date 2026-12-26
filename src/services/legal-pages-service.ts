import { storefrontPolicies } from "@/mocks/storefront-policies";
import { apiClient, shouldUseBackendApi } from "@/services/api";
import {
  findUnresolvedPlaceholdersInSnapshot,
  resolvePlaceholdersInSnapshot,
  sanitizeLegalHtml,
  stripHtmlTags,
  type AdminLegalPageDetail,
  type AdminLegalPageSummary,
  type AdminLegalPagesOverview,
  type LegalAuditLogEntry,
  type LegalBusinessDetails,
  type LegalPageSlug,
  type LegalPageSnapshot,
  type PublicLegalPage,
  type StoreSettingsContactSuggestion,
} from "@/lib/legal-content";

export interface SaveLegalPageDraftPayload {
  title: string;
  subtitle: string;
  lastUpdatedDate: string;
  sections: LegalPageSnapshot["sections"];
}

const SLUG_LIST: readonly LegalPageSlug[] = ["privacy-policy", "terms", "refund-policy"];

function createEmptyBusinessDetails(): LegalBusinessDetails {
  return {
    legalEntityName: "",
    registeredAddress: "",
    fssaiLicenseNumber: "",
    gstinNumber: "",
    grievanceOfficerName: "",
    grievanceEmail: "",
    supportEmail: "",
    supportPhone: "",
    cityState: "",
    refundTimelineBusinessDays: "",
    claimWindowHours: "",
  };
}

function buildInitialDemoPages(): Record<LegalPageSlug, AdminLegalPageDetail> {
  const toSnapshot = (key: "privacy" | "terms" | "refund"): LegalPageSnapshot => {
    const raw = storefrontPolicies[key];
    return {
      title: raw.title,
      subtitle: "",
      lastUpdatedDate: "2026-12-01",
      sections: raw.sections.map((sec, idx) => ({
        id: `${key}-sec-${idx + 1}`,
        heading: sec.heading,
        order: idx,
        ...(sec.highlight ? { highlight: true } : {}),
        paragraphs: [{ id: `${key}-sec-${idx + 1}-p-1`, html: `<p>${sec.text}</p>` }],
        lists: [],
        links: [],
        subsections: [],
      })),
    };
  };

  const makeEntry = (
    slug: LegalPageSlug,
    key: "privacy" | "terms" | "refund",
  ): AdminLegalPageDetail => {
    const draft = toSnapshot(key);
    return {
      slug,
      title: draft.title,
      subtitle: draft.subtitle,
      lastUpdatedDate: draft.lastUpdatedDate,
      status: "DRAFT",
      hasPublishedVersion: false,
      hasUnpublishedChanges: true,
      sectionCount: draft.sections.length,
      unresolvedPlaceholders: findUnresolvedPlaceholdersInSnapshot(draft),
      draft,
      published: null,
      businessDetails: createEmptyBusinessDetails(),
      storeSettingsSuggestion: null,
      auditLogs: [],
      publishedAt: null,
    };
  };

  return {
    "privacy-policy": makeEntry("privacy-policy", "privacy"),
    terms: makeEntry("terms", "terms"),
    "refund-policy": makeEntry("refund-policy", "refund"),
  };
}

let demoPages = buildInitialDemoPages();
let demoBusinessDetails: LegalBusinessDetails = createEmptyBusinessDetails();
let demoAuditLogs: LegalAuditLogEntry[] = [];

function refreshDemoRecord(slug: LegalPageSlug): AdminLegalPageDetail {
  const current = demoPages[slug];
  const resolved = resolvePlaceholdersInSnapshot(current.draft, demoBusinessDetails);
  const unresolved = findUnresolvedPlaceholdersInSnapshot(current.draft, demoBusinessDetails);
  const hasPublishedVersion = current.status === "PUBLISHED" && current.published !== null;
  const hasUnpublishedChanges =
    !hasPublishedVersion || JSON.stringify(resolved) !== JSON.stringify(current.published);

  const updated: AdminLegalPageDetail = {
    ...current,
    title: current.draft.title,
    subtitle: current.draft.subtitle,
    lastUpdatedDate: current.draft.lastUpdatedDate,
    hasPublishedVersion,
    hasUnpublishedChanges,
    sectionCount: current.draft.sections.length,
    unresolvedPlaceholders: unresolved,
    businessDetails: structuredClone(demoBusinessDetails),
    auditLogs: demoAuditLogs.filter((l) => l.slug === slug).slice(0, 15),
  };
  demoPages[slug] = updated;
  return structuredClone(updated);
}

export function resetDemoLegalStore(): void {
  demoPages = buildInitialDemoPages();
  demoBusinessDetails = createEmptyBusinessDetails();
  demoAuditLogs = [];
}

export const legalPagesService = {
  async getPublicPage(slug: LegalPageSlug): Promise<PublicLegalPage> {
    return apiClient.get<PublicLegalPage>(`/legal-pages/${slug}`, { cache: "no-store" });
  },

  async listAdminPages(): Promise<AdminLegalPagesOverview> {
    if (!shouldUseBackendApi()) {
      const pages: AdminLegalPageSummary[] = SLUG_LIST.map((slug) => {
        const full = refreshDemoRecord(slug);
        return {
          slug: full.slug,
          title: full.title,
          subtitle: full.subtitle,
          lastUpdatedDate: full.lastUpdatedDate,
          status: full.status,
          hasPublishedVersion: full.hasPublishedVersion,
          hasUnpublishedChanges: full.hasUnpublishedChanges,
          sectionCount: full.sectionCount,
          unresolvedPlaceholders: full.unresolvedPlaceholders,
          ...(full.updatedAt ? { updatedAt: full.updatedAt } : {}),
          ...(full.updatedByName ? { updatedByName: full.updatedByName } : {}),
          publishedAt: full.publishedAt ?? null,
        };
      });
      return {
        pages,
        businessDetails: structuredClone(demoBusinessDetails),
        storeSettingsSuggestion: null,
        recentAuditLogs: structuredClone(demoAuditLogs.slice(0, 20)),
      };
    }
    return apiClient.get<AdminLegalPagesOverview>("/admin/legal-pages", { cache: "no-store" });
  },

  async getAdminPage(slug: LegalPageSlug): Promise<AdminLegalPageDetail> {
    if (!shouldUseBackendApi()) {
      return refreshDemoRecord(slug);
    }
    return apiClient.get<AdminLegalPageDetail>(`/admin/legal-pages/${slug}`, {
      cache: "no-store",
    });
  },

  async saveDraft(
    slug: LegalPageSlug,
    payload: SaveLegalPageDraftPayload,
  ): Promise<AdminLegalPageDetail> {
    if (!shouldUseBackendApi()) {
      const current = demoPages[slug];
      const nextDraft: LegalPageSnapshot = {
        title: stripHtmlTags(payload.title),
        subtitle: stripHtmlTags(payload.subtitle),
        lastUpdatedDate: stripHtmlTags(payload.lastUpdatedDate),
        sections: payload.sections.map((s, idx) => ({
          ...s,
          order: idx,
          heading: stripHtmlTags(s.heading),
          paragraphs: s.paragraphs.map((p) => ({ ...p, html: sanitizeLegalHtml(p.html) })),
          lists: (s.lists ?? []).map((l) => ({
            ...l,
            ...(l.title ? { title: stripHtmlTags(l.title) } : {}),
            items: l.items.map((item) => sanitizeLegalHtml(item)),
          })),
          links: (s.links ?? []).map((lk) => ({ ...lk, label: stripHtmlTags(lk.label) })),
          subsections: (s.subsections ?? []).map((sub, subIdx) => ({
            ...sub,
            order: subIdx,
            heading: stripHtmlTags(sub.heading),
            paragraphs: sub.paragraphs.map((p) => ({ ...p, html: sanitizeLegalHtml(p.html) })),
            lists: (sub.lists ?? []).map((l) => ({
              ...l,
              ...(l.title ? { title: stripHtmlTags(l.title) } : {}),
              items: l.items.map((item) => sanitizeLegalHtml(item)),
            })),
            links: (sub.links ?? []).map((lk) => ({ ...lk, label: stripHtmlTags(lk.label) })),
          })),
        })),
      };
      demoPages[slug] = {
        ...current,
        draft: nextDraft,
        updatedAt: new Date().toISOString(),
        updatedByName: "Demo Admin",
      };
      demoAuditLogs.unshift({
        id: `demo-log-${Date.now()}`,
        action: "DRAFT_SAVE",
        slug,
        actorId: "demo-admin",
        actorName: "Demo Admin",
        actorRole: "ADMIN",
        summary: `Saved draft for ${nextDraft.title}.`,
        createdAt: new Date().toISOString(),
      });
      return refreshDemoRecord(slug);
    }

    return apiClient.put<AdminLegalPageDetail>(`/admin/legal-pages/${slug}`, payload);
  },

  async deleteSection(slug: LegalPageSlug, sectionId: string): Promise<AdminLegalPageDetail> {
    if (!shouldUseBackendApi()) {
      const current = demoPages[slug];
      const target = current.draft.sections.find((s) => s.id === sectionId);
      current.draft = {
        ...current.draft,
        sections: current.draft.sections
          .filter((s) => s.id !== sectionId)
          .map((s, idx) => ({ ...s, order: idx })),
      };
      demoAuditLogs.unshift({
        id: `demo-log-${Date.now()}`,
        action: "SECTION_DELETE",
        slug,
        actorId: "demo-admin",
        actorName: "Demo Admin",
        actorRole: "ADMIN",
        summary: `Deleted section "${target?.heading ?? sectionId}".`,
        createdAt: new Date().toISOString(),
      });
      return refreshDemoRecord(slug);
    }
    return apiClient.delete<AdminLegalPageDetail>(
      `/admin/legal-pages/${slug}/sections/${encodeURIComponent(sectionId)}`,
    );
  },

  async publishPage(slug: LegalPageSlug): Promise<AdminLegalPageDetail> {
    if (!shouldUseBackendApi()) {
      const current = refreshDemoRecord(slug);
      if (current.unresolvedPlaceholders.length > 0) {
        throw new Error(
          `Cannot publish while unresolved placeholders remain: ${current.unresolvedPlaceholders.map((p) => p.key).join(", ")}`,
        );
      }
      const resolved = resolvePlaceholdersInSnapshot(current.draft, demoBusinessDetails);
      demoPages[slug] = {
        ...current,
        status: "PUBLISHED",
        published: resolved,
        publishedAt: new Date().toISOString(),
        publishedByName: "Demo Admin",
      };
      demoAuditLogs.unshift({
        id: `demo-log-${Date.now()}`,
        action: "PUBLISH",
        slug,
        actorId: "demo-admin",
        actorName: "Demo Admin",
        actorRole: "ADMIN",
        summary: `Published ${resolved.title}.`,
        createdAt: new Date().toISOString(),
      });
      return refreshDemoRecord(slug);
    }
    return apiClient.post<AdminLegalPageDetail>(`/admin/legal-pages/${slug}/publish`);
  },

  async unpublishPage(slug: LegalPageSlug): Promise<AdminLegalPageDetail> {
    if (!shouldUseBackendApi()) {
      const current = demoPages[slug];
      demoPages[slug] = {
        ...current,
        status: "DRAFT",
        published: null,
        publishedAt: null,
      };
      demoAuditLogs.unshift({
        id: `demo-log-${Date.now()}`,
        action: "UNPUBLISH",
        slug,
        actorId: "demo-admin",
        actorName: "Demo Admin",
        actorRole: "ADMIN",
        summary: `Unpublished ${current.draft.title}.`,
        createdAt: new Date().toISOString(),
      });
      return refreshDemoRecord(slug);
    }
    return apiClient.post<AdminLegalPageDetail>(`/admin/legal-pages/${slug}/unpublish`);
  },

  async updateBusinessDetails(payload: Partial<LegalBusinessDetails>): Promise<{
    businessDetails: LegalBusinessDetails;
    storeSettingsSuggestion: StoreSettingsContactSuggestion | null;
  }> {
    if (!shouldUseBackendApi()) {
      demoBusinessDetails = {
        ...demoBusinessDetails,
        ...payload,
        updatedAt: new Date().toISOString(),
        updatedByName: "Demo Admin",
      };
      demoAuditLogs.unshift({
        id: `demo-log-${Date.now()}`,
        action: "BUSINESS_DETAILS_UPDATE",
        actorId: "demo-admin",
        actorName: "Demo Admin",
        actorRole: "ADMIN",
        summary: "Updated reusable legal business details.",
        createdAt: new Date().toISOString(),
      });
      return {
        businessDetails: structuredClone(demoBusinessDetails),
        storeSettingsSuggestion: null,
      };
    }
    return apiClient.put<{
      businessDetails: LegalBusinessDetails;
      storeSettingsSuggestion: StoreSettingsContactSuggestion | null;
    }>("/admin/legal-pages/business-details", payload);
  },
};
