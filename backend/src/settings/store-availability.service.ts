import { Injectable, Optional, ServiceUnavailableException } from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import { Model } from "mongoose";
import { StoreSettings, type StoreSettingsDocument } from "./schemas/store-settings.schema";

export const STORE_TIMEZONE = "Asia/Kolkata";
const IST_OFFSET_MINUTES = 330; // UTC+05:30 (no DST)
const DEFAULT_SETTINGS_KEY = "default";
const TIME_12H_RE = /^(0?[1-9]|1[0-2]):([0-5]\d)\s?(AM|PM)$/i;
const TIME_24H_RE = /^([01]\d|2[0-3]):([0-5]\d)$/;

export type StoreOverrideMode = "AUTO" | "FORCE_OPEN" | "FORCE_CLOSED";
export type StoreAvailabilitySource = "SCHEDULE" | "MANUAL_OVERRIDE" | "DEFAULT";

export interface StoreAvailabilityView {
  storeOpen: boolean;
  canOrder: boolean;
  status: "OPEN" | "CLOSED";
  overrideMode: StoreOverrideMode;
  effectiveSource: StoreAvailabilitySource;
  manualStoreOpen: boolean;
  withinScheduledHours: boolean | null;
  timezone: string;
  businessName: string;
  openingTime: string;
  closingTime: string;
  nextOpeningAt: string | null;
  nextClosingAt: string | null;
  nextOpeningLabel: string | null;
  nextClosingLabel: string | null;
  overrideExpiresAt: string | null;
  closedMessage: string;
}

export function parseScheduleTimeMinutes(value: string): number | null {
  const trimmed = value.trim();
  const match12 = TIME_12H_RE.exec(trimmed);
  if (match12) {
    const rawHours = Number(match12[1]);
    const minutes = Number(match12[2]);
    const period = match12[3]!.toUpperCase();
    const normalizedHour = (rawHours % 12) + (period === "PM" ? 12 : 0);
    return normalizedHour * 60 + minutes;
  }

  const match24 = TIME_24H_RE.exec(trimmed);
  if (match24) {
    return Number(match24[1]) * 60 + Number(match24[2]);
  }

  return null;
}

export function formatMinutes12h(totalMinutes: number): string {
  const normalized = ((totalMinutes % 1440) + 1440) % 1440;
  const hour24 = Math.floor(normalized / 60);
  const minute = normalized % 60;
  const period = hour24 >= 12 ? "PM" : "AM";
  const hour12 = hour24 % 12 === 0 ? 12 : hour24 % 12;
  return `${String(hour12).padStart(2, "0")}:${String(minute).padStart(2, "0")} ${period}`;
}

export function getIstClockParts(now: Date = new Date()): {
  year: number;
  month: number;
  day: number;
  minutesOfDay: number;
} {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: STORE_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(now);

  const year = Number(parts.find((p) => p.type === "year")?.value ?? "1970");
  const month = Number(parts.find((p) => p.type === "month")?.value ?? "1");
  const day = Number(parts.find((p) => p.type === "day")?.value ?? "1");
  const hour = Number(parts.find((p) => p.type === "hour")?.value ?? "0") % 24;
  const minute = Number(parts.find((p) => p.type === "minute")?.value ?? "0") % 60;

  return {
    year,
    month,
    day,
    minutesOfDay: hour * 60 + minute,
  };
}

export function istDateTimeToUtc(
  year: number,
  month: number,
  day: number,
  minutesOfDay: number,
): Date {
  const hour = Math.floor(minutesOfDay / 60);
  const minute = minutesOfDay % 60;
  return new Date(Date.UTC(year, month - 1, day, hour, minute, 0, 0) - IST_OFFSET_MINUTES * 60_000);
}

export function computeNextBoundaryUtc(targetMinutes: number, now: Date = new Date()): Date {
  const ist = getIstClockParts(now);
  const dayOffset = ist.minutesOfDay < targetMinutes ? 0 : 1;
  return istDateTimeToUtc(ist.year, ist.month, ist.day + dayOffset, targetMinutes);
}

export function evaluateScheduleWindow(
  openingTime: string,
  closingTime: string,
  now: Date = new Date(),
): {
  configured: boolean;
  openMinutes: number | null;
  closeMinutes: number | null;
  withinScheduledHours: boolean | null;
  nextOpeningAt: Date | null;
  nextClosingAt: Date | null;
  nextOpeningLabel: string | null;
  nextClosingLabel: string | null;
} {
  if (!openingTime.trim() || !closingTime.trim()) {
    return {
      configured: false,
      openMinutes: null,
      closeMinutes: null,
      withinScheduledHours: null,
      nextOpeningAt: null,
      nextClosingAt: null,
      nextOpeningLabel: null,
      nextClosingLabel: null,
    };
  }

  const openMinutes = parseScheduleTimeMinutes(openingTime);
  const closeMinutes = parseScheduleTimeMinutes(closingTime);
  if (openMinutes === null || closeMinutes === null || openMinutes === closeMinutes) {
    return {
      configured: false,
      openMinutes: null,
      closeMinutes: null,
      withinScheduledHours: null,
      nextOpeningAt: null,
      nextClosingAt: null,
      nextOpeningLabel: null,
      nextClosingLabel: null,
    };
  }

  const { minutesOfDay } = getIstClockParts(now);
  const withinScheduledHours =
    openMinutes < closeMinutes
      ? minutesOfDay >= openMinutes && minutesOfDay < closeMinutes
      : minutesOfDay >= openMinutes || minutesOfDay < closeMinutes;

  const nextOpeningAt = computeNextBoundaryUtc(openMinutes, now);
  const nextClosingAt = computeNextBoundaryUtc(closeMinutes, now);

  return {
    configured: true,
    openMinutes,
    closeMinutes,
    withinScheduledHours,
    nextOpeningAt,
    nextClosingAt,
    nextOpeningLabel: formatMinutes12h(openMinutes),
    nextClosingLabel: formatMinutes12h(closeMinutes),
  };
}

@Injectable()
export class StoreAvailabilityService {
  constructor(
    @Optional()
    @InjectModel(StoreSettings.name)
    private readonly settingsModel: Model<StoreSettingsDocument> | null,
  ) {}

  private resolvePersistedOverrideMode(doc: StoreSettingsDocument | null): StoreOverrideMode {
    if (!doc) return "AUTO";
    if (
      doc.overrideMode === "AUTO" ||
      doc.overrideMode === "FORCE_OPEN" ||
      doc.overrideMode === "FORCE_CLOSED"
    ) {
      return doc.overrideMode;
    }
    // Backward compatibility for legacy docs created before overrideMode existed
    return doc.storeOpen === false ? "FORCE_CLOSED" : "AUTO";
  }

  async evaluateAndPersistIfExpired(
    doc: StoreSettingsDocument | null,
    now: Date = new Date(),
  ): Promise<StoreAvailabilityView> {
    const businessName = doc?.businessName?.trim() || "House Of Munch";
    const openingTime = doc?.openingTime?.trim() ?? "";
    const closingTime = doc?.closingTime?.trim() ?? "";
    const schedule = evaluateScheduleWindow(openingTime, closingTime, now);

    let overrideMode = this.resolvePersistedOverrideMode(doc);
    let overrideExpiresAt = doc?.overrideExpiresAt ? new Date(doc.overrideExpiresAt) : null;

    if (
      overrideMode !== "AUTO" &&
      overrideExpiresAt &&
      !Number.isNaN(overrideExpiresAt.getTime()) &&
      now.getTime() >= overrideExpiresAt.getTime()
    ) {
      overrideMode = "AUTO";
      overrideExpiresAt = null;
      const autoOpen = schedule.withinScheduledHours ?? true;

      if (this.settingsModel && doc) {
        await this.settingsModel
          .updateOne(
            { _id: doc._id },
            {
              $set: {
                overrideMode: "AUTO",
                overrideExpiresAt: null,
                storeOpen: autoOpen,
              },
            },
          )
          .exec();
      }
    }

    let storeOpen: boolean;
    let effectiveSource: StoreAvailabilitySource;

    if (overrideMode === "FORCE_OPEN") {
      storeOpen = true;
      effectiveSource = "MANUAL_OVERRIDE";
    } else if (overrideMode === "FORCE_CLOSED") {
      storeOpen = false;
      effectiveSource = "MANUAL_OVERRIDE";
    } else {
      storeOpen = schedule.withinScheduledHours ?? true;
      effectiveSource = schedule.configured ? "SCHEDULE" : "DEFAULT";
    }

    const closedMessage = storeOpen
      ? ""
      : schedule.nextOpeningLabel
        ? `${businessName} is currently closed. We will reopen at ${schedule.nextOpeningLabel}. You can browse our menu and order when we reopen.`
        : `${businessName} is currently closed. You can browse our menu and order when we reopen.`;

    return {
      storeOpen,
      canOrder: storeOpen,
      status: storeOpen ? "OPEN" : "CLOSED",
      overrideMode,
      effectiveSource,
      manualStoreOpen:
        overrideMode === "FORCE_OPEN" ? true : overrideMode === "FORCE_CLOSED" ? false : storeOpen,
      withinScheduledHours: schedule.withinScheduledHours,
      timezone: STORE_TIMEZONE,
      businessName,
      openingTime,
      closingTime,
      nextOpeningAt: schedule.nextOpeningAt ? schedule.nextOpeningAt.toISOString() : null,
      nextClosingAt: schedule.nextClosingAt ? schedule.nextClosingAt.toISOString() : null,
      nextOpeningLabel: schedule.nextOpeningLabel,
      nextClosingLabel: schedule.nextClosingLabel,
      overrideExpiresAt: overrideExpiresAt ? overrideExpiresAt.toISOString() : null,
      closedMessage,
    };
  }

  async getAvailability(now: Date = new Date()): Promise<StoreAvailabilityView> {
    const doc = this.settingsModel
      ? await this.settingsModel.findOne({ key: DEFAULT_SETTINGS_KEY }).exec()
      : null;
    return this.evaluateAndPersistIfExpired(doc, now);
  }

  async assertStoreOpenOrThrow(now: Date = new Date()): Promise<StoreAvailabilityView> {
    const availability = await this.getAvailability(now);
    if (!availability.storeOpen) {
      throw new ServiceUnavailableException({
        statusCode: 503,
        code: "STORE_CLOSED",
        error: "STORE_CLOSED",
        message: availability.closedMessage,
        storeAvailability: availability,
      });
    }
    return availability;
  }
}
