import { BadRequestException, ConflictException } from "@nestjs/common";
import { Model } from "mongoose";
import { InMemoryModel } from "../../test/helpers/in-memory-auth-models";
import { AddOnsService } from "../addons/addons.service";
import { AddOnGroupDocument } from "../addons/schemas/addon-group.schema";
import { AddOnOptionDocument } from "../addons/schemas/addon-option.schema";
import { CategoryDocument } from "../categories/schemas/category.schema";
import { ProductsService } from "./products.service";
import { ProductDocument } from "./schemas/product.schema";

describe("ProductsService", () => {
  let categoryModel: InMemoryModel;
  let productModel: InMemoryModel;
  let groupModel: InMemoryModel;
  let optionModel: InMemoryModel;
  let addOnsService: AddOnsService;
  let productsService: ProductsService;

  beforeEach(() => {
    categoryModel = new InMemoryModel(["slug", "nameNormalized"]);
    productModel = new InMemoryModel(["slug"]);
    groupModel = new InMemoryModel();
    optionModel = new InMemoryModel();

    addOnsService = new AddOnsService(
      groupModel as unknown as Model<AddOnGroupDocument>,
      optionModel as unknown as Model<AddOnOptionDocument>,
      productModel as unknown as Model<ProductDocument>,
      categoryModel as unknown as Model<CategoryDocument>,
    );

    productsService = new ProductsService(
      productModel as unknown as Model<ProductDocument>,
      categoryModel as unknown as Model<CategoryDocument>,
      addOnsService,
    );
  });

  it("validates category references, pricing, discountedPrice < price, and duplicate slugs", async () => {
    await expect(
      productsService.create({
        name: "Orphan Dish",
        categoryId: "missing-cat",
        description: "Desc",
        price: 199,
      }),
    ).rejects.toThrow(BadRequestException);

    const cat = await categoryModel.create({
      name: "Burgers",
      nameNormalized: "burgers",
      slug: "burgers",
      displayName: "Burgers",
      active: true,
      displayOrder: 1,
    });

    await expect(
      productsService.create({
        name: "Bad Discount",
        categoryId: String(cat._id),
        description: "Desc",
        price: 200,
        discountedPrice: 250,
      }),
    ).rejects.toThrow(BadRequestException);

    const created = await productsService.create({
      name: "Double Smash Melt",
      categoryId: "burgers",
      description: "Juicy smash burger",
      price: 299,
      discountedPrice: 249,
      veg: false,
      featured: true,
    });

    expect(created.slug).toBe("double-smash-melt");
    expect(created.categoryId).toBe("burgers");
    expect(created.discountedPrice).toBe(249);

    await expect(
      productsService.create({
        name: "Another Name",
        slug: "double-smash-melt",
        categoryId: "burgers",
        description: "Dup",
        price: 150,
      }),
    ).rejects.toThrow(ConflictException);
  });

  it("cleans up child add-on groups/options and pairsWith references on delete", async () => {
    const cat = await categoryModel.create({
      name: "Fries",
      nameNormalized: "fries",
      slug: "fries",
      displayName: "Fries",
      active: true,
      displayOrder: 1,
    });

    const fries = await productsService.create({
      name: "Crispy Peri Fries",
      categoryId: String(cat._id),
      description: "Crispy potatoes",
      price: 129,
      veg: true,
    });

    const burger = await productsService.create({
      name: "Crunch Burger",
      categoryId: String(cat._id),
      description: "Fried chicken burger",
      price: 249,
      veg: false,
      pairsWith: [fries.slug],
    });

    const group = await addOnsService.createGroup(fries.slug, { name: "Dips" });
    await addOnsService.createOption(group.id, { name: "Cheese Dip", price: 40 });

    await productsService.delete(fries.slug);

    expect(groupModel.items).toHaveLength(0);
    expect(optionModel.items).toHaveLength(0);

    const refreshedBurger = await productsService.getAdminByIdOrSlug(burger.slug);
    expect(refreshedBurger.pairsWith).toEqual([]);
  });

  it("persists draft Cloudinary mediaAssets on create and enforces gallery limits and safe URLs", async () => {
    const cat = await categoryModel.create({
      name: "Pizza",
      nameNormalized: "pizza",
      slug: "pizza",
      displayName: "Pizza",
      active: true,
      displayOrder: 1,
    });

    const created = await productsService.create({
      name: "Margherita Cloud",
      categoryId: String(cat._id),
      description: "Wood-fired classic pizza",
      price: 299,
      mediaAssets: [
        {
          publicId: "house-of-munch/products/pizza/primary",
          url: "https://res.cloudinary.com/demo/image/upload/v1/primary.webp",
          secureUrl:
            "https://res.cloudinary.com/demo/image/upload/f_auto,q_auto,w_1200,c_limit/primary",
          thumbnailUrl:
            "https://res.cloudinary.com/demo/image/upload/f_auto,q_auto,w_480,c_limit/primary",
          width: 1200,
          height: 900,
          bytes: 124000,
          format: "webp",
          isPrimary: true,
        },
        {
          publicId: "house-of-munch/products/pizza/gallery-1",
          url: "https://res.cloudinary.com/demo/image/upload/v1/gallery-1.webp",
          secureUrl:
            "https://res.cloudinary.com/demo/image/upload/f_auto,q_auto,w_1200,c_limit/gallery-1",
          isPrimary: false,
        },
      ],
    });

    expect(created.image).toBe(
      "https://res.cloudinary.com/demo/image/upload/f_auto,q_auto,w_1200,c_limit/primary",
    );
    expect(created.gallery).toEqual([
      "https://res.cloudinary.com/demo/image/upload/f_auto,q_auto,w_1200,c_limit/gallery-1",
    ]);
    expect(created.mediaAssets).toHaveLength(2);

    await expect(
      productsService.create({
        name: "Unsafe Blob Pizza",
        categoryId: String(cat._id),
        description: "Should fail",
        price: 199,
        mediaAssets: [
          {
            publicId: "draft/blob",
            url: "blob:http://localhost:8081/fake-blob",
            secureUrl: "blob:http://localhost:8081/fake-blob",
            isPrimary: true,
          },
        ],
      }),
    ).rejects.toThrow(BadRequestException);

    const tooManyGallery = Array.from({ length: 11 }, (_, index) => ({
      publicId: `draft/g-${index}`,
      url: `https://res.cloudinary.com/demo/image/upload/v1/g-${index}.webp`,
      secureUrl: `https://res.cloudinary.com/demo/image/upload/f_auto,q_auto,w_1200,c_limit/g-${index}`,
      isPrimary: false,
    }));

    await expect(
      productsService.create({
        name: "Too Many Gallery Images",
        categoryId: String(cat._id),
        description: "Should enforce 10 gallery cap",
        price: 199,
        mediaAssets: tooManyGallery,
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it("keeps sold-out (available=false) products visible in listPublic and getPublicByIdOrSlug while still hiding inactive categories or unapproved prices", async () => {
    const activeCat = await categoryModel.create({
      name: "Burgers",
      nameNormalized: "burgers",
      slug: "burgers",
      displayName: "Burgers",
      active: true,
      displayOrder: 1,
    });
    const inactiveCat = await categoryModel.create({
      name: "Hidden",
      nameNormalized: "hidden",
      slug: "hidden",
      displayName: "Hidden",
      active: false,
      displayOrder: 2,
    });

    const availableBurger = await productsService.create({
      name: "Classic Burger",
      categoryId: String(activeCat._id),
      description: "Juicy patty",
      price: 149,
      veg: true,
      available: true,
    });
    const soldOutBurger = await productsService.create({
      name: "Sold Out Smash",
      categoryId: String(activeCat._id),
      description: "Temporarily out of stock",
      price: 199,
      veg: false,
      available: false,
    });
    await productsService.create({
      name: "Inactive Category Item",
      categoryId: String(inactiveCat._id),
      description: "Should stay hidden",
      price: 99,
      available: true,
    });

    const publicList = await productsService.listPublic({ page: 1, limit: 20 });
    expect(publicList.items.map((p) => p.slug)).toEqual([availableBurger.slug, soldOutBurger.slug]);
    expect(publicList.items.find((p) => p.slug === soldOutBurger.slug)?.available).toBe(false);

    const publicDetail = await productsService.getPublicByIdOrSlug(soldOutBurger.slug);
    expect(publicDetail.slug).toBe(soldOutBurger.slug);
    expect(publicDetail.available).toBe(false);
    expect(publicDetail.price).toBe(199);

    // Re-enabling restores available=true
    await productsService.setAvailability(soldOutBurger.slug, true);
    const reenabled = await productsService.getPublicByIdOrSlug(soldOutBurger.slug);
    expect(reenabled.available).toBe(true);
  });
});
