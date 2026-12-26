import { ConflictException, NotFoundException } from "@nestjs/common";
import { Model } from "mongoose";
import { InMemoryModel } from "../../test/helpers/in-memory-auth-models";
import { ProductDocument } from "../products/schemas/product.schema";
import { CategoriesService } from "./categories.service";
import { CategoryDocument } from "./schemas/category.schema";

describe("CategoriesService", () => {
  let categoryModel: InMemoryModel;
  let productModel: InMemoryModel;
  let service: CategoriesService;

  beforeEach(() => {
    categoryModel = new InMemoryModel(["slug", "nameNormalized"]);
    productModel = new InMemoryModel(["slug"]);
    service = new CategoriesService(
      categoryModel as unknown as Model<CategoryDocument>,
      productModel as unknown as Model<ProductDocument>,
    );
  });

  it("creates categories, rejects duplicate names/slugs, and hides inactive categories from public reads", async () => {
    const burgers = await service.create({
      name: "Burgers",
      displayName: "Gourmet Burgers",
      image: "hotCrunchBurger",
    });
    expect(burgers.slug).toBe("burgers");
    expect(burgers.active).toBe(true);

    await expect(service.create({ name: " burgers " })).rejects.toThrow(ConflictException);
    await expect(service.create({ name: "Alt Burgers", slug: "burgers" })).rejects.toThrow(
      ConflictException,
    );

    await service.setStatus(burgers.slug, false);
    expect(await service.listPublic({})).toHaveLength(0);
    await expect(service.getPublicByIdOrSlug(burgers.slug)).rejects.toThrow(NotFoundException);
    expect(await service.listAdmin({})).toHaveLength(1);
  });

  it("prevents unsafe deletion when products reference the category", async () => {
    const pizza = await service.create({ name: "Pizza" });
    await productModel.create({
      name: "Margherita",
      slug: "margherita",
      description: "Wood-fired",
      longDescription: "Wood-fired",
      categoryId: pizza._id,
      price: 299,
    });

    await expect(service.delete(pizza.slug)).rejects.toThrow(ConflictException);
    await productModel.deleteMany({ categoryId: pizza._id }).exec();
    const deleted = await service.delete(pizza.slug);
    expect(deleted.deletedId).toBe(pizza._id);
  });
});
