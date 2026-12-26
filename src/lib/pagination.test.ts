import { describe, expect, it } from "vitest";
import { paginateItems } from "@/lib/pagination";

describe("paginateItems", () => {
  const sample = Array.from({ length: 23 }, (_, i) => `item-${i + 1}`);

  it("slices the requested page and computes record bounds", () => {
    const page1 = paginateItems(sample, 1, 10);
    expect(page1.page).toBe(1);
    expect(page1.totalPages).toBe(3);
    expect(page1.totalItems).toBe(23);
    expect(page1.startIndex).toBe(1);
    expect(page1.endIndex).toBe(10);
    expect(page1.items).toHaveLength(10);
    expect(page1.items[0]).toBe("item-1");

    const page3 = paginateItems(sample, 3, 10);
    expect(page3.page).toBe(3);
    expect(page3.startIndex).toBe(21);
    expect(page3.endIndex).toBe(23);
    expect(page3.items).toEqual(["item-21", "item-22", "item-23"]);
  });

  it("updates page count when pageSize changes and clamps out-of-range page numbers", () => {
    const resized = paginateItems(sample, 5, 5);
    expect(resized.totalPages).toBe(5);
    expect(resized.page).toBe(5);
    expect(resized.items).toEqual(["item-21", "item-22", "item-23"]);

    const clampedHigh = paginateItems(sample, 99, 10);
    expect(clampedHigh.page).toBe(3);

    const clampedLow = paginateItems(sample, 0, 10);
    expect(clampedLow.page).toBe(1);
  });

  it("handles empty datasets cleanly", () => {
    const empty = paginateItems([], 2, 10);
    expect(empty.items).toEqual([]);
    expect(empty.page).toBe(1);
    expect(empty.totalPages).toBe(1);
    expect(empty.totalItems).toBe(0);
    expect(empty.startIndex).toBe(0);
    expect(empty.endIndex).toBe(0);
  });
});
