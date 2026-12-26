import { describe, expect, it } from "vitest";
import { clampPrepExtension, formatMoney, MAX_PREP_EXTENSION } from "./pricing";

describe("pricing rules", () => {
  it("formats money in INR with Indian grouping and clean decimals", () => {
    expect(formatMoney(99)).toBe("₹99");
    expect(formatMoney(1299)).toBe("₹1,299");
    expect(formatMoney(12500.5)).toBe("₹12,500.50");
    expect(formatMoney(13.5)).toBe("₹13.50");
    expect(formatMoney(3842)).toBe("₹3,842");
  });
});

describe("prep time extension", () => {
  it("never extends an order by more than 10 minutes in total", () => {
    expect(MAX_PREP_EXTENSION).toBe(10);
    expect(clampPrepExtension(0, 5)).toBe(5);
    expect(clampPrepExtension(5, 10)).toBe(10);
    expect(clampPrepExtension(10, 5)).toBe(10);
  });
});
