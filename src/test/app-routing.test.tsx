import { QueryClient } from "@tanstack/react-query";
import { createRouter, isRedirect, rootRouteId } from "@tanstack/react-router";
import { describe, expect, it } from "vitest";

import { AuthorizationError, requireArea } from "@/lib/route-guards";
import { authService } from "@/services/auth-service";
import { routeTree } from "@/routeTree.gen";

const makeRouter = () => createRouter({ routeTree, context: { queryClient: new QueryClient() } });
const leaf = (path: string) => makeRouter().matchRoutes(path).at(-1)?.routeId;

const getRedirectTarget = (run: () => void): string | null => {
  try {
    run();
  } catch (error) {
    if (isRedirect(error)) return error.options.to ?? null;
    throw error;
  }
  return null;
};

describe("App routing", () => {
  it("matches a page for / instead of falling back to not found", () => {
    expect(leaf("/")).not.toBe(rootRouteId);
  });

  it("opens customer pages directly by URL, including nested ones", () => {
    expect(leaf("/menu")).toBe("/menu");
    expect(leaf("/product/double-smash-melt")).toBe("/product/$productId");
    expect(leaf("/cart")).toBe("/cart");
    expect(leaf("/checkout")).toBe("/checkout");
    expect(leaf("/order-success")).toBe("/order-success");
    expect(leaf("/track-order")).toBe("/track-order");
    expect(leaf("/account")).toBe("/account");
    expect(leaf("/orders")).toBe("/orders/");
    expect(leaf("/orders/HOM-4099")).toBe("/orders/$orderId");
  });

  it("keeps admin and manager pages in their own namespaces", () => {
    expect(leaf("/admin/login")).toBe("/admin/login");
    expect(leaf("/admin/dashboard")).toBe("/admin/dashboard");
    expect(leaf("/admin/orders/HOM-4099")).toBe("/admin/orders/$orderId");
    expect(leaf("/admin/settings")).toBe("/admin/settings");
    expect(leaf("/manager/login")).toBe("/manager/login");
    expect(leaf("/manager/dashboard")).toBe("/manager/dashboard");
    expect(leaf("/manager/orders/HOM-4099")).toBe("/manager/orders/$orderId");
    expect(leaf("/manager/settings")).toBe("/manager/settings");
  });

  it("puts every admin and manager page under its area guard", () => {
    const ids = (path: string) =>
      makeRouter()
        .matchRoutes(path)
        .map((match) => match.routeId);
    expect(ids("/admin/payments")).toContain("/admin");
    expect(ids("/admin/security")).toContain("/admin");
    expect(ids("/manager/menu")).toContain("/manager");
    expect(ids("/manager/orders")).toContain("/manager");
  });
});

describe("route guards and unauthenticated access", () => {
  it("does not grant any session to unauthenticated visitors", () => {
    authService.clearLocalSession();
    expect(authService.getSession("customer")).toBeNull();
    expect(authService.getSession("admin")).toBeNull();
    expect(authService.getSession("manager")).toBeNull();
    expect(authService.canAccess("customer")).toBe(false);
    expect(authService.canAccess("admin")).toBe(false);
    expect(authService.canAccess("manager")).toBe(false);
  });

  it("rejects unauthenticated access to customer, admin, and manager private routes", () => {
    authService.clearLocalSession();
    for (const path of [
      "/account",
      "/checkout",
      "/orders",
      "/orders/HOM-4099",
      "/track-order",
      "/order-success",
    ]) {
      expect(getRedirectTarget(() => requireArea("customer", path))).toBe("/login");
    }

    for (const path of [
      "/admin",
      "/admin/dashboard",
      "/admin/orders",
      "/admin/orders/HOM-4099",
      "/admin/menu",
      "/admin/categories",
      "/admin/customers",
      "/admin/delivery",
      "/admin/payments",
      "/admin/analytics",
      "/admin/notifications",
      "/admin/settings",
      "/admin/security",
    ]) {
      expect(getRedirectTarget(() => requireArea("admin", path))).toBe("/admin/login");
    }

    for (const path of [
      "/manager",
      "/manager/dashboard",
      "/manager/orders",
      "/manager/orders/HOM-4099",
      "/manager/menu",
      "/manager/customers",
      "/manager/delivery",
      "/manager/notifications",
      "/manager/settings",
    ]) {
      expect(getRedirectTarget(() => requireArea("manager", path))).toBe("/manager/login");
    }
  });

  it("never blocks sign-in pages themselves", () => {
    expect(() => requireArea("customer", "/login")).not.toThrow();
    expect(() => requireArea("admin", "/admin/login")).not.toThrow();
    expect(() => requireArea("manager", "/manager/login")).not.toThrow();
  });

  it("throws AuthorizationError (403) when role access is forbidden", () => {
    expect(() => requireArea("admin", "/admin/dashboard", () => "forbidden")).toThrow(
      AuthorizationError,
    );
  });
});
