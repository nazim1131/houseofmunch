import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { render } from "@testing-library/react";
import { siteContentService } from "@/services/site-content-service";
import { SITE_ORIGIN, canonicalUrl, publicHead, privateHead } from "@/lib/seo";
import { images } from "@/lib/images";
import { Icon } from "@/components/common/Icon";
import { Route as ProductRoute } from "@/routes/product.$productId";
import { Route as AdminDashboardRoute } from "@/routes/admin.dashboard";
import { Route as ManagerDashboardRoute } from "@/routes/manager.dashboard";

describe("Phase 3 SEO, icon SVGs, and asset path hygiene", () => {
  it("builds public canonical metadata and JSON-LD without fabricating unverified fields", () => {
    expect(canonicalUrl("/")).toBe(`${SITE_ORIGIN}/`);
    expect(canonicalUrl("/menu")).toBe(`${SITE_ORIGIN}/menu`);

    const homeHead = siteContentService.head("home");
    expect(homeHead.meta).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ name: "robots", content: "index, follow" }),
        expect.objectContaining({ property: "og:url", content: `${SITE_ORIGIN}/` }),
      ]),
    );
    expect("links" in homeHead && homeHead.links).toEqual([
      { rel: "canonical", href: `${SITE_ORIGIN}/` },
    ]);
    const homeScripts = "scripts" in homeHead ? homeHead.scripts : undefined;
    expect(homeScripts?.[0]?.children).toContain("House of Munch");
    expect(homeScripts?.[0]?.children).not.toContain("aggregateRating");

    const publicOnly = publicHead({ title: "Menu", description: "Fresh menu", path: "/menu" });
    expect(publicOnly.links?.[0]?.href).toBe("https://houseofmunch.in/menu");
  });

  it("marks private customer, auth, admin, and manager routes as noindex, nofollow", async () => {
    for (const key of [
      "cart",
      "checkout",
      "orderSuccess",
      "trackOrder",
      "login",
      "register",
      "otpVerification",
      "account",
      "orders",
      "orderDetails",
    ] as const) {
      const result = siteContentService.head(key);
      expect(result.meta).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ name: "robots", content: "noindex, nofollow" }),
        ]),
      );
      expect("links" in result).toBe(false);
    }

    const adminHead = await AdminDashboardRoute.options.head?.({} as never);
    const managerHead = await ManagerDashboardRoute.options.head?.({} as never);
    expect(adminHead?.meta).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ name: "robots", content: "noindex, nofollow" }),
      ]),
    );
    expect(managerHead?.meta).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ name: "robots", content: "noindex, nofollow" }),
      ]),
    );
    expect(privateHead("Private", "Desc").meta).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ name: "googlebot", content: "noindex, nofollow" }),
      ]),
    );
  });

  it("generates Product/BreadcrumbList JSON-LD for valid products and noindex for unknown products", async () => {
    const validHead = await ProductRoute.options.head?.({
      params: { productId: "double-smash-melt" },
    } as never);
    expect(validHead?.links?.[0]?.href).toBe("https://houseofmunch.in/product/double-smash-melt");
    const firstScript = (validHead as { scripts?: Array<{ children?: string }> } | undefined)
      ?.scripts?.[0];
    expect(firstScript?.children).toContain("Double Smash Melt");

    const missingHead = await ProductRoute.options.head?.({
      params: { productId: "non-existent-dish" },
    } as never);
    expect(missingHead?.meta).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ name: "robots", content: "noindex, nofollow" }),
      ]),
    );
  });

  it("provides clean local image paths with zero /__l5e/assets-v1 references", () => {
    for (const value of Object.values(images)) {
      expect(value.startsWith("/images/")).toBe(true);
      expect(value).not.toContain("__l5e");
    }
  });

  it("renders inline SVG icons for all design icon names without visible ligature text", () => {
    const names = [
      "shopping_bag",
      "arrow_forward",
      "arrow_back",
      "menu",
      "delete",
      "lock",
      "search",
      "notifications_active",
      "shield",
      "skillet",
      "restaurant",
      "verified",
    ];
    for (const name of names) {
      const { container, unmount } = render(<Icon name={name} className="text-title-lg" />);
      expect(container.querySelector("svg")).not.toBeNull();
      expect(container.textContent).toBe("");
      unmount();
    }
  });

  it("ships valid public/robots.txt and public/sitemap.xml restricted to verified public URLs", () => {
    const robots = fs.readFileSync(path.resolve("public/robots.txt"), "utf8");
    expect(robots).toContain("Disallow: /admin");
    expect(robots).toContain("Disallow: /manager");
    expect(robots).toContain("Disallow: /checkout");
    expect(robots).toContain("Sitemap: https://houseofmunch.in/sitemap.xml");

    const sitemap = fs.readFileSync(path.resolve("public/sitemap.xml"), "utf8");
    expect(sitemap).toContain("https://houseofmunch.in/");
    expect(sitemap).toContain("https://houseofmunch.in/menu");
    expect(sitemap).toContain("https://houseofmunch.in/product/double-smash-melt");
    expect(sitemap).not.toContain("/admin");
    expect(sitemap).not.toContain("/manager");
    expect(sitemap).not.toContain("/checkout");
    expect(sitemap).not.toContain("/cart");
    expect(sitemap).not.toContain("/login");
    expect(sitemap).not.toContain("/account");
  });
});
