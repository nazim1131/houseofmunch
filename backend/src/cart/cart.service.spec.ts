import { BadRequestException, ConflictException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { Model, Types } from "mongoose";
import { InMemoryModel } from "../../test/helpers/in-memory-auth-models";
import { AddOnGroupDocument } from "../addons/schemas/addon-group.schema";
import { AddOnOptionDocument } from "../addons/schemas/addon-option.schema";
import { CategoryDocument } from "../categories/schemas/category.schema";
import { PricingService } from "../pricing/pricing.service";
import { ProductDocument } from "../products/schemas/product.schema";
import { CartService } from "./cart.service";
import { CartDocument } from "./schemas/cart.schema";

describe("CartService", () => {
  let cartModel: InMemoryModel;
  let productModel: InMemoryModel;
  let categoryModel: InMemoryModel;
  let groupModel: InMemoryModel;
  let optionModel: InMemoryModel;
  let pricingService: PricingService;
  let cartService: CartService;

  const customerId = new Types.ObjectId().toHexString();

  beforeEach(() => {
    cartModel = new InMemoryModel(["customerId"]);
    productModel = new InMemoryModel(["slug"]);
    categoryModel = new InMemoryModel(["slug", "nameNormalized"]);
    groupModel = new InMemoryModel();
    optionModel = new InMemoryModel();

    const configService = {
      get: (key: string) => {
        const map: Record<string, unknown> = {
          "pricing.taxRateBps": 500,
          "pricing.taxRatePercent": 5,
          "pricing.taxLabel": "GST",
          "pricing.taxShortLabel": "GST",
        };
        return map[key];
      },
    } as unknown as ConfigService;

    pricingService = new PricingService(configService);
    cartService = new CartService(
      cartModel as unknown as Model<CartDocument>,
      productModel as unknown as Model<ProductDocument>,
      categoryModel as unknown as Model<CategoryDocument>,
      groupModel as unknown as Model<AddOnGroupDocument>,
      optionModel as unknown as Model<AddOnOptionDocument>,
      pricingService,
    );
  });

  it("supports empty/unpriced catalogs safely and blocks adding unpriced or unavailable products", async () => {
    const emptyCart = await cartService.getCart(customerId);
    expect(emptyCart.items).toEqual([]);
    expect(emptyCart.quote.totalPaise).toBe(0);

    const cat = await categoryModel.create({
      name: "Breads",
      nameNormalized: "breads",
      slug: "breads",
      displayName: "Breads",
      active: true,
      displayOrder: 1,
    });
    const unpriced = await productModel.create({
      name: "Aloo Paratha",
      slug: "aloo-paratha",
      description: "Stuffed flatbread",
      longDescription: "Stuffed flatbread",
      categoryId: cat._id,
      price: null,
      priceApproved: false,
      available: false,
    });

    await expect(
      cartService.addItem(customerId, { productId: String(unpriced.slug), quantity: 1 }),
    ).rejects.toThrow(BadRequestException);
  });

  it("validates add-on ownership, required/max selection limits, and recalculates server-side paise totals", async () => {
    const cat = await categoryModel.create({
      name: "Pizza",
      nameNormalized: "pizza",
      slug: "pizza",
      displayName: "Pizza",
      active: true,
      displayOrder: 1,
    });
    const pizza = await productModel.create({
      name: "Margherita",
      slug: "margherita",
      description: "Wood-fired",
      longDescription: "Wood-fired",
      categoryId: cat._id,
      price: 299,
      priceApproved: true,
      available: true,
      defaultNote: "10-inch pie",
    });

    const crustGroup = await groupModel.create({
      productId: pizza._id,
      name: "Crust Type",
      required: true,
      minSelections: 1,
      maxSelections: 1,
      active: true,
      displayOrder: 1,
    });
    const handTossed = await optionModel.create({
      groupId: crustGroup._id,
      productId: pizza._id,
      name: "Hand Tossed",
      price: 0,
      priceApproved: true,
      available: true,
      displayOrder: 1,
    });
    const cheeseBurst = await optionModel.create({
      groupId: crustGroup._id,
      productId: pizza._id,
      name: "Cheese Burst",
      price: 75,
      priceApproved: true,
      available: true,
      displayOrder: 2,
    });

    // Missing required group selection rejected
    await expect(
      cartService.addItem(customerId, { productId: "margherita", addOnIds: [], quantity: 1 }),
    ).rejects.toThrow(BadRequestException);

    // Exceeding maxSelections (max=1) rejected
    await expect(
      cartService.addItem(customerId, {
        productId: "margherita",
        addOnIds: [String(handTossed._id), String(cheeseBurst._id)],
        quantity: 1,
      }),
    ).rejects.toThrow(BadRequestException);

    // Valid add-on selection calculates server totals cleanly
    const cart = await cartService.addItem(customerId, {
      productId: "margherita",
      addOnIds: [String(cheeseBurst._id)],
      quantity: 2,
    });

    expect(cart.items).toHaveLength(1);
    expect(cart.quote).toMatchObject({
      itemsSubtotalPaise: 59800,
      addOnsSubtotalPaise: 15000,
      subtotalPaise: 74800,
      taxTotalPaise: 3740,
      totalPaise: 78540,
    });

    // If product becomes unavailable later, cart flags item instead of silently deleting it
    pizza.available = false;
    const revalidated = await cartService.getCart(customerId);
    expect(revalidated.items).toHaveLength(1);
    expect(revalidated.allOrderable).toBe(false);
    expect(revalidated.items[0]?.orderable).toBe(false);
  });

  it("handles optimistic concurrency conflicts cleanly when revision mismatches", async () => {
    const cat = await categoryModel.create({
      name: "Shakes",
      nameNormalized: "shakes",
      slug: "shakes",
      displayName: "Shakes",
      active: true,
      displayOrder: 1,
    });
    await productModel.create({
      name: "Belgian Choco Shake",
      slug: "belgian-choco-shake",
      description: "Thick shake",
      longDescription: "Thick shake",
      categoryId: cat._id,
      price: 180,
      priceApproved: true,
      available: true,
    });

    jest.spyOn(cartModel, "findOneAndUpdate").mockReturnValue({
      exec: async () => null,
    } as never);

    await expect(
      cartService.addItem(customerId, { productId: "belgian-choco-shake", quantity: 1 }),
    ).rejects.toThrow(ConflictException);
  });
});
