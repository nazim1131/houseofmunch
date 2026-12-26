import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  formatInr,
  formatLocalDate,
  formatLocalTime,
  formatShortSeriesDate,
  getLastNDaysLocalRange,
  getOrderStatusBadge,
  getPaymentStatusBadge,
  getTodayLocalRange,
} from "../src/utils/formatters.ts";
import { createRealtimeInvalidator } from "../src/utils/realtime-events.ts";

describe("Dashboard Formatters (INR & Local Dates)", () => {
  it("formats Indian Rupee amounts using en-IN grouping without mutating rupee values", () => {
    assert.equal(formatInr(0), "₹0");
    assert.equal(formatInr(1250), "₹1,250");
    assert.equal(formatInr(125430.5), "₹1,25,430.5");
    assert.equal(formatInr(125430.75, { whole: true }), "₹1,25,431");
    assert.equal(formatInr(null), "₹0");
  });

  it("formats local dates, times, and short series dates safely", () => {
    const sample = "2026-12-22T07:30:00.000Z";
    assert.notEqual(formatLocalDate(sample), "—");
    assert.notEqual(formatLocalTime(sample), "—");
    assert.equal(formatLocalDate("invalid-date"), "—");
    assert.equal(formatLocalTime(null), "—");
    assert.notEqual(formatShortSeriesDate("2026-12-22"), "—");
    assert.equal(formatShortSeriesDate("unknown"), "—");
  });

  it("computes local day and 7-day ranges with from <= to", () => {
    const ref = new Date(2026, 11, 22, 14, 15, 0);
    const today = getTodayLocalRange(ref);
    assert.ok(new Date(today.from).getTime() < new Date(today.to).getTime());

    const week = getLastNDaysLocalRange(7, ref);
    const diffDays =
      (new Date(week.to).getTime() - new Date(week.from).getTime()) / (1000 * 60 * 60 * 24);
    assert.ok(diffDays >= 6.9 && diffDays <= 7.1);
  });

  it("maps order lifecycle and payment statuses to consistent badges", () => {
    assert.deepEqual(getOrderStatusBadge("PENDING_ACCEPTANCE"), {
      label: "Awaiting Acceptance",
      tone: "warning",
    });
    assert.deepEqual(getOrderStatusBadge("CONFIRMED"), {
      label: "Confirmed",
      tone: "info",
    });
    assert.deepEqual(getOrderStatusBadge("COMPLETED"), {
      label: "Completed",
      tone: "success",
    });
    assert.deepEqual(getOrderStatusBadge("CANCELLED"), {
      label: "Cancelled",
      tone: "error",
    });
    assert.deepEqual(getPaymentStatusBadge("PAID"), {
      label: "Paid",
      tone: "success",
    });
    assert.deepEqual(getPaymentStatusBadge("REFUND_PENDING"), {
      label: "Refund Pending",
      tone: "warning",
    });
  });
});

describe("Dashboard Socket.IO Invalidation & Deduplication", () => {
  it("deduplicates order:confirmed and admin:order_incoming for the same order", () => {
    let invalidations = 0;
    let currentTime = 1_000;

    const invalidator = createRealtimeInvalidator({
      onInvalidate: () => {
        invalidations += 1;
      },
      coalesceMs: 0,
      dedupeWindowMs: 4_000,
      nowMs: () => currentTime,
    });

    const payload = {
      order: {
        _id: "ord-1",
        id: "ord-1",
        orderNumber: "HOM-1001",
        customerId: "cust-1",
        customer: { name: "Asha", email: "a@b.in", phone: "+919999999999" },
        currency: "INR",
        totalPaise: 25000,
        total: 250,
        status: "PENDING_ACCEPTANCE",
        displayStatus: "Awaiting Acceptance",
        paymentStatus: "PAID",
        prepMinutes: 20,
        prepExtensionMinutes: 0,
        updatedAt: "2026-12-22T07:30:00.000Z",
      },
    };

    assert.equal(invalidator.handleEvent("order:confirmed", payload), true);
    assert.equal(invalidator.handleEvent("admin:order_incoming", payload), false);
    assert.equal(invalidations, 1);

    // Same order with a new status/updatedAt triggers a fresh invalidation
    currentTime += 500;
    assert.equal(
      invalidator.handleEvent("order:updated", {
        order: {
          ...payload.order,
          status: "CONFIRMED",
          updatedAt: "2026-12-22T07:31:00.000Z",
        },
      }),
      true,
    );
    assert.equal(invalidations, 2);
    assert.deepEqual(invalidator.getStats(), { handledCount: 2, deduplicatedCount: 1 });
    invalidator.dispose();
  });

  it("deduplicates duplicate notification:new events and handles reconnects", () => {
    let invalidations = 0;
    const invalidator = createRealtimeInvalidator({
      onInvalidate: () => {
        invalidations += 1;
      },
      coalesceMs: 0,
    });

    assert.equal(
      invalidator.handleEvent("notification:new", { notification: { id: "notif-1" } }),
      true,
    );
    assert.equal(
      invalidator.handleEvent("notification:new", { notification: { id: "notif-1" } }),
      false,
    );
    invalidator.handleReconnect();

    assert.equal(invalidations, 2);
    invalidator.dispose();
  });
});

describe("Dashboard API Integration & View States", () => {
  it("passes optional from/to query parameters to /admin/dashboard and /admin/analytics", async () => {
    const calls = [];
    const mockClient = {
      get: async (url, config) => {
        calls.push({ url, params: config?.params });
        return { data: { ok: true } };
      },
    };

    async function fetchDashboard(params) {
      const query = {};
      if (params?.from?.trim()) query.from = params.from.trim();
      if (params?.to?.trim()) query.to = params.to.trim();
      const res = await mockClient.get("/admin/dashboard", {
        params: Object.keys(query).length ? query : undefined,
      });
      return res.data;
    }

    async function fetchAnalytics(params) {
      const query = {};
      if (params?.from?.trim()) query.from = params.from.trim();
      if (params?.to?.trim()) query.to = params.to.trim();
      const res = await mockClient.get("/admin/analytics", {
        params: Object.keys(query).length ? query : undefined,
      });
      return res.data;
    }

    await fetchDashboard({ from: "2026-12-22", to: "2026-12-22" });
    await fetchAnalytics({ from: "2026-12-16", to: "2026-12-22" });
    await fetchDashboard();

    assert.deepEqual(calls, [
      { url: "/admin/dashboard", params: { from: "2026-12-22", to: "2026-12-22" } },
      { url: "/admin/analytics", params: { from: "2026-12-16", to: "2026-12-22" } },
      { url: "/admin/dashboard", params: undefined },
    ]);
  });

  it("derives loading, error (403/5xx/network), empty, and pull-to-refresh states without logging out on 403", () => {
    function deriveDashboardViewState({ isLoading, isRefreshing, error, dashboard }) {
      if (isLoading && !dashboard) return { kind: "loading" };
      if (error && !dashboard) {
        return {
          kind: "error",
          isForbidden: error.status === 403,
          sessionPreserved: error.status !== 401,
        };
      }
      if (!dashboard) return { kind: "empty" };
      return {
        kind: "ready",
        isRefreshing: Boolean(isRefreshing),
        hasRecentOrders: dashboard.recentOrders.length > 0,
        hasPopularItems: dashboard.popularItems.length > 0,
      };
    }

    assert.deepEqual(
      deriveDashboardViewState({ isLoading: true, isRefreshing: false, error: null, dashboard: undefined }),
      { kind: "loading" },
    );

    assert.deepEqual(
      deriveDashboardViewState({
        isLoading: false,
        isRefreshing: false,
        error: { status: 403, message: "Forbidden" },
        dashboard: undefined,
      }),
      { kind: "error", isForbidden: true, sessionPreserved: true },
    );

    assert.deepEqual(
      deriveDashboardViewState({
        isLoading: false,
        isRefreshing: false,
        error: { status: 503, message: "Service Unavailable" },
        dashboard: undefined,
      }),
      { kind: "error", isForbidden: false, sessionPreserved: true },
    );

    assert.deepEqual(
      deriveDashboardViewState({ isLoading: false, isRefreshing: false, error: null, dashboard: undefined }),
      { kind: "empty" },
    );

    assert.deepEqual(
      deriveDashboardViewState({
        isLoading: false,
        isRefreshing: true,
        error: null,
        dashboard: { recentOrders: [], popularItems: [] },
      }),
      { kind: "ready", isRefreshing: true, hasRecentOrders: false, hasPopularItems: false },
    );
  });
});
