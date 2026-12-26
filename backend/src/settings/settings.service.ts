import {
  BadRequestException,
  Injectable,
  Logger,
  Optional,
  ServiceUnavailableException,
} from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import { Model } from "mongoose";
import type { AuthenticatedUser } from "../auth/decorators/auth.decorators";
import { PricingService } from "../pricing/pricing.service";
import type { UpdateStoreSettingsDto } from "./dto/settings.dto";
import { StoreSettings, type StoreSettingsDocument } from "./schemas/store-settings.schema";
import {
  evaluateScheduleWindow,
  StoreAvailabilityService,
  type StoreOverrideMode,
} from "./store-availability.service";

const DEFAULT_SETTINGS_KEY = "default";
const STORE_TIMEZONE = "Asia/Kolkata";
const TIME_12H_RE = /^(0?[1-9]|1[0-2]):([0-5]\d)\s?(AM|PM)$/i;
const TIME_24H_RE = /^([01]\d|2[0-3]):([0-5]\d)$/;
const PIN_CODE_RE = /^\d{6}$/;

function isValidTimeString(value: string): boolean {
  const trimmed = value.trim();
  return TIME_12H_RE.test(trimmed) || TIME_24H_RE.test(trimmed);
}

export function parseScheduleTimeMinutes(value: string): number | null {
  const trimmed = value.trim();
  const match12 = TIME_12H_RE.exec(trimmed);
  if (match12) {
    const rawHours = Number(match12[1]);
    const minutes = Number(match12[2]);
    const period = match12[3].toUpperCase();
    const normalizedHour = (rawHours % 12) + (period === "PM" ? 12 : 0);
    return normalizedHour * 60 + minutes;
  }

  const match24 = TIME_24H_RE.exec(trimmed);
  if (match24) {
    return Number(match24[1]) * 60 + Number(match24[2]);
  }

  return null;
}

export function getMinutesInTimezone(now: Date, timeZone = STORE_TIMEZONE): number {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(now);
  const hourPart = parts.find((p) => p.type === "hour")?.value ?? "0";
  const minutePart = parts.find((p) => p.type === "minute")?.value ?? "0";
  const hours = Number(hourPart) % 24;
  const minutes = Number(minutePart) % 60;
  return hours * 60 + minutes;
}

export function isWithinScheduledHours(
  openingTime: string,
  closingTime: string,
  now: Date = new Date(),
  timeZone = STORE_TIMEZONE,
): boolean | null {
  if (!openingTime.trim() || !closingTime.trim()) {
    return null;
  }
  const openMinutes = parseScheduleTimeMinutes(openingTime);
  const closeMinutes = parseScheduleTimeMinutes(closingTime);
  if (openMinutes === null || closeMinutes === null || openMinutes === closeMinutes) {
    return null;
  }
  const currentMinutes = getMinutesInTimezone(now, timeZone);
  if (openMinutes < closeMinutes) {
    return currentMinutes >= openMinutes && currentMinutes < closeMinutes;
  }
  // Overnight window (e.g. 6:00 PM to 2:00 AM IST)
  return currentMinutes >= openMinutes || currentMinutes < closeMinutes;
}

export function formatKitchenAddress(fields: {
  addressLine1: string;
  addressLine2?: string;
  city: string;
  state: string;
  pinCode: string;
  country: string;
}): string {
  const line1 = fields.addressLine1.trim();
  const line2 = fields.addressLine2?.trim() ?? "";
  const city = fields.city.trim();
  const state = fields.state.trim();
  const pinCode = fields.pinCode.trim();
  const country = fields.country.trim() || "India";

  if (!line1 && !line2 && !city && !state && !pinCode) {
    return "";
  }
  return [line1, line2, city, state, pinCode, country].filter(Boolean).join(", ");
}

export interface PublicStoreStatusView {
  storeOpen: boolean;
  manualStoreOpen: boolean;
  withinScheduledHours: boolean | null;
  timezone: string;
  businessName: string;
  openingTime: string;
  closingTime: string;
  supportPhone: string;
  supportEmail: string;
  addressLine1: string;
  addressLine2: string;
  city: string;
  state: string;
  pinCode: string;
  country: string;
  kitchenAddress: string;
  deliveryMode: "EXTERNAL_PARTNER";
  taxConfigured: boolean;
}

export interface StoreSettingsView extends PublicStoreStatusView {
  overrideMode?: StoreOverrideMode;
  effectiveSource?: "SCHEDULE" | "MANUAL_OVERRIDE" | "DEFAULT";
  nextOpeningAt?: string | null;
  nextClosingAt?: string | null;
  nextOpeningLabel?: string | null;
  nextClosingLabel?: string | null;
  overrideExpiresAt?: string | null;
  closedMessage?: string;
  maxPrepExtensionMinutes: number;
  taxRatePercent: number | null;
  taxLabel: string;
  taxShortLabel: string;
  autoAcceptPaidOrders: boolean;
  deliveryNotes: string;
  configurationGaps: string[];
  updatedBy?: string;
  updatedAt?: string;
}

@Injectable()
export class SettingsService {
  private readonly logger = new Logger(SettingsService.name);

  constructor(
    @Optional()
    @InjectModel(StoreSettings.name)
    private readonly settingsModel: Model<StoreSettingsDocument> | null,
    private readonly pricingService: PricingService,
    @Optional()
    private readonly availabilityService?: StoreAvailabilityService,
  ) {}

  private requireModel(): Model<StoreSettingsDocument> {
    if (!this.settingsModel) {
      throw new ServiceUnavailableException("Database is not configured.");
    }
    return this.settingsModel;
  }

  private async loadOrDefault(): Promise<StoreSettingsDocument | null> {
    if (!this.settingsModel) {
      return null;
    }
    return this.settingsModel.findOne({ key: DEFAULT_SETTINGS_KEY }).exec();
  }

  private async buildView(
    doc: StoreSettingsDocument | null,
    now: Date = new Date(),
  ): Promise<StoreSettingsView> {
    const effectiveTax = await this.pricingService.getTaxConfiguration();
    const supportPhone = doc?.supportPhone?.trim() ?? "";
    const supportEmail = doc?.supportEmail?.trim() ?? "";
    const addressLine1 = doc?.addressLine1?.trim() ?? "";
    const addressLine2 = doc?.addressLine2?.trim() ?? "";
    const city = doc?.city?.trim() ?? "";
    const state = doc?.state?.trim() ?? "";
    const pinCode = doc?.pinCode?.trim() ?? "";
    const country = doc?.country?.trim() || "India";
    const kitchenAddress = formatKitchenAddress({
      addressLine1,
      addressLine2,
      city,
      state,
      pinCode,
      country,
    });
    const openingTime = doc?.openingTime?.trim() ?? "";
    const closingTime = doc?.closingTime?.trim() ?? "";
    const fallbackAvailability = this.availabilityService
      ? await this.availabilityService.evaluateAndPersistIfExpired(doc, now)
      : await new StoreAvailabilityService(null).evaluateAndPersistIfExpired(doc, now);

    const manualStoreOpen = fallbackAvailability.manualStoreOpen;
    const withinScheduledHours = fallbackAvailability.withinScheduledHours;
    const effectiveStoreOpen = fallbackAvailability.storeOpen;
    const configurationGaps: string[] = [];

    if (!effectiveTax.configured) {
      configurationGaps.push("TAX_RATE_PERCENT / Store tax rate is not configured.");
    }
    if (!supportPhone) {
      configurationGaps.push("Store support phone number has not been configured yet.");
    }
    if (!supportEmail) {
      configurationGaps.push("Store support email address has not been configured yet.");
    }
    if (!openingTime || !closingTime) {
      configurationGaps.push("Store opening and closing timings have not been configured yet.");
    }
    if (!addressLine1 || !city || !state || !pinCode) {
      configurationGaps.push("Store kitchen address has not been configured yet.");
    }

    return {
      storeOpen: effectiveStoreOpen,
      manualStoreOpen,
      withinScheduledHours,
      overrideMode: fallbackAvailability.overrideMode,
      effectiveSource: fallbackAvailability.effectiveSource,
      nextOpeningAt: fallbackAvailability.nextOpeningAt,
      nextClosingAt: fallbackAvailability.nextClosingAt,
      nextOpeningLabel: fallbackAvailability.nextOpeningLabel,
      nextClosingLabel: fallbackAvailability.nextClosingLabel,
      overrideExpiresAt: fallbackAvailability.overrideExpiresAt,
      closedMessage: fallbackAvailability.closedMessage,
      timezone: STORE_TIMEZONE,
      businessName: doc?.businessName?.trim() || "House Of Munch",
      supportPhone,
      supportEmail,
      addressLine1,
      addressLine2,
      city,
      state,
      pinCode,
      country,
      kitchenAddress,
      openingTime,
      closingTime,
      maxPrepExtensionMinutes: doc?.maxPrepExtensionMinutes ?? 10,
      taxRatePercent: effectiveTax.taxRatePercent,
      taxConfigured: effectiveTax.configured,
      taxLabel: effectiveTax.taxLabel,
      taxShortLabel: effectiveTax.taxShortLabel,
      autoAcceptPaidOrders: doc?.autoAcceptPaidOrders ?? true,
      deliveryMode: "EXTERNAL_PARTNER",
      deliveryNotes: doc?.deliveryNotes?.trim() ?? "",
      configurationGaps,
      ...(doc?.updatedBy ? { updatedBy: doc.updatedBy } : {}),
      ...(doc?.updatedAt ? { updatedAt: new Date(doc.updatedAt).toISOString() } : {}),
    };
  }

  async getPublicStatus(now: Date = new Date()): Promise<PublicStoreStatusView> {
    const doc = await this.loadOrDefault();
    const view = await this.buildView(doc, now);
    return {
      storeOpen: view.storeOpen,
      manualStoreOpen: view.manualStoreOpen,
      withinScheduledHours: view.withinScheduledHours,
      timezone: view.timezone,
      businessName: view.businessName,
      openingTime: view.openingTime,
      closingTime: view.closingTime,
      supportPhone: view.supportPhone,
      supportEmail: view.supportEmail,
      addressLine1: view.addressLine1,
      addressLine2: view.addressLine2,
      city: view.city,
      state: view.state,
      pinCode: view.pinCode,
      country: view.country,
      kitchenAddress: view.kitchenAddress,
      deliveryMode: view.deliveryMode,
      taxConfigured: view.taxConfigured,
    };
  }

  async getAdminSettings(): Promise<StoreSettingsView> {
    const doc = await this.loadOrDefault();
    return this.buildView(doc);
  }

  async updateAdminSettings(
    dto: UpdateStoreSettingsDto,
    actor: AuthenticatedUser,
  ): Promise<StoreSettingsView> {
    const model = this.requireModel();
    const existing = await model.findOne({ key: DEFAULT_SETTINGS_KEY }).exec();
    const current = await this.buildView(existing);

    const nextOpening =
      dto.openingTime !== undefined ? dto.openingTime.trim() : current.openingTime;
    const nextClosing =
      dto.closingTime !== undefined ? dto.closingTime.trim() : current.closingTime;

    if (Boolean(nextOpening) !== Boolean(nextClosing)) {
      throw new BadRequestException("Provide both opening and closing times.");
    }
    if (nextOpening && nextClosing) {
      if (!isValidTimeString(nextOpening) || !isValidTimeString(nextClosing)) {
        throw new BadRequestException(
          "Opening and closing times must use formats like 11:00 AM or 23:30.",
        );
      }
      if (
        nextOpening.toUpperCase() === nextClosing.toUpperCase() ||
        parseScheduleTimeMinutes(nextOpening) === parseScheduleTimeMinutes(nextClosing)
      ) {
        throw new BadRequestException("Opening and closing times must be different.");
      }
    }

    const now = new Date();
    const nextSchedule = evaluateScheduleWindow(nextOpening, nextClosing, now);
    let nextOverrideMode: StoreOverrideMode = current.overrideMode ?? "AUTO";
    let nextOverrideExpiresAt: Date | null = current.overrideExpiresAt
      ? new Date(current.overrideExpiresAt)
      : null;
    let nextStoreOpen = current.storeOpen;

    if (dto.overrideMode !== undefined) {
      nextOverrideMode = dto.overrideMode;
      if (nextOverrideMode === "AUTO") {
        nextOverrideExpiresAt = null;
        nextStoreOpen = nextSchedule.withinScheduledHours ?? true;
      } else if (nextOverrideMode === "FORCE_OPEN") {
        nextOverrideExpiresAt = nextSchedule.nextClosingAt;
        nextStoreOpen = true;
      } else {
        nextOverrideExpiresAt = nextSchedule.nextOpeningAt;
        nextStoreOpen = false;
      }
    } else if (dto.storeOpen !== undefined) {
      if (!dto.storeOpen) {
        nextOverrideMode = "FORCE_CLOSED";
        nextOverrideExpiresAt = nextSchedule.nextOpeningAt;
        nextStoreOpen = false;
      } else if (nextSchedule.withinScheduledHours === false) {
        nextOverrideMode = "FORCE_OPEN";
        nextOverrideExpiresAt = nextSchedule.nextClosingAt;
        nextStoreOpen = true;
      } else {
        nextOverrideMode = "AUTO";
        nextOverrideExpiresAt = null;
        nextStoreOpen = true;
      }
    } else {
      if (nextOverrideMode === "FORCE_OPEN") {
        nextOverrideExpiresAt = nextSchedule.nextClosingAt;
        nextStoreOpen = true;
      } else if (nextOverrideMode === "FORCE_CLOSED") {
        nextOverrideExpiresAt = nextSchedule.nextOpeningAt;
        nextStoreOpen = false;
      } else {
        nextOverrideExpiresAt = null;
        nextStoreOpen = nextSchedule.withinScheduledHours ?? true;
      }
    }

    const nextAddressLine1 =
      dto.addressLine1 !== undefined ? dto.addressLine1.trim() : current.addressLine1;
    const nextAddressLine2 =
      dto.addressLine2 !== undefined ? dto.addressLine2.trim() : current.addressLine2;
    const nextCity = dto.city !== undefined ? dto.city.trim() : current.city;
    const nextState = dto.state !== undefined ? dto.state.trim() : current.state;
    const nextPinCode = dto.pinCode !== undefined ? dto.pinCode.trim() : current.pinCode;
    const nextCountry =
      dto.country !== undefined ? dto.country.trim() || "India" : current.country || "India";

    const hasAnyAddressField = Boolean(
      nextAddressLine1 || nextAddressLine2 || nextCity || nextState || nextPinCode,
    );
    if (hasAnyAddressField) {
      if (nextAddressLine1.length < 3 || nextCity.length < 2 || nextState.length < 2) {
        throw new BadRequestException("Kitchen address requires Address Line 1, City, and State.");
      }
      if (!PIN_CODE_RE.test(nextPinCode)) {
        throw new BadRequestException("Enter a valid 6-digit kitchen PIN code.");
      }
    }

    let nextPhone = current.supportPhone;
    if (dto.supportPhone !== undefined) {
      const trimmedPhone = dto.supportPhone.trim();
      if (trimmedPhone.length > 0) {
        const digits = trimmedPhone.replace(/\D/g, "");
        if (digits.length < 10 || digits.length > 15) {
          throw new BadRequestException("Support phone number must contain 10 to 15 digits.");
        }
      }
      nextPhone = trimmedPhone;
    }

    const nextBusinessName =
      dto.businessName !== undefined ? dto.businessName.trim() : current.businessName;
    if (nextBusinessName.length < 2) {
      throw new BadRequestException("Business name must be at least 2 characters.");
    }

    const nextEmail =
      dto.supportEmail !== undefined ? dto.supportEmail.trim().toLowerCase() : current.supportEmail;

    const payload = {
      key: DEFAULT_SETTINGS_KEY,
      storeOpen: nextStoreOpen,
      overrideMode: nextOverrideMode,
      overrideExpiresAt: nextOverrideExpiresAt,
      businessName: nextBusinessName,
      supportPhone: nextPhone,
      supportEmail: nextEmail,
      addressLine1: nextAddressLine1,
      addressLine2: nextAddressLine2,
      city: nextCity,
      state: nextState,
      pinCode: nextPinCode,
      country: nextCountry,
      openingTime: nextOpening,
      closingTime: nextClosing,
      maxPrepExtensionMinutes: dto.maxPrepExtensionMinutes ?? current.maxPrepExtensionMinutes,
      taxRatePercent:
        dto.taxRatePercent !== undefined
          ? dto.taxRatePercent
          : existing?.taxRatePercent !== undefined
            ? existing.taxRatePercent
            : null,
      taxLabel: dto.taxLabel !== undefined ? dto.taxLabel.trim() : current.taxLabel,
      taxShortLabel:
        dto.taxShortLabel !== undefined ? dto.taxShortLabel.trim() : current.taxShortLabel,
      autoAcceptPaidOrders: dto.autoAcceptPaidOrders ?? current.autoAcceptPaidOrders,
      deliveryMode: "EXTERNAL_PARTNER" as const,
      deliveryNotes:
        dto.deliveryNotes !== undefined ? dto.deliveryNotes.trim() : current.deliveryNotes,
      updatedBy: actor.id,
    };

    let saved: StoreSettingsDocument;
    if (existing) {
      Object.assign(existing, payload);
      saved = await existing.save();
    } else {
      saved = await model.create(payload);
    }

    this.logger.log(`Admin ${actor.id} updated store settings (storeOpen=${saved.storeOpen}).`);
    return this.buildView(saved);
  }
}
