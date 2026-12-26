import { BadRequestException } from "@nestjs/common";

const INDIAN_10_DIGIT = /^[6-9]\d{9}$/;
const INDIAN_WITH_LEADING_ZERO = /^0([6-9]\d{9})$/;
const E164_STRICT = /^\+[1-9]\d{7,14}$/;

/**
 * Normalizes phone inputs into strict E.164 format.
 * Supports 10-digit Indian mobile numbers (e.g. `98765 43210` or `09876543210` -> `+919876543210`)
 * as well as international E.164 numbers (`+<country><subscriber>`).
 */
export function normalizePhoneNumber(raw: string): string {
  const stripped = raw.replace(/[\s().-]+/g, "");
  const normalizedPrefix = stripped.startsWith("00") ? `+${stripped.slice(2)}` : stripped;

  if (INDIAN_10_DIGIT.test(normalizedPrefix)) {
    return `+91${normalizedPrefix}`;
  }

  const zeroMatch = INDIAN_WITH_LEADING_ZERO.exec(normalizedPrefix);
  if (zeroMatch?.[1]) {
    return `+91${zeroMatch[1]}`;
  }

  if (E164_STRICT.test(normalizedPrefix)) {
    return normalizedPrefix;
  }

  throw new BadRequestException("Enter a valid mobile number in E.164 or 10-digit format.");
}

export function normalizeEmail(raw: string): string {
  const email = raw.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new BadRequestException("Enter a valid email address.");
  }
  return email;
}
