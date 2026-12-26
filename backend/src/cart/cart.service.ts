import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  Optional,
  ServiceUnavailableException,
} from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import { Model, Types } from "mongoose";
import { AddOnGroup, AddOnGroupDocument } from "../addons/schemas/addon-group.schema";
import { AddOnOption, AddOnOptionDocument } from "../addons/schemas/addon-option.schema";
import { Category, CategoryDocument } from "../categories/schemas/category.schema";
import { isObjectIdString } from "../common/utils/menu.util";
import {
  paiseToRupees,
  PricingService,
  rupeesToPaise,
  ServerPriceQuote,
} from "../pricing/pricing.service";
import { Product, ProductDocument } from "../products/schemas/product.schema";
import { AddCartItemDto } from "./dto/cart.dto";
import { Cart, CartDocument, CartItemRecord } from "./schemas/cart.schema";

export interface CartAddOnView {
  id: string;
  groupId: string;
  groupName: string;
  name: string;
  shortName?: string;
  pricePaise: number;
  price: number;
}

export interface CartLineView {
  lineId: string;
  productId: string;
  productSlug: string;
  name: string;
  image: string;
  veg: boolean;
  quantity: number;
  unitBasePricePaise: number;
  unitAddOnsPricePaise: number;
  unitPricePaise: number;
  lineTotalPaise: number;
  unitBasePrice: number;
  unitAddOnsPrice: number;
  unitPrice: number;
  lineTotal: number;
  note: string;
  addOnIds: string[];
  addOns: CartAddOnView[];
  orderable: boolean;
  unavailableReason?: string;
}

export interface CartView {
  customerId: string;
  items: CartLineView[];
  itemCount: number;
  allOrderable: boolean;
  quote: ServerPriceQuote;
  updatedAt?: string;
}

export interface ValidatedSelection {
  product: ProductDocument;
  category: CategoryDocument;
  selectedOptions: AddOnOptionDocument[];
  groupNamesById: Map<string, string>;
  lineId: string;
  unitBasePricePaise: number;
  unitAddOnsPricePaise: number;
  unitPricePaise: number;
  note: string;
}

const MAX_LINE_QTY = 50;
const MAX_CONCURRENCY_RETRIES = 3;

function buildLineId(productId: string, optionIds: readonly string[]): string {
  const sorted = [...optionIds].sort();
  return `${productId}:${sorted.join(",")}`;
}

@Injectable()
export class CartService {
  constructor(
    @Optional()
    @InjectModel(Cart.name)
    private readonly cartModel: Model<CartDocument> | null,
    @Optional()
    @InjectModel(Product.name)
    private readonly productModel: Model<ProductDocument> | null,
    @Optional()
    @InjectModel(Category.name)
    private readonly categoryModel: Model<CategoryDocument> | null,
    @Optional()
    @InjectModel(AddOnGroup.name)
    private readonly groupModel: Model<AddOnGroupDocument> | null,
    @Optional()
    @InjectModel(AddOnOption.name)
    private readonly optionModel: Model<AddOnOptionDocument> | null,
    private readonly pricingService: PricingService,
  ) {}

  private requireCartModel(): Model<CartDocument> {
    if (!this.cartModel) {
      throw new ServiceUnavailableException("Database is not configured.");
    }
    return this.cartModel;
  }

  private requireCatalogModels(): {
    productModel: Model<ProductDocument>;
    categoryModel: Model<CategoryDocument>;
    groupModel: Model<AddOnGroupDocument>;
    optionModel: Model<AddOnOptionDocument>;
  } {
    if (!this.productModel || !this.categoryModel || !this.groupModel || !this.optionModel) {
      throw new ServiceUnavailableException("Database is not configured.");
    }
    return {
      productModel: this.productModel,
      categoryModel: this.categoryModel,
      groupModel: this.groupModel,
      optionModel: this.optionModel,
    };
  }

  private async getOrCreateCart(customerId: string): Promise<CartDocument> {
    const model = this.requireCartModel();
    const customerObjId = new Types.ObjectId(customerId);
    const existing = await model.findOne({ customerId: customerObjId }).exec();
    if (existing) return existing;

    try {
      return await model.create({
        customerId: customerObjId,
        items: [],
        revision: 0,
      });
    } catch {
      const raced = await model.findOne({ customerId: customerObjId }).exec();
      if (raced) return raced;
      throw new ServiceUnavailableException("Unable to initialize cart.");
    }
  }

  private async mutateCartWithRetry(
    customerId: string,
    mutator: (currentItems: CartItemRecord[]) => Promise<CartItemRecord[]> | CartItemRecord[],
  ): Promise<CartView> {
    const model = this.requireCartModel();

    for (let attempt = 0; attempt < MAX_CONCURRENCY_RETRIES; attempt++) {
      const cart = await this.getOrCreateCart(customerId);
      const currentItems = (cart.items ?? []).map((item) => ({
        lineId: item.lineId,
        productId: item.productId,
        addOnOptionIds: [...(item.addOnOptionIds ?? [])],
        quantity: item.quantity,
      }));
      const nextItems = await mutator(currentItems);

      const updated = await model
        .findOneAndUpdate(
          { customerId: cart.customerId, revision: cart.revision ?? 0 },
          {
            $set: { items: nextItems },
            $inc: { revision: 1 },
          },
          { new: true },
        )
        .exec();

      if (updated) {
        return this.buildCartView(customerId, updated);
      }
    }

    throw new ConflictException("Your cart was updated concurrently. Please retry the action.");
  }

  async validateOrderableProductAndAddOns(
    productIdOrSlug: string,
    rawAddOnIds: readonly string[] = [],
  ): Promise<ValidatedSelection> {
    const { productModel, categoryModel, groupModel, optionModel } = this.requireCatalogModels();
    const trimmed = productIdOrSlug.trim();
    const product = isObjectIdString(trimmed)
      ? await productModel.findById(trimmed).exec()
      : await productModel.findOne({ slug: trimmed.toLowerCase() }).exec();

    if (!product) {
      throw new BadRequestException("Selected product does not exist.");
    }

    const category = await categoryModel.findById(product.categoryId).exec();
    if (!category || !category.active) {
      throw new BadRequestException(`Category for "${product.name}" is currently inactive.`);
    }

    if (!product.available) {
      throw new BadRequestException(`"${product.name}" is currently out of stock.`);
    }

    if (product.priceApproved === false || product.price === null || product.price <= 0) {
      throw new BadRequestException(
        `"${product.name}" does not have an approved customer price yet.`,
      );
    }

    const groups = await groupModel
      .find({ productId: product._id, active: true })
      .sort({ displayOrder: 1, name: 1 })
      .exec();
    const options = await optionModel
      .find({ productId: product._id })
      .sort({ displayOrder: 1, name: 1 })
      .exec();

    const activeGroupsById = new Map<string, AddOnGroupDocument>();
    const groupNamesById = new Map<string, string>();
    for (const g of groups) {
      activeGroupsById.set(String(g._id), g);
      groupNamesById.set(String(g._id), g.name);
    }

    const optionsById = new Map<string, AddOnOptionDocument>();
    for (const opt of options) {
      optionsById.set(String(opt._id), opt);
    }

    const uniqueAddOnIds = Array.from(new Set(rawAddOnIds.map((id) => id.trim()).filter(Boolean)));
    const selectedOptions: AddOnOptionDocument[] = [];
    const countsByGroup = new Map<string, number>();

    for (const optId of uniqueAddOnIds) {
      if (!isObjectIdString(optId)) {
        throw new BadRequestException(`Invalid add-on option ID "${optId}".`);
      }
      const option = optionsById.get(optId);
      if (!option) {
        throw new BadRequestException(
          `Add-on "${optId}" does not belong to product "${product.name}".`,
        );
      }
      const group = activeGroupsById.get(String(option.groupId));
      if (!group) {
        throw new BadRequestException(`Add-on group for "${option.name}" is inactive.`);
      }
      if (!option.available) {
        throw new BadRequestException(`Add-on "${option.name}" is currently unavailable.`);
      }
      if (option.priceApproved === false || option.price === null || option.price < 0) {
        throw new BadRequestException(
          `Add-on "${option.name}" does not have an approved price yet.`,
        );
      }
      selectedOptions.push(option);
      const gid = String(group._id);
      countsByGroup.set(gid, (countsByGroup.get(gid) ?? 0) + 1);
    }

    for (const group of groups) {
      const count = countsByGroup.get(String(group._id)) ?? 0;
      const minRequired = group.required ? Math.max(1, group.minSelections) : group.minSelections;
      if (count < minRequired) {
        throw new BadRequestException(
          `Select at least ${minRequired} option(s) for "${group.name}".`,
        );
      }
      if (count > group.maxSelections) {
        throw new BadRequestException(
          `Select at most ${group.maxSelections} option(s) for "${group.name}".`,
        );
      }
    }

    const effectiveRupees = product.discountedPrice ?? product.price;
    const unitBasePricePaise = rupeesToPaise(effectiveRupees);
    const unitAddOnsPricePaise = selectedOptions.reduce(
      (sum, opt) => sum + rupeesToPaise(opt.price ?? 0),
      0,
    );
    const unitPricePaise = unitBasePricePaise + unitAddOnsPricePaise;
    const lineId = buildLineId(
      String(product._id),
      selectedOptions.map((o) => String(o._id)),
    );
    const note =
      selectedOptions.length > 0
        ? selectedOptions.map((o) => o.shortName || o.name).join(" • ")
        : product.defaultNote || "Regular size";

    return {
      product,
      category,
      selectedOptions,
      groupNamesById,
      lineId,
      unitBasePricePaise,
      unitAddOnsPricePaise,
      unitPricePaise,
      note,
    };
  }

  private async buildCartView(customerId: string, cart: CartDocument): Promise<CartView> {
    const items = cart.items ?? [];
    if (items.length === 0) {
      return {
        customerId,
        items: [],
        itemCount: 0,
        allOrderable: true,
        quote: await this.pricingService.quoteTotals(0, 0),
        updatedAt: cart.updatedAt ? new Date(cart.updatedAt).toISOString() : undefined,
      };
    }

    const { productModel, categoryModel, groupModel, optionModel } = this.requireCatalogModels();
    const productIds = Array.from(new Set(items.map((item) => item.productId)));

    const [products, categories, groups, options] = await Promise.all([
      productModel.find({ _id: { $in: productIds } }).exec(),
      categoryModel.find({}).exec(),
      groupModel.find({ productId: { $in: productIds } }).exec(),
      optionModel.find({ productId: { $in: productIds } }).exec(),
    ]);

    const productById = new Map(products.map((p) => [String(p._id), p]));
    const categoryById = new Map(categories.map((c) => [String(c._id), c]));
    const groupById = new Map(groups.map((g) => [String(g._id), g]));
    const optionById = new Map(options.map((o) => [String(o._id), o]));

    const lines: CartLineView[] = [];
    let itemsSubtotalPaise = 0;
    let addOnsSubtotalPaise = 0;
    let itemCount = 0;
    let allOrderable = true;

    for (const item of items) {
      const product = productById.get(String(item.productId));
      const category = product ? categoryById.get(String(product.categoryId)) : undefined;

      let unavailableReason: string | undefined;
      if (!product) {
        unavailableReason = "Product was removed from the menu.";
      } else if (!category || !category.active) {
        unavailableReason = "Category is currently inactive.";
      } else if (!product.available) {
        unavailableReason = "Item is currently out of stock.";
      } else if (product.priceApproved === false || product.price === null || product.price <= 0) {
        unavailableReason = "Item price is pending approval.";
      }

      const addOnViews: CartAddOnView[] = [];
      let unitAddOnsPricePaise = 0;

      for (const optId of item.addOnOptionIds ?? []) {
        const opt = optionById.get(String(optId));
        const grp = opt ? groupById.get(String(opt.groupId)) : undefined;
        if (!opt || !grp || String(opt.productId) !== String(item.productId)) {
          unavailableReason ??= "A selected add-on is no longer offered.";
          continue;
        }
        if (!grp.active || !opt.available || opt.priceApproved === false || opt.price === null) {
          unavailableReason ??= `Add-on "${opt.name}" is currently unavailable.`;
        }
        const pricePaise =
          opt.price !== null && opt.price !== undefined ? rupeesToPaise(opt.price) : 0;
        unitAddOnsPricePaise += pricePaise;
        addOnViews.push({
          id: String(opt._id),
          groupId: String(grp._id),
          groupName: grp.name,
          name: opt.name,
          ...(opt.shortName ? { shortName: opt.shortName } : {}),
          pricePaise,
          price: paiseToRupees(pricePaise),
        });
      }

      const orderable = !unavailableReason;
      if (!orderable) allOrderable = false;

      const baseRupees = product ? (product.discountedPrice ?? product.price ?? 0) : 0;
      const unitBasePricePaise = orderable ? rupeesToPaise(baseRupees) : 0;
      const unitPricePaise = orderable ? unitBasePricePaise + unitAddOnsPricePaise : 0;
      const lineTotalPaise = orderable ? unitPricePaise * item.quantity : 0;

      if (orderable) {
        itemsSubtotalPaise += unitBasePricePaise * item.quantity;
        addOnsSubtotalPaise += unitAddOnsPricePaise * item.quantity;
      }
      itemCount += item.quantity;

      lines.push({
        lineId: item.lineId,
        productId: String(item.productId),
        productSlug: product?.slug ?? "",
        name: product?.name ?? "Unavailable Item",
        image: product?.image ?? "",
        veg: Boolean(product?.veg ?? true),
        quantity: item.quantity,
        unitBasePricePaise,
        unitAddOnsPricePaise: orderable ? unitAddOnsPricePaise : 0,
        unitPricePaise,
        lineTotalPaise,
        unitBasePrice: paiseToRupees(unitBasePricePaise),
        unitAddOnsPrice: paiseToRupees(orderable ? unitAddOnsPricePaise : 0),
        unitPrice: paiseToRupees(unitPricePaise),
        lineTotal: paiseToRupees(lineTotalPaise),
        note:
          addOnViews.length > 0
            ? addOnViews.map((a) => a.shortName || a.name).join(" • ")
            : (product?.defaultNote ?? "Regular size"),
        addOnIds: addOnViews.map((a) => a.id),
        addOns: addOnViews,
        orderable,
        ...(unavailableReason ? { unavailableReason } : {}),
      });
    }

    return {
      customerId,
      items: lines,
      itemCount,
      allOrderable,
      quote: await this.pricingService.quoteTotals(itemsSubtotalPaise, addOnsSubtotalPaise),
      updatedAt: cart.updatedAt ? new Date(cart.updatedAt).toISOString() : undefined,
    };
  }

  async getCart(customerId: string): Promise<CartView> {
    const cart = await this.getOrCreateCart(customerId);
    return this.buildCartView(customerId, cart);
  }

  async getRawCartItems(customerId: string): Promise<CartItemRecord[]> {
    const cart = await this.getOrCreateCart(customerId);
    return (cart.items ?? []).map((item) => ({
      lineId: item.lineId,
      productId: item.productId,
      addOnOptionIds: [...(item.addOnOptionIds ?? [])],
      quantity: item.quantity,
    }));
  }

  async addItem(customerId: string, dto: AddCartItemDto): Promise<CartView> {
    const qty = dto.quantity ?? 1;
    const validated = await this.validateOrderableProductAndAddOns(
      dto.productId,
      dto.addOnIds ?? [],
    );

    return this.mutateCartWithRetry(customerId, (items) => {
      const existingIndex = items.findIndex((entry) => entry.lineId === validated.lineId);
      if (existingIndex >= 0) {
        const current = items[existingIndex]!;
        const nextQty = current.quantity + qty;
        if (nextQty > MAX_LINE_QTY) {
          throw new BadRequestException(`Maximum quantity per item is ${MAX_LINE_QTY}.`);
        }
        items[existingIndex] = { ...current, quantity: nextQty };
        return items;
      }

      return [
        ...items,
        {
          lineId: validated.lineId,
          productId: validated.product._id,
          addOnOptionIds: validated.selectedOptions.map((o) => o._id),
          quantity: qty,
        },
      ];
    });
  }

  async updateItemQuantity(
    customerId: string,
    lineId: string,
    quantity: number,
  ): Promise<CartView> {
    return this.mutateCartWithRetry(customerId, async (items) => {
      const index = items.findIndex((entry) => entry.lineId === lineId);
      if (index < 0) {
        throw new NotFoundException("Cart item not found.");
      }
      if (quantity === 0) {
        return items.filter((entry) => entry.lineId !== lineId);
      }

      const target = items[index]!;
      await this.validateOrderableProductAndAddOns(
        String(target.productId),
        target.addOnOptionIds.map(String),
      );
      items[index] = { ...target, quantity };
      return items;
    });
  }

  async updateItemAddOns(
    customerId: string,
    lineId: string,
    addOnIds: readonly string[],
  ): Promise<CartView> {
    return this.mutateCartWithRetry(customerId, async (items) => {
      const index = items.findIndex((entry) => entry.lineId === lineId);
      if (index < 0) {
        throw new NotFoundException("Cart item not found.");
      }

      const target = items[index]!;
      const validated = await this.validateOrderableProductAndAddOns(
        String(target.productId),
        addOnIds,
      );

      const remaining = items.filter((entry) => entry.lineId !== lineId);
      const mergeIndex = remaining.findIndex((entry) => entry.lineId === validated.lineId);
      if (mergeIndex >= 0) {
        const merged = remaining[mergeIndex]!;
        const nextQty = merged.quantity + target.quantity;
        if (nextQty > MAX_LINE_QTY) {
          throw new BadRequestException(`Maximum quantity per item is ${MAX_LINE_QTY}.`);
        }
        remaining[mergeIndex] = { ...merged, quantity: nextQty };
        return remaining;
      }

      remaining.splice(index, 0, {
        lineId: validated.lineId,
        productId: validated.product._id,
        addOnOptionIds: validated.selectedOptions.map((o) => o._id),
        quantity: target.quantity,
      });
      return remaining;
    });
  }

  async removeItem(customerId: string, lineId: string): Promise<CartView> {
    return this.mutateCartWithRetry(customerId, (items) => {
      if (!items.some((entry) => entry.lineId === lineId)) {
        throw new NotFoundException("Cart item not found.");
      }
      return items.filter((entry) => entry.lineId !== lineId);
    });
  }

  async clearCart(customerId: string): Promise<CartView> {
    return this.mutateCartWithRetry(customerId, () => []);
  }
}
