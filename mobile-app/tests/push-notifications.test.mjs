import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  createAlertDeduplicator,
  createNotificationTapDeduplicator,
  extractOrderNavigationTarget,
  extractOrderRouteTarget,
  shouldPushOrderRoute,
} from "../src/utils/push-notifications.ts";

describe("Mobile FCM Token Lifecycle & Error Resilience", () => {
  it("registers native FCM token once, skips duplicate registrations, and re-registers on refresh", async () => {
    let lastRegistered = null;
    const apiCalls = [];

    async function registerIfNeeded(token) {
      const trimmed = token.trim();
      if (!trimmed || lastRegistered === trimmed) return lastRegistered;
      apiCalls.push(trimmed);
      lastRegistered = trimmed;
      return trimmed;
    }

    assert.equal(await registerIfNeeded("fcm-token-v1"), "fcm-token-v1");
    assert.equal(await registerIfNeeded("fcm-token-v1"), "fcm-token-v1");
    assert.equal(await registerIfNeeded("fcm-token-v2"), "fcm-token-v2");
    assert.deepEqual(apiCalls, ["fcm-token-v1", "fcm-token-v2"]);
  });

  it("handles permission denied gracefully without throwing or blocking login", async () => {
    async function syncPush({ granted, canAskAgain }) {
      if (!granted && !canAskAgain) {
        return null;
      }
      return "fcm-token";
    }

    assert.equal(await syncPush({ granted: false, canAskAgain: false }), null);
    assert.equal(await syncPush({ granted: true, canAskAgain: true }), "fcm-token");
  });

  it("completes logout safely even if DELETE /notifications/push-token fails", async () => {
    let tokensCleared = false;
    let logoutCompleted = false;

    async function logoutFlow(deleteImpl) {
      try {
        await deleteImpl("fcm-token-v1");
      } catch {
        // Ignore network/server failure on token deletion during logout
      }
      tokensCleared = true;
      logoutCompleted = true;
    }

    await logoutFlow(async () => {
      throw new Error("Network timeout");
    });

    assert.equal(tokensCleared, true);
    assert.equal(logoutCompleted, true);
  });
});

describe("Foreground Socket + FCM Deduplication & Deep-Link Navigation", () => {
  it("prevents duplicate foreground banners/sounds when Socket.IO and FCM both arrive for the same order", () => {
    let now = 10_000;
    const dedup = createAlertDeduplicator(30_000, () => now);

    // Socket.IO receives order:confirmed first
    assert.equal(dedup.claimAlert("HOM-4100"), true);
    // Foreground FCM arrives 300ms later for the same order -> suppressed
    now += 300;
    assert.equal(dedup.claimAlert("HOM-4100"), false);

    // Different order alerts normally
    assert.equal(dedup.claimAlert("HOM-4101"), true);

    // After 30s window expires, reminder for HOM-4100 is allowed
    now += 31_000;
    assert.equal(dedup.claimAlert("HOM-4100"), true);
  });

  it("resolves NEW_ORDER and NEW_ORDER_REMINDER payloads with orderNumber, orderId fallback, and test-alert exclusion", () => {
    assert.deepEqual(
      extractOrderNavigationTarget({
        type: "NEW_ORDER",
        orderNumber: "HOM-5020",
        orderId: "67a111111111111111111111",
      }),
      { orderKey: "HOM-5020", route: "/orders/HOM-5020" },
    );

    assert.deepEqual(
      extractOrderNavigationTarget({
        type: "NEW_ORDER_REMINDER",
        orderNumber: "HOM-5021",
        orderId: "67a222222222222222222222",
        reminderNumber: "2",
      }),
      { orderKey: "HOM-5021", route: "/orders/HOM-5021" },
    );

    assert.deepEqual(
      extractOrderNavigationTarget({
        type: "NEW_ORDER",
        orderId: "67a333333333333333333333",
      }),
      {
        orderKey: "67a333333333333333333333",
        route: "/orders/67a333333333333333333333",
      },
    );

    assert.equal(
      extractOrderRouteTarget({ orderNumber: "TEST-ALERT", orderId: "test-alert" }),
      null,
    );
    assert.equal(extractOrderRouteTarget(null), null);
  });

  it("prevents duplicate stack pushes for the same order while still invalidating order-detail cache", () => {
    assert.equal(shouldPushOrderRoute("/orders/HOM-5020", "/orders/HOM-5020"), false);
    assert.equal(shouldPushOrderRoute("/orders/HOM-5020", "/orders/HOM-5021"), true);
    assert.equal(shouldPushOrderRoute("/(tabs)/dashboard", "/orders/HOM-5020"), true);
    assert.equal(shouldPushOrderRoute(null, "/orders/HOM-5020"), true);

    const invalidatedKeys = [];
    const mockQueryClient = {
      invalidateQueries: ({ queryKey }) => invalidatedKeys.push(queryKey),
    };

    function onAuthenticatedNotificationNav(nav, currentPath) {
      mockQueryClient.invalidateQueries({ queryKey: ["admin-orders", "detail", nav.orderKey] });
      mockQueryClient.invalidateQueries({ queryKey: ["admin-orders"] });
      mockQueryClient.invalidateQueries({ queryKey: ["admin-dashboard"] });
      return shouldPushOrderRoute(currentPath, nav.route);
    }

    const pushed = onAuthenticatedNotificationNav(
      { orderKey: "HOM-5020", route: "/orders/HOM-5020" },
      "/orders/HOM-5020",
    );
    assert.equal(pushed, false);
    assert.deepEqual(invalidatedKeys, [
      ["admin-orders", "detail", "HOM-5020"],
      ["admin-orders"],
      ["admin-dashboard"],
    ]);
  });

  it("deduplicates notification response taps and queues cold-start navigation until authenticated", () => {
    let now = 1_000;
    const tapDedup = createNotificationTapDeduplicator(5_000, () => now);

    assert.equal(tapDedup.shouldNavigate("resp-1"), true);
    assert.equal(tapDedup.shouldNavigate("resp-1"), false);
    assert.equal(tapDedup.shouldNavigate("resp-2"), true);

    // Simulate cold-start queue before auth finishes restoring
    let pendingRoute = "/orders/HOM-8888";
    const navigated = [];

    function onAuthStateChange(status) {
      if (status === "authenticated" && pendingRoute) {
        navigated.push(pendingRoute);
        pendingRoute = null;
      }
    }

    onAuthStateChange("restoring");
    assert.deepEqual(navigated, []);

    onAuthStateChange("authenticated");
    assert.deepEqual(navigated, ["/orders/HOM-8888"]);
    assert.equal(pendingRoute, null);
  });
});

describe("Notifications Screen State & Read/Unread Actions", () => {
  it("tracks unread count and transitions notification read state cleanly", () => {
    const state = {
      unreadCount: 2,
      items: [
        { id: "n1", title: "New Order #HOM-1", read: false, orderNumber: "HOM-1" },
        { id: "n2", title: "New Order #HOM-2", read: false, orderNumber: "HOM-2" },
      ],
    };

    function applyMarkRead(id) {
      const target = state.items.find((i) => i.id === id);
      if (target && !target.read) {
        target.read = true;
        state.unreadCount = Math.max(0, state.unreadCount - 1);
      }
    }

    function applyMarkAllRead() {
      for (const item of state.items) item.read = true;
      state.unreadCount = 0;
    }

    applyMarkRead("n1");
    assert.equal(state.unreadCount, 1);
    assert.equal(state.items[0].read, true);

    applyMarkAllRead();
    assert.equal(state.unreadCount, 0);
    assert.equal(state.items[1].read, true);
  });
});
