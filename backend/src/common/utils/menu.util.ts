import { BadRequestException } from "@nestjs/common";
import { Types } from "mongoose";

const MAX_MENU_PRICE = 100_000;

export function toSlug(input: string): string {
  const normalized = input
    .trim()
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .replace(/-{2,}/g, "-");

  if (!normalized) {
    throw new BadRequestException("Slug must contain at least one letter or digit.");
  }

  return normalized;
}

export function roundPrice(value: number): number {
  return Math.round(value * 100) / 100;
}

export function isValidMenuPrice(value: number, allowZero = false): boolean {
  if (typeof value !== "number" || !Number.isFinite(value)) return false;
  if (allowZero ? value < 0 : value <= 0) return false;
  if (value > MAX_MENU_PRICE) return false;
  return Math.abs(value * 100 - Math.round(value * 100)) <= 1e-6;
}

export function escapeRegex(raw: string): string {
  return raw.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function isObjectIdString(value: string): boolean {
  return Types.ObjectId.isValid(value) && String(new Types.ObjectId(value)) === value;
}

export function assertSafeMediaReference(raw: string, fieldName = "image"): string {
  const trimmed = raw.trim();
  if (!trimmed) return "";

  if (/^[a-zA-Z][a-zA-Z0-9_-]{0,60}$/.test(trimmed)) {
    return trimmed;
  }

  if (trimmed.startsWith("/")) {
    if (trimmed.startsWith("//") || /[\s<>'"`]/.test(trimmed)) {
      throw new BadRequestException(`Invalid relative path for ${fieldName}.`);
    }
    return trimmed;
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      throw new BadRequestException(`${fieldName} URL must use http or https protocol.`);
    }
    return trimmed;
  } catch (err) {
    if (err instanceof BadRequestException) throw err;
    throw new BadRequestException(
      `${fieldName} must be an https/http URL, local /images path, or known asset key.`,
    );
  }
}
