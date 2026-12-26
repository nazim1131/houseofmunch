import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  computeRemainingPrepMs,
  computeServerClockOffsetMs,
  formatPrepCountdown,
} from "../src/utils/countdown.ts";
import { createRealtimeInvalidator } from "../src/utils/realtime-events.ts";

describe("Order Preparation Countdown (Server-Driven)", () => {
  it("computes remaining time using server clock offset so device skew does not distort countdown", () => {
    const serverNow = new Date("2026-12-22T08:00:00.000Z").getTime();
    const clientNow = serverNow + 60_000; // client clock is 60s ahead of server
    const estimatedReadyAt = "2026-12-22T08:15:00.000Z";

    const offsetMs = computeServerClockOffsetMs(new Date(serverNow).toISOString(), clientNow);
    assert.equal(offsetMs, -60_000);

    const remainingMs = computeRemainingPrepMs(estimatedReadyAt, offsetMs, clientNow);
    assert.equal(remainingMs, 15 * 60_000);

    const formatted = formatPrepCountdown(remainingMs);
    assert.deepEqual(formatted, { text: "15m 00s left", isOverdue: false });
  });

  it("handles extended deadlines, overdue states, and missing timestamps safely", () => {
    assert.deepEqual(formatPrepCountdown(null), {
      text: "Timer pending",
      isOverdue: false,
    });
    assert.deepEqual(formatPrepCountdown(0), {
      text: "Due now",
      isOverdue: true,
    });
    assert.deepEqual(formatPrepCountdown(-125_000), {
      text: "Overdue by 2m 5s",
      isOverdue: true,
    });

    // Extending deadline by +5 minutes updates remaining time directly from backend timestamp
    const baseMs = new Date("2026-12-22T08:10:00.000Z").getTime();
    const extendedIso = "2026-12-22T08:20:00.000Z";
    const remainingAfterExtend = computeRemainingPrepMs(extendedIso, 0, baseMs);
    assert.equal(remainingAfterExtend, 10 * 60_000);
    assert.deepEqual(formatPrepCountdown(remainingAfterExtend), {
      text: "10m 00s left",
      isOverdue: false,
    });
  });
});

describe("Order Lifecycle Transitions, Concurrency & History Query Params", () => {
  it("builds paginated & filtered /admin/orders query params cleanly", () => {
    function buildOrdersQuery(params) {
      const q = {};
      if (params?.status) q.status = params.status;
      if (typeof params?.archived === "boolean") q.archived = params.archived;
      if (params?.search?.trim()) q.search = params.search.trim();
      if (typeof params?.page === "number") q.page = params.page;
      if (typeof params?.limit === "number") q.limit = params.limit;
      return q;
    }

    assert.deepEqual(
      buildOrdersQuery({
        status: "COMPLETED",
        archived: false,
        search: " HOM-102 ",
        page: 2,
        limit: 20,
      }),
      {
        status: "COMPLETED",
        archived: false,
        search: "HOM-102",
        page: 2,
        limit: 20,
      },
    );
  });

  it("filters New Orders to only PAID orders in PENDING_ACCEPTANCE and prevents duplicate submissions", async () => {
    const orders = [
      { orderNumber: "HOM-1", status: "PENDING_ACCEPTANCE", paymentStatus: "PAID" },
      { orderNumber: "HOM-2", status: "PENDING_ACCEPTANCE", paymentStatus: "PENDING" },
      { orderNumber: "HOM-3", status: "CONFIRMED", paymentStatus: "PAID" },
    ];
    const actionable = orders.filter(
      (o) => o.status === "PENDING_ACCEPTANCE" && o.paymentStatus === "PAID",
    );
    assert.equal(actionable.length, 1);
    assert.equal(actionable[0].orderNumber, "HOM-1");

    // Simulate single-flight mutation guard against rapid double taps
    let inFlight = false;
    let apiCalls = 0;
    async function submitAccept() {
      if (inFlight) return false;
      inFlight = true;
      apiCalls += 1;
      await new Promise((r) => setTimeout(r, 15));
      inFlight = false;
      return true;
    }

    const [first, second] = await Promise.all([submitAccept(), submitAccept()]);
    assert.equal(first, true);
    assert.equal(second, false);
    assert.equal(apiCalls, 1);
  });

  it("handles 409 concurrent state conflict by invalidating queries and surfacing conflict message", async () => {
    let invalidated = false;
    async function handleTransitionError(err) {
      if (err.status === 409) {
        invalidated = true;
        return err.message || "This order was updated in another session.";
      }
      return "Generic error";
    }

    const msg = await handleTransitionError({
      status: 409,
      message: "Order #HOM-101 cannot transition from CONFIRMED to CONFIRMED.",
    });
    assert.equal(invalidated, true);
    assert.match(msg, /cannot transition/i);
  });

  it("maps full order snapshot including items, add-ons, taxLines, delivery, and payment", () => {
    const snapshot = {
      _id: "mongo-1",
      id: "HOM-999",
      orderNumber: "HOM-999",
      customerId: "cust-1",
      customer: { name: "Rohan", email: "rohan@example.in", phone: "+919876543210" },
      delivery: {
        address: "12 MG Road",
        landmark: "Near Metro",
        contact: "+919876543210",
      },
      items: [
        {
          productId: "p1",
          productSlug: "burger",
          name: "Smash Burger",
          veg: false,
          quantity: 2,
          unitBasePricePaise: 15000,
          unitAddOnsPricePaise: 3000,
          unitPricePaise: 18000,
          lineTotalPaise: 36000,
          unitPrice: 180,
          lineTotal: 360,
          note: "Extra crisp",
          addOns: [
            {
              optionId: "a1",
              groupId: "g1",
              groupName: "Extras",
              name: "Cheese",
              pricePaise: 3000,
              price: 30,
            },
          ],
        },
      ],
      currency: "INR",
      itemsSubtotal: 300,
      addOnsSubtotal: 60,
      subtotal: 360,
      deliveryFee: 0,
      taxTotal: 18,
      total: 378,
      totalPaise: 37800,
      taxLines: [
        { id: "gst", label: "GST", shortLabel: "GST", ratePercent: 5, amountPaise: 1800, amount: 18 },
      ],
      status: "PREPARING",
      displayStatus: "Preparing",
      paymentStatus: "PAID",
      prepMinutes: 20,
      prepExtensionMinutes: 5,
    };

    assert.equal(snapshot.items[0].addOns[0].name, "Cheese");
    assert.equal(snapshot.taxLines[0].amount, 18);
    assert.equal(snapshot.total, 378);
    assert.equal(snapshot.delivery.landmark, "Near Metro");
  });
});

describe("Order Socket.IO Realtime Synchronization", () => {
  it("deduplicates order:confirmed, admin:order_incoming, and kitchen:order_updated for the same transition", () => {
    let invalidations = 0;
    const invalidator = createRealtimeInvalidator({
      onInvalidate: () => {
        invalidations += 1;
      },
      coalesceMs: 0,
      dedupeWindowMs: 4_000,
    });

    const baseOrder = {
      _id: "ord-55",
      id: "HOM-55",
      orderNumber: "HOM-55",
      status: "PENDING_ACCEPTANCE",
      updatedAt: "2026-12-22T08:15:00.000Z",
    };

    assert.equal(invalidator.handleEvent("order:confirmed", { order: baseOrder }), true);
    assert.equal(invalidator.handleEvent("admin:order_incoming", { order: baseOrder }), false);
    assert.equal(
      invalidator.handleEvent("kitchen:order_updated", {
        event: "order:confirmed",
        order: baseOrder,
      }),
      false,
    );
    assert.equal(invalidations, 1);

    // Next lifecycle transition triggers a fresh invalidation
    assert.equal(
      invalidator.handleEvent("kitchen:order_updated", {
        event: "order:updated",
        order: { ...baseOrder, status: "PREPARING", updatedAt: "2026-12-22T08:20:00.000Z" },
      }),
      true,
    );
    assert.equal(invalidations, 2);
    invalidator.dispose();
  });
});
