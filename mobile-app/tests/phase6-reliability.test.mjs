import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { classifyRestoreFailure } from "../src/utils/auth-recovery.ts";

describe("Phase 6.1 — Offline Session Recovery & Auth Boundaries", () => {
  it("classifies network and 5xx failures as offline while 401/403 trigger auth boundaries", () => {
    assert.equal(classifyRestoreFailure({ isNetworkError: true, status: 0 }), "offline");
    assert.equal(classifyRestoreFailure({ status: 503 }), "offline");
    assert.equal(classifyRestoreFailure({ status: 500 }), "offline");
    assert.equal(classifyRestoreFailure({ status: 401, isUnauthorized: true }), "unauthorized");
    assert.equal(classifyRestoreFailure({ status: 403, isForbidden: true }), "forbidden");
  });

  it("preserves tokens in offline state and restores authenticated state on retry when backend recovers", async () => {
    let tokens = { access: "acc-1", refresh: "ref-1" };
    let status = "restoring";
    let reachBackend = false;

    async function restoreSession() {
      status = "restoring";
      if (!tokens.access && !tokens.refresh) {
        status = "unauthenticated";
        return;
      }
      if (!reachBackend) {
        const outcome = classifyRestoreFailure({ isNetworkError: true, status: 0 });
        if (outcome === "offline") {
          status = "offline";
          return;
        }
      }
      status = "authenticated";
    }

    await restoreSession();
    assert.equal(status, "offline");
    assert.deepEqual(tokens, { access: "acc-1", refresh: "ref-1" });

    // Backend becomes reachable -> Retry Connection succeeds
    reachBackend = true;
    await restoreSession();
    assert.equal(status, "authenticated");
  });

  it("clears tokens and returns to login when refresh token is invalid/revoked", async () => {
    let tokens = { access: "acc-expired", refresh: "ref-revoked" };
    let status = "restoring";

    async function restoreWithRevokedRefresh() {
      const getMeOutcome = classifyRestoreFailure({ status: 401, isUnauthorized: true });
      assert.equal(getMeOutcome, "unauthorized");
      const refreshOutcome = classifyRestoreFailure({ status: 401, isUnauthorized: true });
      if (refreshOutcome === "unauthorized" || refreshOutcome === "forbidden") {
        tokens = { access: null, refresh: null };
        status = "unauthenticated";
      }
    }

    await restoreWithRevokedRefresh();
    assert.equal(status, "unauthenticated");
    assert.deepEqual(tokens, { access: null, refresh: null });
  });
});

describe("Phase 6.1 — Store Open/Close & Unread Badge & Notification Diagnostics", () => {
  it("updates store status only after server confirmation and prevents duplicate toggles", async () => {
    let serverStoreOpen = true;
    let inFlight = false;
    let apiCalls = 0;

    async function toggleStore(nextOpen, shouldFail = false) {
      if (inFlight) return null;
      inFlight = true;
      apiCalls += 1;
      await new Promise((r) => setTimeout(r, 15));
      try {
        if (shouldFail) throw new Error("Server error");
        serverStoreOpen = nextOpen;
        return { storeOpen: serverStoreOpen, manualStoreOpen: serverStoreOpen };
      } finally {
        inFlight = false;
      }
    }

    const [r1, r2] = await Promise.all([toggleStore(false), toggleStore(false)]);
    assert.equal(apiCalls, 1);
    assert.deepEqual(r1, { storeOpen: false, manualStoreOpen: false });
    assert.equal(r2, null);

    await assert.rejects(() => toggleStore(true, true), /Server error/);
    assert.equal(serverStoreOpen, false);
  });

  it("formats dashboard unread notification badge for zero, normal, and >99 counts", () => {
    function formatUnreadBadge(count) {
      if (!count || count <= 0) return null;
      return count > 99 ? "99+" : String(count);
    }

    assert.equal(formatUnreadBadge(0), null);
    assert.equal(formatUnreadBadge(undefined), null);
    assert.equal(formatUnreadBadge(1), "1");
    assert.equal(formatUnreadBadge(42), "42");
    assert.equal(formatUnreadBadge(99), "99");
    assert.equal(formatUnreadBadge(150), "99+");
  });

  it("derives Android permission states and handles sendTestPush feedback", async () => {
    function derivePermission({ granted, canAskAgain }) {
      if (granted) return "granted";
      return canAskAgain ? "undetermined" : "denied";
    }

    assert.equal(derivePermission({ granted: true, canAskAgain: true }), "granted");
    assert.equal(derivePermission({ granted: false, canAskAgain: true }), "undetermined");
    assert.equal(derivePermission({ granted: false, canAskAgain: false }), "denied");

    async function runTestPush(apiImpl) {
      try {
        const res = await apiImpl();
        return res.sentCount > 0
          ? { kind: "success", count: res.sentCount }
          : { kind: "error", message: "No active token" };
      } catch (err) {
        return { kind: "error", message: err.message };
      }
    }

    assert.deepEqual(await runTestPush(async () => ({ sentCount: 1 })), {
      kind: "success",
      count: 1,
    });
    assert.deepEqual(await runTestPush(async () => ({ sentCount: 0 })), {
      kind: "error",
      message: "No active token",
    });
    assert.deepEqual(
      await runTestPush(async () => {
        throw new Error("Rate limit exceeded");
      }),
      { kind: "error", message: "Rate limit exceeded" },
    );
  });
});
