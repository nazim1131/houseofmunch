const STORE_TIMEZONE = "Asia/Kolkata";
const TIME_12H_RE = /^(0?[1-9]|1[0-2]):([0-5]\d)\s?(AM|PM)$/i;
const TIME_24H_RE = /^([01]\d|2[0-3]):([0-5]\d)$/;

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

export function getMinutesInTimezone(now: Date, timeZone = STORE_TIMEZONE): number {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(now);
  const hourPart = parts.find((p) => p.type === "hour")?.value ?? "0";
  const minutePart = parts.find((p) => p.type === "minute")?.value ?? "0";
  return (Number(hourPart) % 24) * 60 + (Number(minutePart) % 60);
}

export function isWithinStoreSchedule(
  openingTime: string,
  closingTime: string,
  now: Date = new Date(),
  timeZone = STORE_TIMEZONE,
): boolean | null {
  if (!openingTime.trim() || !closingTime.trim()) {
    return null;
  }
  const openMin = parseScheduleTimeMinutes(openingTime);
  const closeMin = parseScheduleTimeMinutes(closingTime);
  if (openMin === null || closeMin === null || openMin === closeMin) {
    return null;
  }
  const currentMin = getMinutesInTimezone(now, timeZone);
  if (openMin < closeMin) {
    return currentMin >= openMin && currentMin < closeMin;
  }
  return currentMin >= openMin || currentMin < closeMin;
}

export function isStoreOpenNow(
  status: {
    storeOpen: boolean;
    manualStoreOpen?: boolean;
    openingTime: string;
    closingTime: string;
  },
  now: Date = new Date(),
): boolean {
  const manualOpen = status.manualStoreOpen ?? status.storeOpen;
  if (!manualOpen) return false;
  const scheduled = isWithinStoreSchedule(status.openingTime, status.closingTime, now);
  return scheduled ?? manualOpen;
}

export function formatKitchenAddress(fields: {
  kitchenAddress?: string;
  addressLine1?: string;
  addressLine2?: string;
  city?: string;
  state?: string;
  pinCode?: string;
  country?: string;
}): string {
  const preformatted = fields.kitchenAddress?.trim();
  if (preformatted) return preformatted;

  const line1 = fields.addressLine1?.trim() ?? "";
  const line2 = fields.addressLine2?.trim() ?? "";
  const city = fields.city?.trim() ?? "";
  const state = fields.state?.trim() ?? "";
  const pinCode = fields.pinCode?.trim() ?? "";
  const country = fields.country?.trim() || "India";

  if (!line1 && !line2 && !city && !state && !pinCode) {
    return "";
  }
  return [line1, line2, city, state, pinCode, country].filter(Boolean).join(", ");
}
