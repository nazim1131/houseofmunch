import { BadRequestException } from "@nestjs/common";
import { normalizeEmail, normalizePhoneNumber } from "./phone.util";

describe("Phone & email normalization", () => {
  it("normalizes Indian 10-digit numbers with or without leading zero or formatting", () => {
    expect(normalizePhoneNumber("9876543210")).toBe("+919876543210");
    expect(normalizePhoneNumber("098765 43210")).toBe("+919876543210");
    expect(normalizePhoneNumber("+91 98765-43210")).toBe("+919876543210");
  });

  it("preserves international E.164 numbers and normalizes 00 prefixes", () => {
    expect(normalizePhoneNumber("+1 (415) 555-2671")).toBe("+14155552671");
    expect(normalizePhoneNumber("00447911123456")).toBe("+447911123456");
  });

  it("rejects malformed phone numbers and emails", () => {
    expect(() => normalizePhoneNumber("12345")).toThrow(BadRequestException);
    expect(() => normalizePhoneNumber("invalid")).toThrow(BadRequestException);
    expect(normalizeEmail("  Owner@HouseOfMunch.IN  ")).toBe("owner@houseofmunch.in");
    expect(() => normalizeEmail("not-an-email")).toThrow(BadRequestException);
  });
});
