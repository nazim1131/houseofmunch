import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import {
  buildReportCsv,
  buildReportPdfHtml,
  buildSalesTrendSeries,
  computeReportDateRange,
  getIstDateParts,
  paiseToInrSafe,
  selectTopProductsForSort,
} from "../src/utils/reporting.ts";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const mobileRoot = path.resolve(__dirname, "..");

function readMobileFile(relativePath) {
  return fs.readFileSync(path.join(mobileRoot, relativePath), "utf8");
}

describe("Phase 6.4 — Date Range & Asia/Kolkata Timezone Boundaries", () => {
  it("computes Today and Yesterday boundaries in Asia/Kolkata (UTC+05:30)", () => {
    // 2026-12-23T20:00:00.000Z is 2026-12-24 01:30:00 IST!
    const utcEveningMs = Date.parse("2026-12-23T20:00:00.000Z");
    const istParts = getIstDateParts(utcEveningMs);
    assert.equal(istParts.dateStr, "2026-12-24");

    const today = computeReportDateRange("TODAY", undefined, utcEveningMs);
    assert.equal(today.error, null);
    assert.equal(today.range?.fromDateIst, "2026-12-24");
    assert.equal(today.range?.toDateIst, "2026-12-24");
    assert.equal(today.range?.fromIso, "2026-12-23T18:30:00.000Z");
    assert.equal(today.range?.toIso, "2026-12-24T18:29:59.999Z");

    const yesterday = computeReportDateRange("YESTERDAY", undefined, utcEveningMs);
    assert.equal(yesterday.range?.fromDateIst, "2026-12-23");
    assert.equal(yesterday.range?.toDateIst, "2026-12-23");
  });

  it("computes Last 7 Days, Last 30 Days, This Month, Last Month, and validates Custom ranges", () => {
    const refMs = Date.parse("2026-12-15T06:00:00.000Z"); // 2026-12-15 IST

    const last7 = computeReportDateRange("LAST_7_DAYS", undefined, refMs);
    assert.equal(last7.range?.fromDateIst, "2026-12-09");
    assert.equal(last7.range?.toDateIst, "2026-12-15");

    const last30 = computeReportDateRange("LAST_30_DAYS", undefined, refMs);
    assert.equal(last30.range?.fromDateIst, "2026-11-16");
    assert.equal(last30.range?.toDateIst, "2026-12-15");

    const thisMonth = computeReportDateRange("THIS_MONTH", undefined, refMs);
    assert.equal(thisMonth.range?.fromDateIst, "2026-12-01");
    assert.equal(thisMonth.range?.toDateIst, "2026-12-15");

    const lastMonth = computeReportDateRange("LAST_MONTH", undefined, refMs);
    assert.equal(lastMonth.range?.fromDateIst, "2026-11-01");
    assert.equal(lastMonth.range?.toDateIst, "2026-11-30");

    const badCustom = computeReportDateRange("CUSTOM", {
      fromDate: "2026-12-20",
      toDate: "2026-12-10",
    });
    assert.equal(badCustom.range, null);
    assert.match(badCustom.error ?? "", /on or before/i);
  });
});

describe("Phase 6.4 — Sales Trend, Product Sorting, and CSV/PDF Export", () => {
  const sampleAnalytics = {
    range: { from: "2026-12-21T18:30:00.000Z", to: "2026-12-23T18:29:59.999Z" },
    summary: {
      totalOrders: 10,
      pendingPaymentCount: 1,
      pendingAcceptanceCount: 1,
      confirmedCount: 1,
      preparingCount: 0,
      readyCount: 0,
      completedCount: 5,
      cancelledCount: 1,
      rejectedCount: 1,
      activeKitchenCount: 2,
      currency: "INR",
      paidOrdersCount: 6,
      paidRevenuePaise: 180000,
      paidRevenue: 1800,
      grossOrderValuePaise: 210000,
      grossOrderValue: 2100,
      netCollectedPaise: 180000,
      netCollected: 1800,
      averageOrderValuePaise: 30000,
      averageOrderValue: 300,
      refundedOrdersCount: 1,
      refundedAmountPaise: 30000,
      refundedAmount: 300,
      refundPendingCount: 1,
      refundPendingAmountPaise: 45000,
      refundPendingAmount: 450,
      failedPaymentsCount: 1,
      pendingPaymentsCount: 1,
    },
    categoryBreakdown: [
      {
        categoryName: "Burgers",
        ordersCount: 4,
        revenuePaise: 120000,
        revenue: 1200,
        sharePercent: 67,
      },
    ],
    topProducts: [
      {
        productId: "p1",
        name: "Aloo Tikki Burger",
        quantitySold: 8,
        revenuePaise: 87200,
        revenue: 872,
      },
      {
        productId: "p2",
        name: "=SUM(1,1) Farmhouse Pizza",
        quantitySold: 3,
        revenuePaise: 92800,
        revenue: 928,
      },
    ],
    topProductsByRevenue: [
      {
        productId: "p3",
        name: "Party Combo Platter",
        quantitySold: 1,
        revenuePaise: 199900,
        revenue: 1999,
      },
      {
        productId: "p2",
        name: "=SUM(1,1) Farmhouse Pizza",
        quantitySold: 3,
        revenuePaise: 92800,
        revenue: 928,
      },
    ],
    dailySeries: [
      { date: "2026-12-22", paidOrderCount: 2, revenuePaise: 60000, revenue: 600 },
      { date: "2026-12-24", paidOrderCount: 4, revenuePaise: 120000, revenue: 1200 },
    ],
    hourlySeries: [
      { hour: "14:00", paidOrderCount: 2, revenuePaise: 60000, revenue: 600 },
    ],
  };

  it("fills missing dates and missing hours with 0 without fabricating data", () => {
    const range = computeReportDateRange("CUSTOM", {
      fromDate: "2026-12-22",
      toDate: "2026-12-24",
    }).range;
    const daily = buildSalesTrendSeries(sampleAnalytics, range, "DAILY");
    assert.deepEqual(daily, [
      { label: "12-22", revenue: 600, orderCount: 2 },
      { label: "12-23", revenue: 0, orderCount: 0 },
      { label: "12-24", revenue: 1200, orderCount: 4 },
    ]);

    const hourly = buildSalesTrendSeries(sampleAnalytics, range, "HOURLY");
    assert.equal(hourly.length, 24);
    assert.deepEqual(hourly[14], { label: "14:00", revenue: 600, orderCount: 2 });
    assert.deepEqual(hourly[0], { label: "00:00", revenue: 0, orderCount: 0 });
  });

  it("uses topProducts for quantity and backend topProductsByRevenue for revenue ranking", () => {
    const byQty = selectTopProductsForSort(sampleAnalytics, "quantity");
    assert.equal(byQty[0].productId, "p1");

    const byRev = selectTopProductsForSort(sampleAnalytics, "revenue");
    assert.equal(byRev[0].productId, "p3");
    assert.equal(byRev[0].name, "Party Combo Platter");

    // Handles missing optional fields safely without fabricating numbers
    assert.equal(paiseToInrSafe(undefined, undefined), null);
    assert.equal(paiseToInrSafe(45000, undefined), 450);
    assert.equal(paiseToInrSafe(0, undefined), 0);
  });

  it("generates formula-safe CSV and readable PDF HTML with pending refunds and revenue ranking", () => {
    const csv = buildReportCsv({
      analytics: sampleAnalytics,
      rangeLabel: "Last 7 Days",
      generatedAtIst: "23 Dec 2026, 5:15 pm IST",
    });
    assert.match(csv, /House Of Munch — Business Operations Report/);
    assert.match(csv, /Gross Payments Collected \(INR\)/);
    assert.match(csv, /Completed Refund Amount \(INR\)/);
    assert.match(csv, /Pending Refund Amount \(INR\)/);
    assert.match(csv, /"450\.00"/);
    assert.match(csv, /Top Products by Revenue/);
    assert.match(csv, /Party Combo Platter/);
    assert.match(csv, /"'=SUM\(1,1\) Farmhouse Pizza"/);
    assert.equal(csv.includes("password"), false);
    assert.equal(csv.includes("refreshToken"), false);

    const html = buildReportPdfHtml({
      analytics: sampleAnalytics,
      rangeLabel: "Last 7 Days",
      generatedAtIst: "23 Dec 2026, 5:15 pm IST",
    });
    assert.match(html, /House Of Munch — Business Operations Report/);
    assert.match(html, /Gross Payments Collected/);
    assert.match(html, /Pending Refunds \(1\)/);
    assert.match(html, /₹450\.00/);
    assert.match(html, /Top Products by Revenue/);
    assert.match(html, /Party Combo Platter/);

    const reportsSource = readMobileFile("app/reports.tsx");
    for (const field of [
      "grossOrderValuePaise",
      "refundedAmountPaise",
      "refundPendingAmountPaise",
      "netCollectedPaise",
      "refundPendingCount",
      "selectTopProductsForSort",
    ]) {
      assert.ok(reportsSource.includes(field), `Missing ${field} in app/reports.tsx`);
    }
  });

  it("wires Reports navigation, payments ledger API, and error/empty states cleanly", () => {
    const layoutSource = readMobileFile("app/_layout.tsx");
    assert.match(layoutSource, /name="reports"/);

    const dashboardSource = readMobileFile("app/(tabs)/dashboard.tsx");
    assert.match(dashboardSource, /router\.push\("\/reports"\)/);

    const settingsSource = readMobileFile("app/(tabs)/settings.tsx");
    assert.match(settingsSource, /router\.push\("\/reports"\)/);

    const apiSource = readMobileFile("src/services/dashboard-api.ts");
    assert.match(apiSource, /\/admin\/payments/);
    assert.match(apiSource, /\/admin\/analytics/);
  });
});
