import type {
  AdminAnalyticsView,
  AdminPaymentsLedgerView,
  PopularItemStat,
} from "@/types/api";

export type ReportDatePreset =
  | "TODAY"
  | "YESTERDAY"
  | "LAST_7_DAYS"
  | "LAST_30_DAYS"
  | "THIS_MONTH"
  | "LAST_MONTH"
  | "CUSTOM";

export interface ReportDateRange {
  preset: ReportDatePreset;
  fromIso: string;
  toIso: string;
  fromDateIst: string;
  toDateIst: string;
  label: string;
}

export interface TrendPoint {
  label: string;
  revenue: number;
  orderCount: number;
}

const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;
const ISO_DATE_ONLY_RE = /^\d{4}-\d{2}-\d{2}$/;

function pad2(value: number): string {
  return String(value).padStart(2, "0");
}

export function getIstDateParts(nowMs = Date.now()): {
  year: number;
  month: number;
  day: number;
  dateStr: string;
} {
  const ist = new Date(nowMs + IST_OFFSET_MS);
  const year = ist.getUTCFullYear();
  const month = ist.getUTCMonth() + 1;
  const day = ist.getUTCDate();
  return {
    year,
    month,
    day,
    dateStr: `${year}-${pad2(month)}-${pad2(day)}`,
  };
}

function parseDateParts(dateStr: string): { y: number; m: number; d: number } {
  const [rawY = "1970", rawM = "1", rawD = "1"] = dateStr.trim().split("-");
  return { y: Number(rawY), m: Number(rawM), d: Number(rawD) };
}

export function istDateToUtcStartIso(dateStr: string): string {
  const { y, m, d } = parseDateParts(dateStr);
  const utcMs = Date.UTC(y, m - 1, d, 0, 0, 0, 0) - IST_OFFSET_MS;
  return new Date(utcMs).toISOString();
}

export function istDateToUtcEndIso(dateStr: string): string {
  const { y, m, d } = parseDateParts(dateStr);
  const utcMs = Date.UTC(y, m - 1, d, 23, 59, 59, 999) - IST_OFFSET_MS;
  return new Date(utcMs).toISOString();
}

function addDaysIst(dateStr: string, deltaDays: number): string {
  const { y, m, d } = parseDateParts(dateStr);
  const shifted = new Date(Date.UTC(y, m - 1, d) + deltaDays * DAY_MS);
  return `${shifted.getUTCFullYear()}-${pad2(shifted.getUTCMonth() + 1)}-${pad2(shifted.getUTCDate())}`;
}

export function isValidIsoDateOnly(value: string): boolean {
  if (!ISO_DATE_ONLY_RE.test(value.trim())) return false;
  const { y, m, d } = parseDateParts(value);
  const probe = new Date(Date.UTC(y, m - 1, d));
  return (
    probe.getUTCFullYear() === y &&
    probe.getUTCMonth() + 1 === m &&
    probe.getUTCDate() === d
  );
}

export function computeReportDateRange(
  preset: ReportDatePreset,
  custom?: { fromDate?: string; toDate?: string },
  nowMs = Date.now(),
): { range: ReportDateRange | null; error: string | null } {
  const today = getIstDateParts(nowMs);
  let fromDate = today.dateStr;
  let toDate = today.dateStr;
  let label = "Today (IST)";

  switch (preset) {
    case "TODAY":
      fromDate = today.dateStr;
      toDate = today.dateStr;
      label = `Today (${today.dateStr} IST)`;
      break;
    case "YESTERDAY": {
      const yest = addDaysIst(today.dateStr, -1);
      fromDate = yest;
      toDate = yest;
      label = `Yesterday (${yest} IST)`;
      break;
    }
    case "LAST_7_DAYS":
      fromDate = addDaysIst(today.dateStr, -6);
      toDate = today.dateStr;
      label = `Last 7 Days (${fromDate} to ${toDate})`;
      break;
    case "LAST_30_DAYS":
      fromDate = addDaysIst(today.dateStr, -29);
      toDate = today.dateStr;
      label = `Last 30 Days (${fromDate} to ${toDate})`;
      break;
    case "THIS_MONTH":
      fromDate = `${today.year}-${pad2(today.month)}-01`;
      toDate = today.dateStr;
      label = `This Month (${fromDate} to ${toDate})`;
      break;
    case "LAST_MONTH": {
      const prevMonthEndUtc = Date.UTC(today.year, today.month - 1, 0);
      const prevEnd = new Date(prevMonthEndUtc);
      const py = prevEnd.getUTCFullYear();
      const pm = prevEnd.getUTCMonth() + 1;
      const pd = prevEnd.getUTCDate();
      fromDate = `${py}-${pad2(pm)}-01`;
      toDate = `${py}-${pad2(pm)}-${pad2(pd)}`;
      label = `Last Month (${fromDate} to ${toDate})`;
      break;
    }
    case "CUSTOM": {
      const rawFrom = custom?.fromDate?.trim() ?? "";
      const rawTo = custom?.toDate?.trim() ?? "";
      if (!isValidIsoDateOnly(rawFrom) || !isValidIsoDateOnly(rawTo)) {
        return {
          range: null,
          error: "Enter valid YYYY-MM-DD start and end dates.",
        };
      }
      if (rawFrom > rawTo) {
        return {
          range: null,
          error: "Start date must be on or before end date.",
        };
      }
      fromDate = rawFrom;
      toDate = rawTo;
      label = `Custom (${fromDate} to ${toDate})`;
      break;
    }
  }

  return {
    range: {
      preset,
      fromIso: istDateToUtcStartIso(fromDate),
      toIso: istDateToUtcEndIso(toDate),
      fromDateIst: fromDate,
      toDateIst: toDate,
      label,
    },
    error: null,
  };
}

export function buildSalesTrendSeries(
  analytics: AdminAnalyticsView | undefined,
  range: ReportDateRange,
  granularity: "HOURLY" | "DAILY",
): TrendPoint[] {
  if (!analytics) return [];

  if (granularity === "HOURLY") {
    const byHour = new Map<string, { revenue: number; count: number }>();
    for (const pt of analytics.hourlySeries ?? []) {
      byHour.set(pt.hour, { revenue: pt.revenue, count: pt.paidOrderCount });
    }
    const points: TrendPoint[] = [];
    for (let h = 0; h < 24; h++) {
      const key = `${pad2(h)}:00`;
      const hit = byHour.get(key);
      points.push({
        label: key,
        revenue: hit?.revenue ?? 0,
        orderCount: hit?.count ?? 0,
      });
    }
    return points;
  }

  const byDate = new Map<string, { revenue: number; count: number }>();
  for (const pt of analytics.dailySeries ?? []) {
    byDate.set(pt.date, { revenue: pt.revenue, count: pt.paidOrderCount });
  }

  const points: TrendPoint[] = [];
  let cursor = range.fromDateIst;
  let guard = 0;
  while (cursor <= range.toDateIst && guard < 366) {
    const hit = byDate.get(cursor);
    points.push({
      label: cursor.slice(5),
      revenue: hit?.revenue ?? 0,
      orderCount: hit?.count ?? 0,
    });
    cursor = addDaysIst(cursor, 1);
    guard += 1;
  }
  return points;
}

export function paiseToInrSafe(paise?: number, rupeeFallback?: number): number | null {
  if (typeof paise === "number" && Number.isFinite(paise)) {
    return paise / 100;
  }
  if (typeof rupeeFallback === "number" && Number.isFinite(rupeeFallback)) {
    return rupeeFallback;
  }
  return null;
}

export function selectTopProductsForSort(
  analytics: AdminAnalyticsView | undefined,
  sortBy: "quantity" | "revenue",
): PopularItemStat[] {
  if (!analytics) return [];
  if (sortBy === "revenue") {
    return analytics.topProductsByRevenue ?? [];
  }
  return analytics.topProducts ?? [];
}

function escapeCsvCell(value: string | number | null | undefined): string {
  const raw = value === null || value === undefined ? "" : String(value);
  const formulaSafe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${formulaSafe.replaceAll('"', '""')}"`;
}

function formatInrPlain(amount: number | null): string {
  if (amount === null) return "N/A";
  return `₹${amount.toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function formatCsvInr(amount: number | null): string {
  return amount === null ? "N/A" : amount.toFixed(2);
}

export function buildReportCsv(input: {
  analytics: AdminAnalyticsView;
  payments?: AdminPaymentsLedgerView;
  rangeLabel: string;
  generatedAtIst: string;
}): string {
  const { analytics, rangeLabel, generatedAtIst } = input;
  const s = analytics.summary;
  const grossPayments = paiseToInrSafe(s.grossOrderValuePaise, s.grossOrderValue);
  const completedRefunds = paiseToInrSafe(s.refundedAmountPaise, s.refundedAmount);
  const pendingRefunds = paiseToInrSafe(s.refundPendingAmountPaise, s.refundPendingAmount);
  const netRetained = paiseToInrSafe(s.netCollectedPaise, s.netCollected);
  const paidSales = paiseToInrSafe(s.paidRevenuePaise, s.paidRevenue);
  const aov = paiseToInrSafe(s.averageOrderValuePaise, s.averageOrderValue);
  const byRevenue = analytics.topProductsByRevenue ?? [];

  const lines: (string | number)[][] = [
    ["House Of Munch — Business Operations Report"],
    ["Date Range (Asia/Kolkata)", rangeLabel],
    ["Generated At (IST)", generatedAtIst],
    [],
    ["Metric", "Value", "Definition"],
    ["Paid Orders Count", s.paidOrdersCount, "Non-archived orders with paymentStatus=PAID excluding cancelled/rejected"],
    ["Gross Payments Collected (INR)", formatCsvInr(grossPayments), "Total successful customer payments captured (PAID + REFUND_PENDING + REFUNDED)"],
    ["Completed Refund Amount (INR)", formatCsvInr(completedRefunds), "Total amount for orders with paymentStatus=REFUNDED"],
    ["Pending Refund Amount (INR)", formatCsvInr(pendingRefunds), "Total amount for orders with paymentStatus=REFUND_PENDING (not yet completed)"],
    ["Net Retained (INR)", formatCsvInr(netRetained), "Gross payments collected minus completed refunds only"],
    ["Active Paid Sales (INR)", formatCsvInr(paidSales), "Revenue from active/completed PAID orders excluding cancelled/rejected"],
    ["Average Order Value (INR)", formatCsvInr(aov), "Active Paid Sales divided by Paid Orders Count"],
    ["Total Orders", s.totalOrders, "All non-archived orders in selected date range"],
    ["Completed Orders", s.completedCount, "Status COMPLETED"],
    ["Ready Orders", s.readyCount, "Status READY"],
    ["Preparing Orders", s.preparingCount, "Status PREPARING"],
    ["Confirmed Orders", s.confirmedCount, "Status CONFIRMED"],
    ["Pending Acceptance", s.pendingAcceptanceCount ?? 0, "Status PENDING_ACCEPTANCE"],
    ["Pending Payment", s.pendingPaymentCount, "Status PENDING_PAYMENT"],
    ["Rejected Orders", s.rejectedCount, "Status REJECTED"],
    ["Cancelled Orders", s.cancelledCount, "Status CANCELLED"],
    ["Failed Payments", s.failedPaymentsCount, "paymentStatus=FAILED"],
    ["Pending Payments", s.pendingPaymentsCount ?? 0, "paymentStatus=PENDING"],
    ["Refund Pending Count", s.refundPendingCount, "paymentStatus=REFUND_PENDING (initiated, not yet completed)"],
    ["Refunded Orders Count", s.refundedOrdersCount, "paymentStatus=REFUNDED (completed refunds)"],
    [],
    ["Top Products by Quantity (Snapshot Pricing)", "Quantity Sold", "Sales Revenue (INR)"],
    ...analytics.topProducts.map((p) => [p.name, p.quantitySold, p.revenue.toFixed(2)]),
    [],
    ["Top Products by Revenue (Snapshot Pricing)", "Quantity Sold", "Sales Revenue (INR)"],
    ...byRevenue.map((p) => [p.name, p.quantitySold, p.revenue.toFixed(2)]),
    [],
    ["Category Performance", "Paid Orders", "Sales Revenue (INR)", "Share %"],
    ...analytics.categoryBreakdown.map((c) => [
      c.categoryName,
      c.ordersCount,
      c.revenue.toFixed(2),
      `${c.sharePercent}%`,
    ]),
  ];

  return lines.map((row) => row.map(escapeCsvCell).join(",")).join("\n");
}

function escapeHtml(text: string): string {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

export function buildReportPdfHtml(input: {
  analytics: AdminAnalyticsView;
  rangeLabel: string;
  generatedAtIst: string;
}): string {
  const { analytics, rangeLabel, generatedAtIst } = input;
  const s = analytics.summary;
  const grossPayments = paiseToInrSafe(s.grossOrderValuePaise, s.grossOrderValue);
  const completedRefunds = paiseToInrSafe(s.refundedAmountPaise, s.refundedAmount);
  const pendingRefunds = paiseToInrSafe(s.refundPendingAmountPaise, s.refundPendingAmount);
  const netRetained = paiseToInrSafe(s.netCollectedPaise, s.netCollected);
  const aov = paiseToInrSafe(s.averageOrderValuePaise, s.averageOrderValue);

  const productQtyRows =
    analytics.topProducts.length > 0
      ? analytics.topProducts
          .map(
            (p) =>
              `<tr><td>${escapeHtml(p.name)}</td><td class="num">${p.quantitySold}</td><td class="num">${escapeHtml(formatInrPlain(paiseToInrSafe(p.revenuePaise, p.revenue)))}</td></tr>`,
          )
          .join("")
      : `<tr><td colspan="3">No paid product sales in this period.</td></tr>`;

  const byRevenue = analytics.topProductsByRevenue ?? [];
  const productRevRows =
    byRevenue.length > 0
      ? byRevenue
          .map(
            (p) =>
              `<tr><td>${escapeHtml(p.name)}</td><td class="num">${p.quantitySold}</td><td class="num">${escapeHtml(formatInrPlain(paiseToInrSafe(p.revenuePaise, p.revenue)))}</td></tr>`,
          )
          .join("")
      : `<tr><td colspan="3">No paid product revenue ranking available in this period.</td></tr>`;

  const categoryRows =
    analytics.categoryBreakdown.length > 0
      ? analytics.categoryBreakdown
          .map(
            (c) =>
              `<tr><td>${escapeHtml(c.categoryName)}</td><td class="num">${c.ordersCount}</td><td class="num">${escapeHtml(formatInrPlain(c.revenue))}</td><td class="num">${c.sharePercent}%</td></tr>`,
          )
          .join("")
      : `<tr><td colspan="4">No category sales in this period.</td></tr>`;

  return `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8" />
<style>
  body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; color: #1f120c; padding: 24px; }
  h1 { color: #be1512; margin: 0 0 4px; font-size: 22px; }
  .meta { color: #6b5344; font-size: 12px; margin-bottom: 18px; }
  h2 { color: #1f120c; font-size: 15px; margin: 18px 0 8px; border-bottom: 1px solid #eadfd2; padding-bottom: 4px; }
  .grid { display: flex; flex-wrap: wrap; gap: 10px; }
  .card { border: 1px solid #eadfd2; border-radius: 8px; padding: 10px 12px; min-width: 140px; flex: 1; background: #fdf8f1; }
  .label { font-size: 11px; color: #6b5344; }
  .val { font-size: 16px; font-weight: 700; margin-top: 3px; }
  table { width: 100%; border-collapse: collapse; margin-top: 6px; font-size: 12px; }
  th, td { border: 1px solid #eadfd2; padding: 6px 8px; text-align: left; }
  th { background: #fdf8f1; }
  .num { text-align: right; }
  .note { font-size: 10px; color: #6b5344; margin-top: 14px; }
</style>
</head>
<body>
  <h1>House Of Munch — Business Operations Report</h1>
  <div class="meta">Period (Asia/Kolkata): ${escapeHtml(rangeLabel)} &bull; Generated: ${escapeHtml(generatedAtIst)}</div>

  <h2>Revenue &amp; Refund Summary</h2>
  <div class="grid">
    <div class="card"><div class="label">Gross Payments Collected</div><div class="val">${escapeHtml(formatInrPlain(grossPayments))}</div></div>
    <div class="card"><div class="label">Completed Refunds</div><div class="val">${escapeHtml(formatInrPlain(completedRefunds))}</div></div>
    <div class="card"><div class="label">Pending Refunds (${s.refundPendingCount})</div><div class="val">${escapeHtml(formatInrPlain(pendingRefunds))}</div></div>
    <div class="card"><div class="label">Net Retained</div><div class="val">${escapeHtml(formatInrPlain(netRetained))}</div></div>
    <div class="card"><div class="label">Average Order Value</div><div class="val">${escapeHtml(formatInrPlain(aov))}</div></div>
  </div>

  <h2>Order Status &amp; Payment Overview</h2>
  <table>
    <tr><th>Metric</th><th class="num">Count</th><th>Metric</th><th class="num">Count</th></tr>
    <tr><td>Total Orders</td><td class="num">${s.totalOrders}</td><td>Active Paid Orders</td><td class="num">${s.paidOrdersCount}</td></tr>
    <tr><td>Completed</td><td class="num">${s.completedCount}</td><td>Pending Payments</td><td class="num">${s.pendingPaymentsCount ?? 0}</td></tr>
    <tr><td>Preparing / Ready / Confirmed</td><td class="num">${s.preparingCount + s.readyCount + s.confirmedCount}</td><td>Failed Payments</td><td class="num">${s.failedPaymentsCount}</td></tr>
    <tr><td>Rejected</td><td class="num">${s.rejectedCount}</td><td>Refund Pending (Not Completed)</td><td class="num">${s.refundPendingCount}</td></tr>
    <tr><td>Cancelled</td><td class="num">${s.cancelledCount}</td><td>Completed Refund Orders</td><td class="num">${s.refundedOrdersCount}</td></tr>
  </table>

  <h2>Top Products by Quantity (Order Snapshots)</h2>
  <table>
    <tr><th>Product</th><th class="num">Qty Sold</th><th class="num">Revenue</th></tr>
    ${productQtyRows}
  </table>

  <h2>Top Products by Revenue (Order Snapshots)</h2>
  <table>
    <tr><th>Product</th><th class="num">Qty Sold</th><th class="num">Revenue</th></tr>
    ${productRevRows}
  </table>

  <h2>Category Breakdown</h2>
  <table>
    <tr><th>Category</th><th class="num">Orders</th><th class="num">Revenue</th><th class="num">Share</th></tr>
    ${categoryRows}
  </table>

  <div class="note">
    Definitions: Gross Payments Collected includes all non-archived orders with paymentStatus PAID, REFUND_PENDING, or REFUNDED.
    Net Retained = Gross Payments Collected minus Completed Refunds only. Pending Refunds (REFUND_PENDING) are not yet completed and remain excluded from Completed Refunds.
    Product performance uses historical order line snapshots.
  </div>
</body>
</html>`;
}
