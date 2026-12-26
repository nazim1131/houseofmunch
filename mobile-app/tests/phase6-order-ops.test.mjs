import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { createRealtimeInvalidator } from "../src/utils/realtime-events.ts";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const mobileRoot = path.resolve(__dirname, "..");

function readMobileFile(relativePath) {
  return fs.readFileSync(path.join(mobileRoot, relativePath), "utf8");
}

describe("Phase 6.2 — Complete Order Operations", () => {
  it("exposes backend-aligned cancel, manual delivery, archive, and restore APIs", () => {
    const ordersApiSource = readMobileFile("src/services/orders-api.ts");

    assert.match(ordersApiSource, /cancelOrder\(idOrNumber:\s*string,\s*reason:\s*string\)/);
    assert.match(ordersApiSource, /\/admin\/orders\/\$\{encodeURIComponent\(idOrNumber\)\}\/cancel/);
    assert.match(ordersApiSource, /updateManualDelivery\(/);
    assert.match(ordersApiSource, /\/admin\/orders\/\$\{encodeURIComponent\(idOrNumber\)\}\/delivery/);
    assert.match(ordersApiSource, /archiveOrder\(orderMongoId:\s*string\)/);
    assert.match(ordersApiSource, /apiClient\.delete<OrderArchiveResult>/);
    assert.match(ordersApiSource, /restoreOrder\(orderMongoId:\s*string\)/);
    assert.match(ordersApiSource, /\/admin\/orders\/\$\{encodeURIComponent\(orderMongoId\)\}\/restore/);
  });

  it("supports archived=true with search and pagination in History without forcing status", () => {
    const historySource = readMobileFile("app/(tabs)/history.tsx");

    assert.match(historySource, /"ARCHIVED"/);
    assert.match(historySource, /statusFilter === "ARCHIVED"\s*\?\s*\{\s*archived:\s*true\s*\}/);
    assert.match(historySource, /Restore Order/);
    assert.match(historySource, /orderMongoId:\s*order\._id\s*\|\|\s*order\.id/);

    const ordersApiSource = readMobileFile("src/services/orders-api.ts");
    assert.match(ordersApiSource, /if \(typeof params\.archived === "boolean"\) query\.archived = params\.archived;/);
    assert.match(ordersApiSource, /if \(params\.search\?\.trim\(\)\) query\.search = params\.search\.trim\(\);/);
    assert.match(ordersApiSource, /if \(typeof params\.page === "number"\) query\.page = params\.page;/);
  });

  it("invalidates order lists, dashboard, and order detail on cancel, delivery, archive, and restore", () => {
    const mutationsSource = readMobileFile("src/hooks/useOrderMutations.ts");

    for (const key of [
      "cancelOrder:",
      "updateManualDelivery:",
      "archiveOrder:",
      "restoreOrder:",
      "isCancelling:",
      "isUpdatingDelivery:",
      "isArchiving:",
      "isRestoring:",
    ]) {
      assert.ok(mutationsSource.includes(key), `Missing ${key} in useOrderMutations.ts`);
    }

    assert.match(mutationsSource, /ordersKeys\.all/);
    assert.match(mutationsSource, /dashboardKeys\.all/);
    assert.match(mutationsSource, /ordersKeys\.detail\(orderNumber\)/);
  });

  it("enforces CONFIRMED-only cancellation with required reason and prohibits cancellation during PREPARING", () => {
    const cancelModalSource = readMobileFile("src/components/orders/CancelOrderModal.tsx");
    assert.match(cancelModalSource, /Cancellation Reason \(Required\)/);
    assert.match(cancelModalSource, /if \(!trimmed\)/);

    const kitchenSource = readMobileFile("app/(tabs)/kitchen.tsx");
    assert.match(kitchenSource, /order\.status === "CONFIRMED"/);
    assert.match(kitchenSource, /setCancelTarget\(order\)/);

    const detailsSource = readMobileFile("app/orders/[orderId].tsx");
    assert.match(detailsSource, /order\.status === "CONFIRMED"/);
    assert.match(detailsSource, /setShowCancelModal\(true\)/);

    // Ensure CancelOrderModal is not triggered from PREPARING branch in kitchen.tsx or details
    const preparingKitchenBlock = kitchenSource.split('order.status === "PREPARING"')[1]?.split('order.status === "READY"')[0] ?? "";
    assert.equal(preparingKitchenBlock.includes("setCancelTarget"), false);
  });

  it("displays and edits manual delivery dispatch without claiming automatic courier booking", () => {
    const modalSource = readMobileFile("src/components/orders/ManualDeliveryModal.tsx");
    assert.match(modalSource, /does not automatically book a courier/i);
    assert.match(modalSource, /Uber/);
    assert.match(modalSource, /Rapido/);

    const detailsSource = readMobileFile("app/orders/[orderId].tsx");
    assert.match(detailsSource, /Manual Delivery Dispatch/);
    assert.match(detailsSource, /does not automatically book a rider/i);
    assert.match(detailsSource, /order\.manualDispatch(\?)?\.trackingReference/);

    const readySource = readMobileFile("app/ready.tsx");
    assert.match(readySource, /ManualDeliveryModal/);
    assert.match(readySource, /setDispatchTarget\(order\)/);

    const cardSource = readMobileFile("src/components/orders/OrderCard.tsx");
    assert.match(cardSource, /order\.manualDispatch\?\.booked/);
    assert.match(cardSource, /order\.isArchived/);
  });

  it("triggers realtime invalidation cleanly when order updates arrive", () => {
    let invalidations = 0;
    const invalidator = createRealtimeInvalidator({
      onInvalidate: () => {
        invalidations += 1;
      },
      coalesceMs: 0,
    });

    const accepted = invalidator.handleEvent("order:updated", {
      order: {
        id: "507f1f77bcf86cd799439011",
        orderNumber: "HOM-555",
        status: "CANCELLED",
        updatedAt: "2026-12-23T06:00:00.000Z",
      },
    });
    assert.equal(accepted, true);
    assert.equal(invalidations, 1);

    // Duplicate event for same order/status/timestamp is deduplicated
    const duplicate = invalidator.handleEvent("kitchen:order_updated", {
      order: {
        id: "507f1f77bcf86cd799439011",
        orderNumber: "HOM-555",
        status: "CANCELLED",
        updatedAt: "2026-12-23T06:00:00.000Z",
      },
    });
    assert.equal(duplicate, false);
    assert.equal(invalidations, 1);
  });

  it("isolates Order History query keys across COMPLETED, REJECTED, CANCELLED, and ARCHIVED tabs", () => {
    const historySource = readMobileFile("app/(tabs)/history.tsx");
    assert.match(historySource, /\{ key: "COMPLETED", label: "Completed" \}/);
    assert.match(historySource, /\{ key: "REJECTED", label: "Rejected" \}/);
    assert.match(historySource, /\{ key: "CANCELLED", label: "Cancelled" \}/);
    assert.match(historySource, /\{ key: "ARCHIVED", label: "Archived" \}/);
    assert.match(historySource, /status: statusFilter, archived: false/);

    const ordersApiSource = readMobileFile("src/services/orders-api.ts");
    assert.match(ordersApiSource, /params\?\.status \?\? "ALL"/);
    assert.match(ordersApiSource, /params\?\.archived \?\? false/);
  });
});
