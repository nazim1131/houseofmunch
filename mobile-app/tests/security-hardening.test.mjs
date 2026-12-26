import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { describe, it } from "node:test";
import { resolveMobileEnv } from "../src/config/env.ts";

const require = createRequire(import.meta.url);
const withAndroidSecurityHardening = require("../plugins/withAndroidSecurityHardening.js");

describe("Mobile Security Hardening (MED-03 & MED-05)", () => {
  it("fails closed in production when EXPO_PUBLIC_API_BASE_URL is missing", () => {
    assert.throws(
      () => resolveMobileEnv({ EXPO_PUBLIC_APP_ENV: "production" }),
      /EXPO_PUBLIC_API_BASE_URL is required in production/,
    );
  });

  it("rejects HTTP, localhost, emulator, and private LAN URLs in production", () => {
    for (const badUrl of [
      "http://api.houseofmunch.in/api/v1",
      "https://localhost:3000/api/v1",
      "https://127.0.0.1:3000/api/v1",
      "https://10.0.2.2:3000/api/v1",
      "https://192.168.29.29:3000/api/v1",
      "https://10.0.0.5:3000/api/v1",
      "https://172.16.0.10:3000/api/v1",
    ]) {
      assert.throws(
        () =>
          resolveMobileEnv({
            EXPO_PUBLIC_APP_ENV: "production",
            EXPO_PUBLIC_API_BASE_URL: badUrl,
          }),
        /Invalid production mobile configuration/,
      );
    }
  });

  it("rejects non-HTTPS socket URL in production", () => {
    assert.throws(
      () =>
        resolveMobileEnv({
          EXPO_PUBLIC_APP_ENV: "production",
          EXPO_PUBLIC_API_BASE_URL: "https://api.houseofmunch.in/api/v1",
          EXPO_PUBLIC_SOCKET_URL: "http://api.houseofmunch.in",
        }),
      /EXPO_PUBLIC_SOCKET_URL must use HTTPS/,
    );
  });

  it("accepts valid HTTPS production URLs and derives HTTPS socket origin", () => {
    const resolved = resolveMobileEnv({
      EXPO_PUBLIC_APP_ENV: "production",
      EXPO_PUBLIC_API_BASE_URL: "https://api.houseofmunch.in/api/v1/",
    });
    assert.equal(resolved.apiBaseUrl, "https://api.houseofmunch.in/api/v1");
    assert.equal(resolved.socketUrl, "https://api.houseofmunch.in");
    assert.equal(resolved.isConfigured, true);
  });

  it("preserves LAN HTTP and emulator fallback in development", () => {
    const lan = resolveMobileEnv({
      EXPO_PUBLIC_APP_ENV: "development",
      EXPO_PUBLIC_API_BASE_URL: "http://192.168.29.29:3000/api/v1",
    });
    assert.equal(lan.apiBaseUrl, "http://192.168.29.29:3000/api/v1");
    assert.equal(lan.socketUrl, "http://192.168.29.29:3000");

    const fallback = resolveMobileEnv({ EXPO_PUBLIC_APP_ENV: "development" });
    assert.equal(fallback.apiBaseUrl, "http://10.0.2.2:3000/api/v1");
    assert.equal(fallback.isConfigured, false);
  });

  it("exports Expo Android security hardening plugin", () => {
    assert.equal(typeof withAndroidSecurityHardening, "function");
  });
});
