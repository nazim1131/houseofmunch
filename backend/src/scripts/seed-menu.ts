import { Logger } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import { getModelToken } from "@nestjs/mongoose";
import { Model } from "mongoose";
import { AddOnGroup, AddOnGroupDocument } from "../addons/schemas/addon-group.schema";
import { AddOnOption, AddOnOptionDocument } from "../addons/schemas/addon-option.schema";
import { AppModule } from "../app.module";
import { Category, CategoryDocument } from "../categories/schemas/category.schema";
import { Product, ProductDocument } from "../products/schemas/product.schema";

export interface SeedCategorySpec {
  slug: string;
  legacySlugs: string[];
  name: string;
  displayName: string;
  description: string;
  image: string;
  active: boolean;
  displayOrder: number;
}

export interface SeedProductSpec {
  slug: string;
  name: string;
  categorySlug: string;
  description: string;
  shortDescription?: string;
  longDescription: string;
  veg: boolean;
  image: string;
  gallery: string[];
  defaultNote: string;
  badge?: string;
  prepMinutes: number;
  featured: boolean;
  displayOrder: number;
  pairsWith: string[];
  addOns: Array<{ name: string; shortName?: string }>;
}

export const CONFIRMED_CATEGORIES: readonly SeedCategorySpec[] = [
  {
    slug: "breads",
    legacySlugs: ["parathas"],
    name: "Breads",
    displayName: "Breads & Parathas",
    description: "Golden crisp layered flatbreads and stuffed parathas served hot.",
    image: "paratha",
    active: true,
    displayOrder: 1,
  },
  {
    slug: "pizza",
    legacySlugs: [],
    name: "Pizza",
    displayName: "Wood-fired Pizza",
    description: "48-hour fermented crusts baked fresh to order.",
    image: "margherita",
    active: true,
    displayOrder: 2,
  },
  {
    slug: "burger-and-sandwich",
    legacySlugs: ["burgers", "sandwiches"],
    name: "Burger & Sandwich",
    displayName: "Gourmet Burgers & Sandwiches",
    description: "Juicy seared smash burgers and toasted sourdough club sandwiches.",
    image: "hotCrunchBurger",
    active: true,
    displayOrder: 3,
  },
  {
    slug: "rolls",
    legacySlugs: [],
    name: "Rolls",
    displayName: "Flaky Rolls",
    description: "Flaky parathas wrapped around smoky tandoori fillings.",
    image: "paneerRoll",
    active: true,
    displayOrder: 4,
  },
  {
    slug: "snacks",
    legacySlugs: ["fries"],
    name: "Snacks",
    displayName: "Crispy Snacks & Sides",
    description: "Double-fried skin-on fries and savoury kitchen sides.",
    image: "periFries",
    active: true,
    displayOrder: 5,
  },
  {
    slug: "shakes",
    legacySlugs: [],
    name: "Shakes",
    displayName: "Thick Shakes",
    description: "Rich gelato shakes spun thick and served chilled.",
    image: "chocoShake",
    active: true,
    displayOrder: 6,
  },
];

/**
 * Product catalog metadata aligned with frontend slugs/images.
 * Placeholder prices from frontend mock files are intentionally excluded:
 * all seeded drafts start with price=null, priceApproved=false, available=false
 * until an Admin sets verified INR prices.
 */
export const INITIAL_SEED_PRODUCTS: readonly SeedProductSpec[] = [
  {
    slug: "aloo-pyaaz-stuffed-paratha",
    name: "Aloo Pyaaz Stuffed Paratha",
    categorySlug: "breads",
    description:
      "Golden crisp layered flatbread stuffed with spiced potato & onion, served with curd.",
    longDescription:
      "Golden, crisp layered flatbread stuffed with spiced potato and onion, served hot with butter and fresh curd.",
    veg: true,
    image: "paratha",
    gallery: ["paratha"],
    defaultNote: "Served with curd",
    prepMinutes: 12,
    featured: false,
    displayOrder: 1,
    pairsWith: ["belgian-choco-shake", "smoky-paneer-kathi-roll", "crispy-peri-fries"],
    addOns: [{ name: "Extra White Butter" }],
  },
  {
    slug: "charred-basil-margherita",
    name: "Charred Basil Margherita",
    categorySlug: "pizza",
    description:
      "48-hour fermented crust, San Marzano tomato sauce, fresh mozzarella, sweet basil.",
    longDescription:
      "A 48-hour fermented crust blistered in our wood-fired oven, topped with San Marzano tomato sauce, fresh mozzarella and sweet charred basil.",
    veg: true,
    image: "margherita",
    gallery: ["margherita", "pizza"],
    defaultNote: "10-inch pie",
    prepMinutes: 20,
    featured: false,
    displayOrder: 1,
    pairsWith: ["crispy-peri-fries", "belgian-choco-shake", "smoky-paneer-kathi-roll"],
    addOns: [{ name: "Extra Fresh Mozzarella" }, { name: "House Chilli Oil Drizzle" }],
  },
  {
    slug: "double-smash-melt",
    name: "Double Smash Melt",
    categorySlug: "burger-and-sandwich",
    description: "Two seared beef patties, aged cheddar, caramelized onions, house Munch sauce.",
    longDescription:
      "Two lacy-edged seared beef patties layered with aged sharp cheddar, caramelized sweet onions, dill pickles, and signature House of Munch smoky sauce on a toasted butter brioche bun.",
    veg: false,
    image: "smashBurger",
    gallery: ["smashBurger", "hotCrunchBurger", "periFries"],
    defaultNote: "Classic build",
    badge: "Best Seller",
    prepMinutes: 18,
    featured: true,
    displayOrder: 1,
    pairsWith: ["crispy-peri-fries", "belgian-choco-shake", "grilled-chicken-club"],
    addOns: [
      { name: "Extra Aged Cheddar Slice", shortName: "Cheddar" },
      { name: "Jalapeño & Crispy Shallots" },
    ],
  },
  {
    slug: "nashville-hot-crunch-burger",
    name: "Nashville Hot Crunch Burger",
    categorySlug: "burger-and-sandwich",
    description: "Buttermilk fried chicken thigh, cayenne glaze, cool dill slaw on brioche.",
    longDescription:
      "Buttermilk fried chicken thigh brushed with cayenne glaze and stacked with cool dill slaw and pickles on toasted brioche.",
    veg: false,
    image: "hotCrunchBurger",
    gallery: ["hotCrunchBurger", "smashBurger"],
    defaultNote: "Classic build",
    prepMinutes: 16,
    featured: false,
    displayOrder: 2,
    pairsWith: ["crispy-peri-fries", "belgian-choco-shake", "double-smash-melt"],
    addOns: [
      { name: "Extra Aged Cheddar Slice", shortName: "Cheddar" },
      { name: "Extra Hot Cayenne Glaze" },
    ],
  },
  {
    slug: "grilled-chicken-club",
    name: "Grilled Chicken Club",
    categorySlug: "burger-and-sandwich",
    description: "Toasted sourdough, herb-grilled chicken breast, melted provolone, garlic aioli.",
    shortDescription: "Toasted sourdough, herb chicken, provolone.",
    longDescription:
      "Thick-cut toasted sourdough stacked with herb-grilled chicken breast, melted provolone, crisp lettuce, tomato and garlic aioli.",
    veg: false,
    image: "chickenClub",
    gallery: ["chickenClub", "chickenClubAlt"],
    defaultNote: "Toasted sourdough",
    prepMinutes: 14,
    featured: false,
    displayOrder: 3,
    pairsWith: ["crispy-peri-fries", "belgian-choco-shake", "double-smash-melt"],
    addOns: [{ name: "Extra Provolone" }],
  },
  {
    slug: "smoky-paneer-kathi-roll",
    name: "Smoky Paneer Kathi Roll",
    categorySlug: "rolls",
    description:
      "Flaky paratha wrapped around charred tandoori paneer, crisp onions, mint chutney.",
    longDescription:
      "A flaky layered paratha wrapped around charred tandoori paneer, crisp onions and cooling mint chutney.",
    veg: true,
    image: "paneerRoll",
    gallery: ["paneerRoll"],
    defaultNote: "Single roll",
    prepMinutes: 12,
    featured: false,
    displayOrder: 1,
    pairsWith: ["crispy-peri-fries", "belgian-choco-shake", "aloo-pyaaz-stuffed-paratha"],
    addOns: [{ name: "Extra Tandoori Paneer" }],
  },
  {
    slug: "crispy-peri-fries",
    name: "Crispy Peri Fries",
    categorySlug: "snacks",
    description: "Double-fried skin-on potatoes tossed in smoky peri-peri spice blend.",
    shortDescription: "Double-fried skin-on potatoes in smoky peri-peri.",
    longDescription:
      "Skin-on potatoes fried twice for extra crunch, then tossed in our smoky peri-peri spice blend.",
    veg: true,
    image: "periFries",
    gallery: ["periFries"],
    defaultNote: "Regular size",
    prepMinutes: 8,
    featured: false,
    displayOrder: 1,
    pairsWith: ["double-smash-melt", "belgian-choco-shake", "grilled-chicken-club"],
    addOns: [{ name: "Warm Cheese Dip" }],
  },
  {
    slug: "belgian-choco-shake",
    name: "Belgian Choco Shake",
    categorySlug: "shakes",
    description: "Thick spun dark chocolate gelato shake topped with whipped cream.",
    shortDescription: "Thick dark chocolate gelato shake with cream.",
    longDescription:
      "Dark Belgian chocolate gelato spun thick and topped with whipped cream and chocolate shavings.",
    veg: true,
    image: "chocoShake",
    gallery: ["chocoShake"],
    defaultNote: "350ml chilled glass",
    prepMinutes: 5,
    featured: false,
    displayOrder: 1,
    pairsWith: ["double-smash-melt", "crispy-peri-fries", "grilled-chicken-club"],
    addOns: [{ name: "Brownie Crumble" }],
  },
];

export interface SeedMenuResult {
  insertedCategories: number;
  skippedCategories: number;
  insertedProducts: number;
  skippedProducts: number;
  insertedAddOnGroups: number;
  insertedAddOnOptions: number;
}

export async function seedMenuData(models: {
  categoryModel: Model<CategoryDocument>;
  productModel: Model<ProductDocument>;
  groupModel: Model<AddOnGroupDocument>;
  optionModel: Model<AddOnOptionDocument>;
}): Promise<SeedMenuResult> {
  const { categoryModel, productModel, groupModel, optionModel } = models;
  const categoryBySlug = new Map<string, CategoryDocument>();

  let insertedCategories = 0;
  let skippedCategories = 0;
  let insertedProducts = 0;
  let skippedProducts = 0;
  let insertedAddOnGroups = 0;
  let insertedAddOnOptions = 0;

  for (const cat of CONFIRMED_CATEGORIES) {
    const existing =
      (await categoryModel.findOne({ slug: cat.slug }).exec()) ??
      (await categoryModel.findOne({ nameNormalized: cat.name.trim().toLowerCase() }).exec());

    if (existing) {
      categoryBySlug.set(cat.slug, existing);
      skippedCategories += 1;
      continue;
    }

    const created = await categoryModel.create({
      slug: cat.slug,
      legacySlugs: [...cat.legacySlugs],
      name: cat.name,
      nameNormalized: cat.name.trim().toLowerCase(),
      displayName: cat.displayName,
      description: cat.description,
      image: cat.image,
      active: cat.active,
      displayOrder: cat.displayOrder,
    });
    categoryBySlug.set(cat.slug, created);
    insertedCategories += 1;
  }

  for (const prod of INITIAL_SEED_PRODUCTS) {
    const existingProduct = await productModel.findOne({ slug: prod.slug }).exec();
    if (existingProduct) {
      skippedProducts += 1;
      continue;
    }

    const category = categoryBySlug.get(prod.categorySlug);
    if (!category) continue;

    // Never insert placeholder prices as live customer-facing prices.
    const createdProduct = await productModel.create({
      name: prod.name,
      slug: prod.slug,
      description: prod.description,
      ...(prod.shortDescription ? { shortDescription: prod.shortDescription } : {}),
      longDescription: prod.longDescription,
      categoryId: category._id,
      price: null,
      priceApproved: false,
      discountedPrice: null,
      veg: prod.veg,
      image: prod.image,
      gallery: [...prod.gallery],
      defaultNote: prod.defaultNote,
      ...(prod.badge ? { badge: prod.badge } : {}),
      prepMinutes: prod.prepMinutes,
      available: false,
      featured: prod.featured,
      displayOrder: prod.displayOrder,
      pairsWith: [...prod.pairsWith],
    });
    insertedProducts += 1;

    if (prod.addOns.length > 0) {
      let group = await groupModel
        .findOne({ productId: createdProduct._id, name: "Extras & Add-Ons" })
        .exec();
      if (!group) {
        group = await groupModel.create({
          productId: createdProduct._id,
          name: "Extras & Add-Ons",
          required: false,
          minSelections: 0,
          maxSelections: prod.addOns.length,
          active: true,
          displayOrder: 1,
        });
        insertedAddOnGroups += 1;
      }

      for (let i = 0; i < prod.addOns.length; i++) {
        const opt = prod.addOns[i]!;
        const existingOpt = await optionModel
          .findOne({ groupId: group._id, name: opt.name })
          .exec();
        if (existingOpt) continue;

        await optionModel.create({
          groupId: group._id,
          productId: createdProduct._id,
          name: opt.name,
          ...(opt.shortName ? { shortName: opt.shortName } : {}),
          price: null,
          priceApproved: false,
          available: false,
          displayOrder: i + 1,
        });
        insertedAddOnOptions += 1;
      }
    }
  }

  return {
    insertedCategories,
    skippedCategories,
    insertedProducts,
    skippedProducts,
    insertedAddOnGroups,
    insertedAddOnOptions,
  };
}

/**
 * Idempotent initial menu import script.
 * Inserts missing confirmed categories & unpriced draft products only;
 * never overwrites or deletes existing records and never inserts placeholder prices.
 */
async function seedInitialMenuCli(): Promise<void> {
  const logger = new Logger("MenuSeed");
  const app = await NestFactory.createApplicationContext(AppModule.register(), {
    logger: ["error", "warn", "log"],
  });

  try {
    const categoryModel = app.get<Model<CategoryDocument> | null>(getModelToken(Category.name));
    const productModel = app.get<Model<ProductDocument> | null>(getModelToken(Product.name));
    const groupModel = app.get<Model<AddOnGroupDocument> | null>(getModelToken(AddOnGroup.name));
    const optionModel = app.get<Model<AddOnOptionDocument> | null>(getModelToken(AddOnOption.name));

    if (!categoryModel || !productModel || !groupModel || !optionModel) {
      throw new Error("MONGODB_URI must be configured before running seed:menu.");
    }

    const summary = await seedMenuData({
      categoryModel,
      productModel,
      groupModel,
      optionModel,
    });

    logger.log(
      `Idempotent menu seed complete: categories(+${summary.insertedCategories}, skipped=${summary.skippedCategories}), products(+${summary.insertedProducts}, skipped=${summary.skippedProducts}), addOnGroups(+${summary.insertedAddOnGroups}), addOnOptions(+${summary.insertedAddOnOptions}). Unpriced drafts remain unavailable until Admin sets INR prices.`,
    );
  } finally {
    await app.close();
  }
}

if (require.main === module) {
  void seedInitialMenuCli().catch((error: unknown) => {
    const message = error instanceof Error ? error.message : String(error);
    console.error(`Menu seed failed: ${message}`);
    process.exit(1);
  });
}
