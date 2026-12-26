import { Prop, Schema, SchemaFactory } from "@nestjs/mongoose";
import { HydratedDocument } from "mongoose";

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

export type LegalPageDocument = HydratedDocument<LegalPage>;

function sanitizeOutput(_doc: unknown, ret: Record<string, unknown>): Record<string, unknown> {
  delete ret.__v;
  return ret;
}

@Schema({
  timestamps: true,
  collection: "legal_pages",
  toJSON: { transform: sanitizeOutput },
  toObject: { transform: sanitizeOutput },
})
export class LegalPage {
  @Prop({
    type: String,
    required: true,
    enum: ["privacy-policy", "terms", "refund-policy"],
  })
  slug!: LegalPageSlug;

  @Prop({
    type: String,
    required: true,
    enum: ["DRAFT", "PUBLISHED"],
    default: "DRAFT",
  })
  status!: LegalPageStatus;

  @Prop({ type: Object, required: true })
  draft!: LegalPageSnapshot;

  @Prop({ type: Object, required: false, default: null })
  published!: LegalPageSnapshot | null;

  @Prop({ type: Boolean, default: false })
  adminEdited!: boolean;

  @Prop({ type: String, required: false })
  updatedBy?: string;

  @Prop({ type: String, required: false })
  updatedByName?: string;

  @Prop({ type: String, required: false })
  publishedBy?: string;

  @Prop({ type: String, required: false })
  publishedByName?: string;

  @Prop({ type: Date, required: false, default: null })
  publishedAt?: Date | null;

  createdAt?: Date;
  updatedAt?: Date;
}

export const LegalPageSchema = SchemaFactory.createForClass(LegalPage);
LegalPageSchema.index({ slug: 1 }, { unique: true });

export type LegalBusinessDetailsDocument = HydratedDocument<LegalBusinessDetails>;

@Schema({
  timestamps: true,
  collection: "legal_business_details",
  toJSON: { transform: sanitizeOutput },
  toObject: { transform: sanitizeOutput },
})
export class LegalBusinessDetails {
  @Prop({ type: String, required: true, default: "default" })
  key!: string;

  @Prop({ type: String, trim: true, maxlength: 200, default: "" })
  legalEntityName!: string;

  @Prop({ type: String, trim: true, maxlength: 400, default: "" })
  registeredAddress!: string;

  @Prop({ type: String, trim: true, maxlength: 80, default: "" })
  fssaiLicenseNumber!: string;

  @Prop({ type: String, trim: true, maxlength: 40, default: "" })
  gstinNumber!: string;

  @Prop({ type: String, trim: true, maxlength: 120, default: "" })
  grievanceOfficerName!: string;

  @Prop({ type: String, trim: true, lowercase: true, maxlength: 160, default: "" })
  grievanceEmail!: string;

  @Prop({ type: String, trim: true, lowercase: true, maxlength: 160, default: "" })
  supportEmail!: string;

  @Prop({ type: String, trim: true, maxlength: 40, default: "" })
  supportPhone!: string;

  @Prop({ type: String, trim: true, maxlength: 120, default: "" })
  cityState!: string;

  @Prop({ type: String, trim: true, maxlength: 120, default: "" })
  refundTimelineBusinessDays!: string;

  @Prop({ type: String, trim: true, maxlength: 80, default: "" })
  claimWindowHours!: string;

  @Prop({ type: String, required: false })
  updatedBy?: string;

  @Prop({ type: String, required: false })
  updatedByName?: string;

  createdAt?: Date;
  updatedAt?: Date;
}

export const LegalBusinessDetailsSchema = SchemaFactory.createForClass(LegalBusinessDetails);
LegalBusinessDetailsSchema.index({ key: 1 }, { unique: true });

export type LegalAuditAction =
  "MIGRATE" | "DRAFT_SAVE" | "SECTION_DELETE" | "PUBLISH" | "UNPUBLISH" | "BUSINESS_DETAILS_UPDATE";

export type LegalAuditLogDocument = HydratedDocument<LegalAuditLog>;

@Schema({
  timestamps: true,
  collection: "legal_audit_logs",
  toJSON: { transform: sanitizeOutput },
  toObject: { transform: sanitizeOutput },
})
export class LegalAuditLog {
  @Prop({
    type: String,
    required: true,
    enum: [
      "MIGRATE",
      "DRAFT_SAVE",
      "SECTION_DELETE",
      "PUBLISH",
      "UNPUBLISH",
      "BUSINESS_DETAILS_UPDATE",
    ],
  })
  action!: LegalAuditAction;

  @Prop({ type: String, required: false })
  slug?: string;

  @Prop({ type: String, required: true })
  actorId!: string;

  @Prop({ type: String, required: true })
  actorName!: string;

  @Prop({ type: String, required: true })
  actorRole!: string;

  @Prop({ type: String, required: true, maxlength: 500 })
  summary!: string;

  @Prop({ type: Object, required: false })
  details?: Record<string, unknown>;

  createdAt?: Date;
  updatedAt?: Date;
}

export const LegalAuditLogSchema = SchemaFactory.createForClass(LegalAuditLog);
LegalAuditLogSchema.index({ createdAt: -1 });
LegalAuditLogSchema.index({ slug: 1, createdAt: -1 });
