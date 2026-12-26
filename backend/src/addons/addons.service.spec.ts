import { BadRequestException, NotFoundException } from "@nestjs/common";
import { Model } from "mongoose";
import { InMemoryModel } from "../../test/helpers/in-memory-auth-models";
import { CategoryDocument } from "../categories/schemas/category.schema";
import { ProductDocument } from "../products/schemas/product.schema";
import { AddOnsService } from "./addons.service";
import { AddOnGroupDocument } from "./schemas/addon-group.schema";
import { AddOnOptionDocument } from "./schemas/addon-option.schema";

describe("AddOnsService", () => {
  let categoryModel: InMemoryModel;
  let productModel: InMemoryModel;
  let groupModel: InMemoryModel;
  let optionModel: InMemoryModel;
  let service: AddOnsService;

  beforeEach(() => {
    categoryModel = new InMemoryModel(["slug", "nameNormalized"]);
    productModel = new InMemoryModel(["slug"]);
    groupModel = new InMemoryModel();
    optionModel = new InMemoryModel();

    service = new AddOnsService(
      groupModel as unknown as Model<AddOnGroupDocument>,
      optionModel as unknown as Model<AddOnOptionDocument>,
      productModel as unknown as Model<ProductDocument>,
      categoryModel as unknown as Model<CategoryDocument>,
    );
  });

  it("enforces selection bounds, option prices, and group deletion cleanup", async () => {
    const cat = await categoryModel.create({
      name: "Pizza",
      nameNormalized: "pizza",
      slug: "pizza",
      displayName: "Pizza",
      active: true,
      displayOrder: 1,
    });
    const prod = await productModel.create({
      name: "Margherita",
      slug: "margherita",
      description: "Wood-fired",
      longDescription: "Wood-fired",
      categoryId: cat._id,
      price: 299,
      available: true,
    });

    await expect(
      service.createGroup(String(prod.slug), {
        name: "Crust Size",
        required: true,
        minSelections: 0,
        maxSelections: 1,
      }),
    ).rejects.toThrow(BadRequestException);

    await expect(
      service.createGroup(String(prod.slug), {
        name: "Toppings",
        required: false,
        minSelections: 3,
        maxSelections: 2,
      }),
    ).rejects.toThrow(BadRequestException);

    const group = await service.createGroup(String(prod.slug), {
      name: "Crust Size",
      required: true,
      minSelections: 1,
      maxSelections: 1,
    });

    await expect(service.createOption(group.id, { name: "Invalid", price: -10 })).rejects.toThrow(
      BadRequestException,
    );

    const freeOpt = await service.createOption(group.id, {
      name: "Classic Crust",
      price: 0,
      available: true,
    });
    const paidOpt = await service.createOption(group.id, {
      name: "Cheese Burst",
      price: 99.5,
      available: true,
    });
    expect(freeOpt.price).toBe(0);
    expect(paidOpt.price).toBe(99.5);

    await service.deleteGroup(group.id);
    expect(groupModel.items).toHaveLength(0);
    expect(optionModel.items).toHaveLength(0);
  });

  it("hides add-ons publicly when product or category is unavailable", async () => {
    const cat = await categoryModel.create({
      name: "Rolls",
      nameNormalized: "rolls",
      slug: "rolls",
      displayName: "Rolls",
      active: false,
      displayOrder: 1,
    });
    await productModel.create({
      name: "Paneer Roll",
      slug: "paneer-roll",
      description: "Tandoori",
      longDescription: "Tandoori",
      categoryId: cat._id,
      price: 199,
      available: true,
    });

    await expect(service.listPublicForProduct("paneer-roll")).rejects.toThrow(NotFoundException);
  });
});
