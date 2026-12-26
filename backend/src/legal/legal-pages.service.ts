import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  OnModuleInit,
  Optional,
  ServiceUnavailableException,
} from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import { Model } from "mongoose";
import type { AuthenticatedUser } from "../auth/decorators/auth.decorators";
import {
  StoreSettings,
  type StoreSettingsDocument,
} from "../settings/schemas/store-settings.schema";
import { formatKitchenAddress } from "../settings/settings.service";
import type { UpdateLegalBusinessDetailsDto, UpdateLegalPageDto } from "./dto/legal-page.dto";
import { INITIAL_LEGAL_PAGE_SEEDS, migrateLegalPagesData } from "./legal-seed-data";
import {
  LegalAuditLog,
  type LegalAuditAction,
  type LegalAuditLogDocument,
  LegalBusinessDetails,
  type LegalBusinessDetailsDocument,
  LegalPage,
  type LegalPageDocument,
  type LegalPageSlug,
  type LegalPageSnapshot,
  type LegalPageStatus,
} from "./schemas/legal-page.schema";
import {
  findUnresolvedPlaceholders,
  resolvePlaceholdersInSnapshot,
  sanitizeLegalSnapshot,
  stripHtmlTags,
  type LegalBusinessDetailsValues,
  type UnresolvedPlaceholderRef,
} from "./utils/legal-sanitizer";

const DEFAULT_KEY = "default";

const SLUG_ORDER: readonly LegalPageSlug[] = ["privacy-policy", "terms", "refund-policy"];

const SLUG_ALIASES: Record<string, LegalPageSlug> = {
  "privacy-policy": "privacy-policy",
  privacy: "privacy-policy",
  terms: "terms",
  "terms-and-conditions": "terms",
  "refund-policy": "refund-policy",
  refund: "refund-policy",
  "cancellation-and-refund-policy": "refund-policy",
};

export interface LegalAuditLogView {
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

export interface LegalBusinessDetailsView extends LegalBusinessDetailsValues {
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

export interface AdminLegalPageSummaryView {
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

export interface AdminLegalPagesOverviewView {
  pages: AdminLegalPageSummaryView[];
  businessDetails: LegalBusinessDetailsView;
  storeSettingsSuggestion: StoreSettingsContactSuggestion | null;
  recentAuditLogs: LegalAuditLogView[];
}

export interface AdminLegalPageDetailView extends AdminLegalPageSummaryView {
  draft: LegalPageSnapshot;
  published: LegalPageSnapshot | null;
  businessDetails: LegalBusinessDetailsView;
  storeSettingsSuggestion: StoreSettingsContactSuggestion | null;
  auditLogs: LegalAuditLogView[];
}

export interface PublicLegalPageView {
  slug: LegalPageSlug;
  title: string;
  subtitle: string;
  lastUpdatedDate: string;
  sections: LegalPageSnapshot["sections"];
  publishedAt: string | null;
}

@Injectable()
export class LegalPagesService implements OnModuleInit {
  private readonly logger = new Logger(LegalPagesService.name);

  constructor(
    @Optional()
    @InjectModel(LegalPage.name)
    private readonly legalPageModel: Model<LegalPageDocument> | null,
    @Optional()
    @InjectModel(LegalBusinessDetails.name)
    private readonly businessDetailsModel: Model<LegalBusinessDetailsDocument> | null,
    @Optional()
    @InjectModel(LegalAuditLog.name)
    private readonly auditLogModel: Model<LegalAuditLogDocument> | null,
    @Optional()
    @InjectModel(StoreSettings.name)
    private readonly storeSettingsModel: Model<StoreSettingsDocument> | null = null,
  ) {}

  async onModuleInit(): Promise<void> {
    if (!this.legalPageModel) return;
    try {
      const result = await migrateLegalPagesData({
        legalPageModel: this.legalPageModel,
        auditLogModel: this.auditLogModel,
      });
      if (result.insertedSlugs.length > 0) {
        this.logger.log(
          `Migrated initial legal drafts: ${result.insertedSlugs.join(", ")} (status=DRAFT).`,
        );
      }
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : String(error);
      this.logger.warn(`Initial legal pages migration skipped or failed: ${message}`);
    }
  }

  private requireLegalPageModel(): Model<LegalPageDocument> {
    if (!this.legalPageModel) {
      throw new ServiceUnavailableException("Database is not configured.");
    }
    return this.legalPageModel;
  }

  private requireBusinessDetailsModel(): Model<LegalBusinessDetailsDocument> {
    if (!this.businessDetailsModel) {
      throw new ServiceUnavailableException("Database is not configured.");
    }
    return this.businessDetailsModel;
  }

  normalizeSlug(rawSlug: string): LegalPageSlug {
    const key = String(rawSlug ?? "")
      .trim()
      .toLowerCase();
    const mapped = SLUG_ALIASES[key];
    if (!mapped) {
      throw new NotFoundException(`Unknown legal page "${rawSlug}".`);
    }
    return mapped;
  }

  private async ensureSeeded(): Promise<void> {
    const model = this.requireLegalPageModel();
    await migrateLegalPagesData({
      legalPageModel: model,
      auditLogModel: this.auditLogModel,
    });
  }

  private async recordAudit(entry: {
    action: LegalAuditAction;
    slug?: LegalPageSlug;
    actor: AuthenticatedUser;
    summary: string;
    details?: Record<string, unknown>;
  }): Promise<void> {
    this.logger.log(
      `[LegalAudit:${entry.action}] actor=${entry.actor.id} (${entry.actor.role})${entry.slug ? ` slug=${entry.slug}` : ""} - ${entry.summary}`,
    );
    if (!this.auditLogModel) return;
    await this.auditLogModel.create({
      action: entry.action,
      ...(entry.slug ? { slug: entry.slug } : {}),
      actorId: entry.actor.id,
      actorName: entry.actor.name,
      actorRole: entry.actor.role,
      summary: entry.summary,
      ...(entry.details ? { details: entry.details } : {}),
    });
  }

  private toBusinessDetailsView(
    doc: LegalBusinessDetailsDocument | null,
  ): LegalBusinessDetailsView {
    return {
      legalEntityName: doc?.legalEntityName?.trim() ?? "",
      registeredAddress: doc?.registeredAddress?.trim() ?? "",
      fssaiLicenseNumber: doc?.fssaiLicenseNumber?.trim() ?? "",
      gstinNumber: doc?.gstinNumber?.trim() ?? "",
      grievanceOfficerName: doc?.grievanceOfficerName?.trim() ?? "",
      grievanceEmail: doc?.grievanceEmail?.trim() ?? "",
      supportEmail: doc?.supportEmail?.trim() ?? "",
      supportPhone: doc?.supportPhone?.trim() ?? "",
      cityState: doc?.cityState?.trim() ?? "",
      refundTimelineBusinessDays: doc?.refundTimelineBusinessDays?.trim() ?? "",
      claimWindowHours: doc?.claimWindowHours?.trim() ?? "",
      ...(doc?.updatedBy ? { updatedBy: doc.updatedBy } : {}),
      ...(doc?.updatedByName ? { updatedByName: doc.updatedByName } : {}),
      ...(doc?.updatedAt ? { updatedAt: new Date(doc.updatedAt).toISOString() } : {}),
    };
  }

  private async getStoreSettingsSuggestion(): Promise<StoreSettingsContactSuggestion | null> {
    if (!this.storeSettingsModel) return null;
    const settings = await this.storeSettingsModel.findOne({ key: DEFAULT_KEY }).exec();
    if (!settings) return null;
    const kitchenAddress = formatKitchenAddress({
      addressLine1: settings.addressLine1 ?? "",
      addressLine2: settings.addressLine2 ?? "",
      city: settings.city ?? "",
      state: settings.state ?? "",
      pinCode: settings.pinCode ?? "",
      country: settings.country ?? "India",
    });
    const cityState = [settings.city?.trim(), settings.state?.trim()].filter(Boolean).join(", ");
    return {
      businessName: settings.businessName?.trim() ?? "",
      supportEmail: settings.supportEmail?.trim() ?? "",
      supportPhone: settings.supportPhone?.trim() ?? "",
      kitchenAddress,
      cityState,
    };
  }

  private toAuditView(doc: LegalAuditLogDocument): LegalAuditLogView {
    return {
      id: String(doc._id),
      action: doc.action,
      ...(doc.slug ? { slug: doc.slug } : {}),
      actorId: doc.actorId,
      actorName: doc.actorName,
      actorRole: doc.actorRole,
      summary: doc.summary,
      ...(doc.details ? { details: doc.details } : {}),
      createdAt: doc.createdAt ? new Date(doc.createdAt).toISOString() : new Date().toISOString(),
    };
  }

  private buildSummary(
    doc: LegalPageDocument,
    businessDetails: LegalBusinessDetailsValues,
  ): AdminLegalPageSummaryView {
    const sanitizedDraft = sanitizeLegalSnapshot(doc.draft);
    const resolvedDraft = resolvePlaceholdersInSnapshot(sanitizedDraft, businessDetails);
    const unresolvedPlaceholders = findUnresolvedPlaceholders(sanitizedDraft, businessDetails);
    const hasPublishedVersion = doc.status === "PUBLISHED" && doc.published !== null;
    const hasUnpublishedChanges =
      !hasPublishedVersion ||
      JSON.stringify(resolvedDraft) !== JSON.stringify(sanitizeLegalSnapshot(doc.published!));

    return {
      slug: doc.slug,
      title: sanitizedDraft.title,
      subtitle: sanitizedDraft.subtitle,
      lastUpdatedDate: sanitizedDraft.lastUpdatedDate,
      status: doc.status,
      hasPublishedVersion,
      hasUnpublishedChanges,
      sectionCount: sanitizedDraft.sections.length,
      unresolvedPlaceholders,
      ...(doc.updatedBy ? { updatedBy: doc.updatedBy } : {}),
      ...(doc.updatedByName ? { updatedByName: doc.updatedByName } : {}),
      ...(doc.updatedAt ? { updatedAt: new Date(doc.updatedAt).toISOString() } : {}),
      ...(doc.publishedBy ? { publishedBy: doc.publishedBy } : {}),
      ...(doc.publishedByName ? { publishedByName: doc.publishedByName } : {}),
      publishedAt: doc.publishedAt ? new Date(doc.publishedAt).toISOString() : null,
    };
  }

  async getBusinessDetails(): Promise<{
    businessDetails: LegalBusinessDetailsView;
    storeSettingsSuggestion: StoreSettingsContactSuggestion | null;
  }> {
    const model = this.requireBusinessDetailsModel();
    const doc = await model.findOne({ key: DEFAULT_KEY }).exec();
    return {
      businessDetails: this.toBusinessDetailsView(doc),
      storeSettingsSuggestion: await this.getStoreSettingsSuggestion(),
    };
  }

  async updateBusinessDetails(
    dto: UpdateLegalBusinessDetailsDto,
    actor: AuthenticatedUser,
  ): Promise<{
    businessDetails: LegalBusinessDetailsView;
    storeSettingsSuggestion: StoreSettingsContactSuggestion | null;
  }> {
    const model = this.requireBusinessDetailsModel();
    const existing = await model.findOne({ key: DEFAULT_KEY }).exec();
    const current = this.toBusinessDetailsView(existing);

    const payload: LegalBusinessDetailsValues & {
      key: string;
      updatedBy: string;
      updatedByName: string;
    } = {
      key: DEFAULT_KEY,
      legalEntityName:
        dto.legalEntityName !== undefined
          ? stripHtmlTags(dto.legalEntityName)
          : current.legalEntityName,
      registeredAddress:
        dto.registeredAddress !== undefined
          ? stripHtmlTags(dto.registeredAddress)
          : current.registeredAddress,
      fssaiLicenseNumber:
        dto.fssaiLicenseNumber !== undefined
          ? stripHtmlTags(dto.fssaiLicenseNumber)
          : current.fssaiLicenseNumber,
      gstinNumber:
        dto.gstinNumber !== undefined ? stripHtmlTags(dto.gstinNumber) : current.gstinNumber,
      grievanceOfficerName:
        dto.grievanceOfficerName !== undefined
          ? stripHtmlTags(dto.grievanceOfficerName)
          : current.grievanceOfficerName,
      grievanceEmail:
        dto.grievanceEmail !== undefined
          ? stripHtmlTags(dto.grievanceEmail).toLowerCase()
          : current.grievanceEmail,
      supportEmail:
        dto.supportEmail !== undefined
          ? stripHtmlTags(dto.supportEmail).toLowerCase()
          : current.supportEmail,
      supportPhone:
        dto.supportPhone !== undefined ? stripHtmlTags(dto.supportPhone) : current.supportPhone,
      cityState: dto.cityState !== undefined ? stripHtmlTags(dto.cityState) : current.cityState,
      refundTimelineBusinessDays:
        dto.refundTimelineBusinessDays !== undefined
          ? stripHtmlTags(dto.refundTimelineBusinessDays)
          : current.refundTimelineBusinessDays,
      claimWindowHours:
        dto.claimWindowHours !== undefined
          ? stripHtmlTags(dto.claimWindowHours)
          : current.claimWindowHours,
      updatedBy: actor.id,
      updatedByName: actor.name,
    };

    let saved: LegalBusinessDetailsDocument;
    if (existing) {
      Object.assign(existing, payload);
      saved = await existing.save();
    } else {
      saved = await model.create(payload);
    }

    await this.recordAudit({
      action: "BUSINESS_DETAILS_UPDATE",
      actor,
      summary: "Updated reusable legal business details.",
    });

    return {
      businessDetails: this.toBusinessDetailsView(saved),
      storeSettingsSuggestion: await this.getStoreSettingsSuggestion(),
    };
  }

  async listAdminPages(): Promise<AdminLegalPagesOverviewView> {
    const pageModel = this.requireLegalPageModel();
    await this.ensureSeeded();

    const [docs, detailsDoc, suggestion, logs] = await Promise.all([
      pageModel.find({}).exec(),
      this.businessDetailsModel?.findOne({ key: DEFAULT_KEY }).exec() ?? Promise.resolve(null),
      this.getStoreSettingsSuggestion(),
      this.auditLogModel
        ? this.auditLogModel.find({}).sort({ createdAt: -1 }).limit(20).exec()
        : Promise.resolve([]),
    ]);

    const businessDetails = this.toBusinessDetailsView(detailsDoc);
    const bySlug = new Map(docs.map((d) => [d.slug, d]));

    const pages = SLUG_ORDER.map((slug) => {
      const doc = bySlug.get(slug);
      if (!doc) {
        const seed = INITIAL_LEGAL_PAGE_SEEDS.find((s) => s.slug === slug)!;
        const fakeDoc = {
          slug,
          status: "DRAFT" as const,
          draft: seed.draft,
          published: null,
        } as LegalPageDocument;
        return this.buildSummary(fakeDoc, businessDetails);
      }
      return this.buildSummary(doc, businessDetails);
    });

    return {
      pages,
      businessDetails,
      storeSettingsSuggestion: suggestion,
      recentAuditLogs: logs.map((l) => this.toAuditView(l)),
    };
  }

  async getAdminPage(rawSlug: string): Promise<AdminLegalPageDetailView> {
    const slug = this.normalizeSlug(rawSlug);
    const pageModel = this.requireLegalPageModel();
    await this.ensureSeeded();

    const [doc, detailsDoc, suggestion, logs] = await Promise.all([
      pageModel.findOne({ slug }).exec(),
      this.businessDetailsModel?.findOne({ key: DEFAULT_KEY }).exec() ?? Promise.resolve(null),
      this.getStoreSettingsSuggestion(),
      this.auditLogModel
        ? this.auditLogModel.find({ slug }).sort({ createdAt: -1 }).limit(15).exec()
        : Promise.resolve([]),
    ]);

    if (!doc) {
      throw new NotFoundException(`Legal page "${slug}" was not found.`);
    }

    const businessDetails = this.toBusinessDetailsView(detailsDoc);
    const summary = this.buildSummary(doc, businessDetails);

    return {
      ...summary,
      draft: sanitizeLegalSnapshot(doc.draft),
      published: doc.published ? sanitizeLegalSnapshot(doc.published) : null,
      businessDetails,
      storeSettingsSuggestion: suggestion,
      auditLogs: logs.map((l) => this.toAuditView(l)),
    };
  }

  async saveDraft(
    rawSlug: string,
    dto: UpdateLegalPageDto,
    actor: AuthenticatedUser,
  ): Promise<AdminLegalPageDetailView> {
    const slug = this.normalizeSlug(rawSlug);
    const pageModel = this.requireLegalPageModel();
    await this.ensureSeeded();

    const doc = await pageModel.findOne({ slug }).exec();
    if (!doc) {
      throw new NotFoundException(`Legal page "${slug}" was not found.`);
    }

    const sanitizedDraft = sanitizeLegalSnapshot({
      title: dto.title,
      subtitle: dto.subtitle ?? "",
      lastUpdatedDate: dto.lastUpdatedDate,
      sections: (dto.sections ?? [])
        .slice()
        .sort((a, b) => a.order - b.order)
        .map((sec, idx) => ({
          id: sec.id,
          heading: sec.heading,
          order: idx,
          ...(sec.highlight ? { highlight: true } : {}),
          paragraphs: sec.paragraphs,
          lists: sec.lists ?? [],
          links: sec.links ?? [],
          subsections: (sec.subsections ?? [])
            .slice()
            .sort((a, b) => a.order - b.order)
            .map((sub, subIdx) => ({
              id: sub.id,
              heading: sub.heading,
              order: subIdx,
              paragraphs: sub.paragraphs,
              lists: sub.lists ?? [],
              links: sub.links ?? [],
            })),
        })),
    });

    if (!sanitizedDraft.title || sanitizedDraft.title.length < 2) {
      throw new BadRequestException("Page title must contain at least 2 plain-text characters.");
    }
    if (!sanitizedDraft.lastUpdatedDate) {
      throw new BadRequestException("Last updated date is required.");
    }
    for (const sec of sanitizedDraft.sections) {
      if (!sec.heading) {
        throw new BadRequestException("Every section must have a non-empty heading.");
      }
      for (const sub of sec.subsections) {
        if (!sub.heading) {
          throw new BadRequestException("Every subsection must have a non-empty heading.");
        }
      }
    }

    const previousIds = new Map(doc.draft.sections.map((s) => [s.id, s.heading]));
    const nextIds = new Set(sanitizedDraft.sections.map((s) => s.id));
    const deletedHeadings: string[] = [];
    for (const [prevId, prevHeading] of previousIds.entries()) {
      if (!nextIds.has(prevId)) {
        deletedHeadings.push(prevHeading || prevId);
      }
    }

    // Preserve existing `published` snapshot untouched when saving draft.
    doc.draft = sanitizedDraft;
    doc.adminEdited = true;
    doc.updatedBy = actor.id;
    doc.updatedByName = actor.name;
    await doc.save();

    if (deletedHeadings.length > 0) {
      await this.recordAudit({
        action: "SECTION_DELETE",
        slug,
        actor,
        summary: `Deleted ${deletedHeadings.length} section(s) from ${sanitizedDraft.title} draft: ${deletedHeadings.join(", ")}.`,
        details: { deletedHeadings },
      });
    }

    await this.recordAudit({
      action: "DRAFT_SAVE",
      slug,
      actor,
      summary: `Saved draft for ${sanitizedDraft.title} (${sanitizedDraft.sections.length} sections).`,
      details: { sectionCount: sanitizedDraft.sections.length },
    });

    return this.getAdminPage(slug);
  }

  async deleteSection(
    rawSlug: string,
    sectionId: string,
    actor: AuthenticatedUser,
  ): Promise<AdminLegalPageDetailView> {
    const slug = this.normalizeSlug(rawSlug);
    const pageModel = this.requireLegalPageModel();
    await this.ensureSeeded();

    const doc = await pageModel.findOne({ slug }).exec();
    if (!doc) {
      throw new NotFoundException(`Legal page "${slug}" was not found.`);
    }

    const target = doc.draft.sections.find((s) => s.id === sectionId);
    if (!target) {
      throw new NotFoundException(`Section "${sectionId}" was not found in draft.`);
    }

    const remaining = doc.draft.sections
      .filter((s) => s.id !== sectionId)
      .map((s, idx) => ({ ...s, order: idx }));

    doc.draft = sanitizeLegalSnapshot({
      ...doc.draft,
      sections: remaining,
    });
    doc.adminEdited = true;
    doc.updatedBy = actor.id;
    doc.updatedByName = actor.name;
    await doc.save();

    await this.recordAudit({
      action: "SECTION_DELETE",
      slug,
      actor,
      summary: `Deleted section "${target.heading || sectionId}" from ${doc.draft.title} draft.`,
      details: { sectionId, heading: target.heading },
    });

    return this.getAdminPage(slug);
  }

  async publishPage(rawSlug: string, actor: AuthenticatedUser): Promise<AdminLegalPageDetailView> {
    const slug = this.normalizeSlug(rawSlug);
    const pageModel = this.requireLegalPageModel();
    await this.ensureSeeded();

    const doc = await pageModel.findOne({ slug }).exec();
    if (!doc) {
      throw new NotFoundException(`Legal page "${slug}" was not found.`);
    }

    const detailsDoc = this.businessDetailsModel
      ? await this.businessDetailsModel.findOne({ key: DEFAULT_KEY }).exec()
      : null;
    const businessDetails = this.toBusinessDetailsView(detailsDoc);

    const sanitizedDraft = sanitizeLegalSnapshot(doc.draft);
    if (!sanitizedDraft.title || sanitizedDraft.title.length < 2) {
      throw new BadRequestException("Cannot publish a legal page without a valid title.");
    }
    if (sanitizedDraft.sections.length === 0) {
      throw new BadRequestException("Cannot publish a legal page with zero sections.");
    }

    const unresolved = findUnresolvedPlaceholders(sanitizedDraft, businessDetails);
    if (unresolved.length > 0) {
      const uniqueKeys = Array.from(new Set(unresolved.map((u) => u.key)));
      throw new BadRequestException({
        message: `Cannot publish while unresolved business placeholders remain: ${uniqueKeys.join(", ")}. Fill in the required Business Details or replace the placeholders in the editor first.`,
        missingPlaceholders: uniqueKeys,
        unresolvedPlaceholders: unresolved,
      });
    }

    const resolvedSnapshot = resolvePlaceholdersInSnapshot(sanitizedDraft, businessDetails);
    const now = new Date();

    doc.published = resolvedSnapshot;
    doc.status = "PUBLISHED";
    doc.publishedAt = now;
    doc.publishedBy = actor.id;
    doc.publishedByName = actor.name;
    await doc.save();

    await this.recordAudit({
      action: "PUBLISH",
      slug,
      actor,
      summary: `Published ${resolvedSnapshot.title} (${resolvedSnapshot.sections.length} sections).`,
      details: {
        sectionCount: resolvedSnapshot.sections.length,
        lastUpdatedDate: resolvedSnapshot.lastUpdatedDate,
      },
    });

    return this.getAdminPage(slug);
  }

  async unpublishPage(
    rawSlug: string,
    actor: AuthenticatedUser,
  ): Promise<AdminLegalPageDetailView> {
    const slug = this.normalizeSlug(rawSlug);
    const pageModel = this.requireLegalPageModel();
    await this.ensureSeeded();

    const doc = await pageModel.findOne({ slug }).exec();
    if (!doc) {
      throw new NotFoundException(`Legal page "${slug}" was not found.`);
    }

    doc.status = "DRAFT";
    doc.published = null;
    doc.publishedAt = null;
    doc.updatedBy = actor.id;
    doc.updatedByName = actor.name;
    await doc.save();

    await this.recordAudit({
      action: "UNPUBLISH",
      slug,
      actor,
      summary: `Unpublished ${doc.draft.title}; page is no longer publicly visible.`,
    });

    return this.getAdminPage(slug);
  }

  async getPublicPage(rawSlug: string): Promise<PublicLegalPageView> {
    const slug = this.normalizeSlug(rawSlug);
    if (!this.legalPageModel) {
      throw new NotFoundException(`Legal page "${slug}" is not available.`);
    }

    const doc = await this.legalPageModel.findOne({ slug }).exec();
    if (!doc || doc.status !== "PUBLISHED" || !doc.published) {
      throw new NotFoundException(`Legal page "${slug}" is not published.`);
    }

    const sanitizedPublished = sanitizeLegalSnapshot(doc.published);
    const unresolved = findUnresolvedPlaceholders(sanitizedPublished);
    if (unresolved.length > 0) {
      this.logger.warn(
        `Blocked public rendering of "${slug}" because unresolved placeholders were found in published payload.`,
      );
      throw new NotFoundException(`Legal page "${slug}" is currently unavailable.`);
    }

    return {
      slug: doc.slug,
      title: sanitizedPublished.title,
      subtitle: sanitizedPublished.subtitle,
      lastUpdatedDate: sanitizedPublished.lastUpdatedDate,
      sections: sanitizedPublished.sections,
      publishedAt: doc.publishedAt ? new Date(doc.publishedAt).toISOString() : null,
    };
  }
}
