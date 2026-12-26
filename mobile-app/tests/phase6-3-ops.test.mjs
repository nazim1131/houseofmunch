import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import {
  validatePasswordChange,
  validateProfileName,
} from "../src/utils/account-validation.ts";
import { groupProductsByCategory } from "../src/utils/product-availability.ts";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const mobileRoot = path.resolve(__dirname, "..");

function readMobileFile(relativePath) {
  return fs.readFileSync(path.join(mobileRoot, relativePath), "utf8");
}

describe("Phase 6.3 — Product Availability Management", () => {
  const categories = [
    {
      _id: "cat-1",
      id: "cat-1",
      slug: "burgers",
      name: "Burgers",
      displayName: "Burgers",
      description: "",
      image: "",
      active: true,
      displayOrder: 1,
      itemCount: 2,
    },
    {
      _id: "cat-2",
      id: "cat-2",
      slug: "drinks",
      name: "Drinks",
      displayName: "Beverages",
      description: "",
      image: "",
      active: true,
      displayOrder: 2,
      itemCount: 1,
    },
  ];

  const products = [
    {
      _id: "prod-2",
      id: "prod-2",
      slug: "cold-coffee",
      name: "Cold Coffee",
      categoryId: "drinks",
      categoryObjectId: "cat-2",
      categoryName: "Beverages",
      description: "",
      price: 129,
      priceApproved: true,
      discountedPrice: null,
      veg: true,
      image: "https://example.com/coffee.jpg",
      available: false,
      featured: false,
      displayOrder: 1,
    },
    {
      _id: "prod-1",
      id: "prod-1",
      slug: "aloo-tikki",
      name: "Aloo Tikki Burger",
      categoryId: "burgers",
      categoryObjectId: "cat-1",
      categoryName: "Burgers",
      description: "",
      price: 109,
      priceApproved: true,
      discountedPrice: null,
      veg: true,
      image: "https://example.com/burger.jpg",
      available: true,
      featured: true,
      displayOrder: 1,
    },
  ];

  it("groups products by category displayOrder and preserves available/unavailable status", () => {
    const groups = groupProductsByCategory(products, categories);
    assert.equal(groups.length, 2);
    assert.equal(groups[0].categoryName, "Burgers");
    assert.equal(groups[0].products[0].available, true);
    assert.equal(groups[1].categoryName, "Beverages");
    assert.equal(groups[1].products[0].available, false);
  });

  it("filters products by selected category and search query", () => {
    const byCat = groupProductsByCategory(products, categories, {
      categorySlugOrId: "cat-2",
    });
    assert.equal(byCat.length, 1);
    assert.equal(byCat[0].products[0].slug, "cold-coffee");

    const bySearch = groupProductsByCategory(products, categories, {
      categorySlugOrId: "ALL",
      search: "tikki",
    });
    assert.equal(bySearch.length, 1);
    assert.equal(bySearch[0].products[0].slug, "aloo-tikki");
  });

  it("uses dedicated product availability endpoint, prevents duplicate updates, and invalidates caches", () => {
    const productsApiSource = readMobileFile("src/services/products-api.ts");
    assert.match(productsApiSource, /\/admin\/categories/);
    assert.match(productsApiSource, /\/admin\/products/);
    assert.match(productsApiSource, /\/admin\/products\/\$\{encodeURIComponent\(idOrSlug\)\}\/availability/);

    const screenSource = readMobileFile("app/products.tsx");
    assert.match(screenSource, /inFlightIdsRef\.current\.has\(key\)/);
    assert.match(screenSource, /queryClient\.invalidateQueries\(\{\s*queryKey:\s*productsKeys\.all\s*\}\)/);
    assert.match(screenSource, /queryClient\.invalidateQueries\(\{\s*queryKey:\s*dashboardKeys\.all\s*\}\)/);
    assert.match(screenSource, /useFocusEffect/);
    assert.match(screenSource, /Available/);
    assert.match(screenSource, /Sold Out/);
  });
});

describe("Phase 6.3 — Owner Account Management & Security", () => {
  it("validates Owner profile name updates", () => {
    assert.equal(validateProfileName("   "), "Full name must not be empty.");
    assert.equal(validateProfileName("A".repeat(121)), "Full name must be 120 characters or fewer.");
    assert.equal(validateProfileName("Mohammad Nazim"), null);
  });

  it("enforces strong password rules matching backend ChangeStaffPasswordDto", () => {
    assert.equal(
      validatePasswordChange({
        currentPassword: "",
        newPassword: "Password1234",
        confirmPassword: "Password1234",
      }),
      "Current password is required.",
    );
    assert.equal(
      validatePasswordChange({
        currentPassword: "OldPassword1",
        newPassword: "Short1A",
        confirmPassword: "Short1A",
      }),
      "New password must be at least 12 characters long.",
    );
    assert.equal(
      validatePasswordChange({
        currentPassword: "OldPassword1",
        newPassword: "alllowercase12",
        confirmPassword: "alllowercase12",
      }),
      "New password must include uppercase, lowercase, and numeric characters.",
    );
    assert.equal(
      validatePasswordChange({
        currentPassword: "SamePassword1",
        newPassword: "SamePassword1",
        confirmPassword: "SamePassword1",
      }),
      "New password must differ from current password.",
    );
    assert.equal(
      validatePasswordChange({
        currentPassword: "OldPassword1",
        newPassword: "NewStrongPass12",
        confirmPassword: "MismatchPass12",
      }),
      "New password and confirmation do not match.",
    );
    assert.equal(
      validatePasswordChange({
        currentPassword: "OldPassword1",
        newPassword: "NewStrongPass12",
        confirmPassword: "NewStrongPass12",
      }),
      null,
    );
  });

  it("connects Owner Profile and Change Password to backend auth endpoints without logging secrets", () => {
    const accountApiSource = readMobileFile("src/services/account-api.ts");
    assert.match(accountApiSource, /apiClient\.get<OwnerSessionView>\("\/auth\/me"\)/);
    assert.match(accountApiSource, /apiClient\.patch<OwnerSessionView>\("\/auth\/me"/);
    assert.match(accountApiSource, /apiClient\.post<\{ message: string \}>\(\s*"\/auth\/staff\/password\/change"/);

    for (const file of [
      "app/owner-profile.tsx",
      "app/change-password.tsx",
      "src/services/account-api.ts",
    ]) {
      const content = readMobileFile(file);
      assert.equal(content.includes("console.log"), false, `Unexpected console.log in ${file}`);
      assert.equal(content.includes("AsyncStorage"), false, `Unexpected AsyncStorage in ${file}`);
    }

    const changePwdSource = readMobileFile("app/change-password.tsx");
    assert.match(changePwdSource, /clearSessionAfterPasswordChange/);
    assert.match(changePwdSource, /secureTextEntry/);

    const settingsSource = readMobileFile("app/(tabs)/settings.tsx");
    assert.match(settingsSource, /\/products/);
    assert.match(settingsSource, /\/owner-profile/);
    assert.match(settingsSource, /\/change-password/);
  });
});
