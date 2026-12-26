import assert from "node:assert/strict";
import { describe, it } from "node:test";

/**
 * Pure verification of mobile Axios 401/403/network/5xx handling,
 * single-flight refresh mutex, and session expiration boundaries.
 */
function createMockInterceptorRuntime({ refreshImpl, onSessionExpired }) {
  let accessToken = "access-initial";
  let refreshToken = "refresh-initial";
  let refreshInFlight = null;
  let refreshCalls = 0;

  async function performSingleFlightRefresh() {
    if (refreshInFlight) {
      return { accessToken: await refreshInFlight, shouldExpire: false };
    }
    let shouldExpire = false;
    refreshInFlight = (async () => {
      if (!refreshToken) {
        shouldExpire = true;
        return null;
      }
      refreshCalls += 1;
      try {
        const res = await refreshImpl(refreshToken);
        accessToken = res.accessToken;
        refreshToken = res.refreshToken;
        return accessToken;
      } catch (err) {
        if (err && (err.status === 401 || err.status === 403)) {
          shouldExpire = true;
        }
        return null;
      }
    })();
    try {
      const next = await refreshInFlight;
      if (!next && shouldExpire) {
        accessToken = null;
        refreshToken = null;
        onSessionExpired();
      }
      return { accessToken: next, shouldExpire };
    } finally {
      refreshInFlight = null;
    }
  }

  async function requestWithInterceptor(reqHandler, retried = false) {
    const res = await reqHandler(accessToken);
    if (res.status === 200) return res;
    if (res.status === 401 && !retried) {
      const { accessToken: next } = await performSingleFlightRefresh();
      if (next) {
        return requestWithInterceptor(reqHandler, true);
      }
    }
    const err = new Error(res.message ?? `HTTP ${res.status}`);
    err.status = res.status;
    throw err;
  }

  return {
    requestWithInterceptor,
    getRefreshCalls: () => refreshCalls,
    getTokens: () => ({ accessToken, refreshToken }),
  };
}

describe("Mobile HTTP 401 / 403 / Network / 5xx Hardening", () => {
  it("coalesces concurrent HTTP 401s into exactly one refresh and retries once", async () => {
    let expired = false;
    const rt = createMockInterceptorRuntime({
      refreshImpl: async () => {
        await new Promise((r) => setTimeout(r, 20));
        return { accessToken: "access-rotated", refreshToken: "refresh-rotated" };
      },
      onSessionExpired: () => {
        expired = true;
      },
    });

    const handler = async (token) =>
      token === "access-rotated" ? { status: 200, data: "ok" } : { status: 401 };

    const [r1, r2, r3] = await Promise.all([
      rt.requestWithInterceptor(handler),
      rt.requestWithInterceptor(handler),
      rt.requestWithInterceptor(handler),
    ]);

    assert.equal(rt.getRefreshCalls(), 1);
    assert.equal(expired, false);
    assert.equal(r1.status, 200);
    assert.equal(r2.status, 200);
    assert.equal(r3.status, 200);
  });

  it("preserves session and does NOT refresh or log out on HTTP 403, network errors, or HTTP 5xx", async () => {
    let expired = false;
    const rt = createMockInterceptorRuntime({
      refreshImpl: async () => ({ accessToken: "x", refreshToken: "y" }),
      onSessionExpired: () => {
        expired = true;
      },
    });

    await assert.rejects(
      () => rt.requestWithInterceptor(async () => ({ status: 403, message: "Forbidden" })),
      (e) => e.status === 403,
    );
    await assert.rejects(
      () => rt.requestWithInterceptor(async () => ({ status: 0, message: "Network Error" })),
      (e) => e.status === 0,
    );
    await assert.rejects(
      () => rt.requestWithInterceptor(async () => ({ status: 503, message: "Server Busy" })),
      (e) => e.status === 503,
    );

    assert.equal(rt.getRefreshCalls(), 0);
    assert.equal(expired, false);
    assert.deepEqual(rt.getTokens(), {
      accessToken: "access-initial",
      refreshToken: "refresh-initial",
    });
  });

  it("logs out and clears tokens when refresh itself rejects with 401", async () => {
    let expired = false;
    const rt = createMockInterceptorRuntime({
      refreshImpl: async () => {
        const err = new Error("Invalid refresh token");
        err.status = 401;
        throw err;
      },
      onSessionExpired: () => {
        expired = true;
      },
    });

    await assert.rejects(
      () => rt.requestWithInterceptor(async () => ({ status: 401 })),
      (e) => e.status === 401,
    );

    assert.equal(rt.getRefreshCalls(), 1);
    assert.equal(expired, true);
    assert.deepEqual(rt.getTokens(), { accessToken: null, refreshToken: null });
  });
});
