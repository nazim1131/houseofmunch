import { Model } from "mongoose";
import { InMemoryModel } from "../../test/helpers/in-memory-auth-models";
import { AddOnGroupDocument } from "../addons/schemas/addon-group.schema";
import { AddOnOptionDocument } from "../addons/schemas/addon-option.schema";
import { CategoryDocument } from "../categories/schemas/category.schema";
import { ProductDocument } from "../products/schemas/product.schema";
import { CONFIRMED_CATEGORIES, INITIAL_SEED_PRODUCTS, seedMenuData } from "./seed-menu";

describe("seedMenuData safety and idempotency", () => {
  it("seeds the 6 confirmed categories and keeps draft products unpriced, unapproved, and unavailable", async () => {
    const categoryModel = new InMemoryModel(["slug", "nameNormalized"]);
    const productModel = new InMemoryModel(["slug"]);
    const groupModel = new InMemoryModel();
    const optionModel = new InMemoryModel();

    const first = await seedMenuData({
      categoryModel: categoryModel as unknown as Model<CategoryDocument>,
      productModel: productModel as unknown as Model<ProductDocument>,
      groupModel: groupModel as unknown as Model<AddOnGroupDocument>,
      optionModel: optionModel as unknown as Model<AddOnOptionDocument>,
    });

    expect(first.insertedCategories).toBe(6);
    expect(first.insertedProducts).toBe(INITIAL_SEED_PRODUCTS.length);
    expect(categoryModel.items.map((c) => c.name)).toEqual(CONFIRMED_CATEGORIES.map((c) => c.name));

    // Every seeded product & add-on option must have null price, priceApproved=false, available=false
    for (const p of productModel.items) {
      expect(p.price).toBeNull();
      expect(p.priceApproved).toBe(false);
      expect(p.available).toBe(false);
    }
    for (const opt of optionModel.items) {
      expect(opt.price).toBeNull();
      expect(opt.priceApproved).toBe(false);
      expect(opt.available).toBe(false);
    }

    // Simulate Admin approving one price and updating name/price on an existing item
    const target = productModel.items.find((p) => p.slug === "double-smash-melt")!;
    target.price = 299;
    target.priceApproved = true;
    target.available = true;
    target.name = "Custom Admin Smash Melt";

    // Re-running seed must be strictly idempotent and never overwrite existing records
    const second = await seedMenuData({
      categoryModel: categoryModel as unknown as Model<CategoryDocument>,
      productModel: productModel as unknown as Model<ProductDocument>,
      groupModel: groupModel as unknown as Model<AddOnGroupDocument>,
      optionModel: optionModel as unknown as Model<AddOnOptionDocument>,
    });

    expect(second.insertedCategories).toBe(0);
    expect(second.skippedCategories).toBe(6);
    expect(second.insertedProducts).toBe(0);
    expect(second.skippedProducts).toBe(INITIAL_SEED_PRODUCTS.length);
    expect(second.insertedAddOnGroups).toBe(0);
    expect(second.insertedAddOnOptions).toBe(0);

    expect(target.price).toBe(299);
    expect(target.priceApproved).toBe(true);
    expect(target.available).toBe(true);
    expect(target.name).toBe("Custom Admin Smash Melt");
  });
});
