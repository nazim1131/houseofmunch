import { BadRequestException } from "@nestjs/common";
import {
  assertSafeMediaReference,
  isObjectIdString,
  isValidMenuPrice,
  roundPrice,
  toSlug,
} from "./menu.util";

describe("menu.util", () => {
  it("normalizes slugs cleanly and rejects empty slugs", () => {
    expect(toSlug("Burger & Sandwich")).toBe("burger-and-sandwich");
    expect(toSlug("  Double Smash Melt!!  ")).toBe("double-smash-melt");
    expect(() => toSlug("!!!")).toThrow(BadRequestException);
  });

  it("validates currency prices with max 2 decimals and bounds", () => {
    expect(isValidMenuPrice(299)).toBe(true);
    expect(isValidMenuPrice(12.5)).toBe(true);
    expect(isValidMenuPrice(0)).toBe(false);
    expect(isValidMenuPrice(0, true)).toBe(true);
    expect(isValidMenuPrice(-10)).toBe(false);
    expect(isValidMenuPrice(10.125)).toBe(false);
    expect(roundPrice(12.345)).toBe(12.35);
  });

  it("allows safe asset keys, local paths, and http(s) URLs while blocking javascript: URIs", () => {
    expect(assertSafeMediaReference("smashBurger")).toBe("smashBurger");
    expect(assertSafeMediaReference("/images/products/pizza.jpg")).toBe(
      "/images/products/pizza.jpg",
    );
    expect(assertSafeMediaReference("https://res.cloudinary.com/demo/image/upload/dish.webp")).toBe(
      "https://res.cloudinary.com/demo/image/upload/dish.webp",
    );
    expect(() => assertSafeMediaReference("javascript:alert(1)")).toThrow(BadRequestException);
    expect(() => assertSafeMediaReference("//evil.example/img.png")).toThrow(BadRequestException);
  });

  it("distinguishes valid 24-hex ObjectId strings from slugs", () => {
    expect(isObjectIdString("507f1f77bcf86cd799439011")).toBe(true);
    expect(isObjectIdString("double-smash-melt")).toBe(false);
  });
});
