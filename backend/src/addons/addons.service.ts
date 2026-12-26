import {
  BadRequestException,
  Injectable,
  NotFoundException,
  Optional,
  ServiceUnavailableException,
} from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import { Model, Types } from "mongoose";
import { Category, CategoryDocument } from "../categories/schemas/category.schema";
import { isObjectIdString, isValidMenuPrice, roundPrice } from "../common/utils/menu.util";
import { Product, ProductDocument } from "../products/schemas/product.schema";
import {
  CreateAddOnGroupDto,
  CreateAddOnOptionDto,
  UpdateAddOnGroupDto,
  UpdateAddOnOptionDto,
} from "./dto/addon.dto";
import { AddOnGroup, AddOnGroupDocument } from "./schemas/addon-group.schema";
import { AddOnOption, AddOnOptionDocument } from "./schemas/addon-option.schema";

export interface AddOnOptionView {
  _id: string;
  id: string;
  groupId: string;
  productId: string;
  name: string;
  shortName?: string;
  price: number | null;
  priceApproved: boolean;
  available: boolean;
  displayOrder: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface AddOnGroupView {
  _id: string;
  id: string;
  productId: string;
  name: string;
  required: boolean;
  minSelections: number;
  maxSelections: number;
  active: boolean;
  displayOrder: number;
  options: AddOnOptionView[];
  createdAt?: string;
  updatedAt?: string;
}

export interface FlatAddOnView {
  id: string;
  name: string;
  shortName?: string;
  price: number;
  groupId: string;
  groupName: string;
  required: boolean;
}

@Injectable()
export class AddOnsService {
  constructor(
    @Optional()
    @InjectModel(AddOnGroup.name)
    private readonly groupModel: Model<AddOnGroupDocument> | null,
    @Optional()
    @InjectModel(AddOnOption.name)
    private readonly optionModel: Model<AddOnOptionDocument> | null,
    @Optional()
    @InjectModel(Product.name)
    private readonly productModel: Model<ProductDocument> | null,
    @Optional()
    @InjectModel(Category.name)
    private readonly categoryModel: Model<CategoryDocument> | null,
  ) {}

  private requireGroupModel(): Model<AddOnGroupDocument> {
    if (!this.groupModel) {
      throw new ServiceUnavailableException("Database is not configured.");
    }
    return this.groupModel;
  }

  private requireOptionModel(): Model<AddOnOptionDocument> {
    if (!this.optionModel) {
      throw new ServiceUnavailableException("Database is not configured.");
    }
    return this.optionModel;
  }

  private requireProductModel(): Model<ProductDocument> {
    if (!this.productModel) {
      throw new ServiceUnavailableException("Database is not configured.");
    }
    return this.productModel;
  }

  validateSelectionLimits(required: boolean, minSelections: number, maxSelections: number): void {
    if (minSelections < 0 || maxSelections < 1) {
      throw new BadRequestException("minSelections must be >= 0 and maxSelections must be >= 1.");
    }
    if (required && minSelections < 1) {
      throw new BadRequestException("Required add-on groups must have minSelections >= 1.");
    }
    if (minSelections > maxSelections) {
      throw new BadRequestException("minSelections cannot exceed maxSelections.");
    }
  }

  private validateOptionPrice(rawPrice: number): number {
    if (!isValidMenuPrice(rawPrice, true)) {
      throw new BadRequestException(
        "Add-on price must be between ₹0 and ₹1,00,000 with at most two decimal places.",
      );
    }
    return roundPrice(rawPrice);
  }

  private async resolveProduct(idOrSlug: string): Promise<ProductDocument> {
    const model = this.requireProductModel();
    const trimmed = idOrSlug.trim();
    const product = isObjectIdString(trimmed)
      ? await model.findById(trimmed).exec()
      : await model.findOne({ slug: trimmed.toLowerCase() }).exec();

    if (!product) {
      throw new NotFoundException("Product not found.");
    }
    return product;
  }

  private async resolveGroup(groupId: string): Promise<AddOnGroupDocument> {
    if (!isObjectIdString(groupId.trim())) {
      throw new BadRequestException("Invalid add-on group ID.");
    }
    const group = await this.requireGroupModel().findById(groupId.trim()).exec();
    if (!group) {
      throw new NotFoundException("Add-on group not found.");
    }
    return group;
  }

  private async resolveOption(optionId: string): Promise<AddOnOptionDocument> {
    if (!isObjectIdString(optionId.trim())) {
      throw new BadRequestException("Invalid add-on option ID.");
    }
    const option = await this.requireOptionModel().findById(optionId.trim()).exec();
    if (!option) {
      throw new NotFoundException("Add-on option not found.");
    }
    return option;
  }

  toOptionView(doc: AddOnOptionDocument): AddOnOptionView {
    const approved = doc.priceApproved !== false && doc.price !== null && doc.price !== undefined;
    return {
      _id: String(doc._id),
      id: String(doc._id),
      groupId: String(doc.groupId),
      productId: String(doc.productId),
      name: doc.name,
      ...(doc.shortName ? { shortName: doc.shortName } : {}),
      price: doc.price !== null && doc.price !== undefined ? roundPrice(doc.price) : null,
      priceApproved: approved,
      available: Boolean(doc.available) && approved,
      displayOrder: doc.displayOrder ?? 1,
      createdAt: doc.createdAt ? new Date(doc.createdAt).toISOString() : undefined,
      updatedAt: doc.updatedAt ? new Date(doc.updatedAt).toISOString() : undefined,
    };
  }

  toGroupView(doc: AddOnGroupDocument, options: AddOnOptionView[]): AddOnGroupView {
    return {
      _id: String(doc._id),
      id: String(doc._id),
      productId: String(doc.productId),
      name: doc.name,
      required: Boolean(doc.required),
      minSelections: doc.minSelections ?? 0,
      maxSelections: doc.maxSelections ?? 1,
      active: Boolean(doc.active),
      displayOrder: doc.displayOrder ?? 1,
      options,
      createdAt: doc.createdAt ? new Date(doc.createdAt).toISOString() : undefined,
      updatedAt: doc.updatedAt ? new Date(doc.updatedAt).toISOString() : undefined,
    };
  }

  async getForProducts(
    productIds: Types.ObjectId[],
    onlyActiveAndAvailable: boolean,
  ): Promise<Map<string, { groups: AddOnGroupView[]; flatAddOns: FlatAddOnView[] }>> {
    const result = new Map<string, { groups: AddOnGroupView[]; flatAddOns: FlatAddOnView[] }>();
    for (const pid of productIds) {
      result.set(String(pid), { groups: [], flatAddOns: [] });
    }
    if (!this.groupModel || !this.optionModel || productIds.length === 0) {
      return result;
    }

    const groupFilter: Record<string, unknown> = { productId: { $in: productIds } };
    if (onlyActiveAndAvailable) {
      groupFilter.active = true;
    }

    const groups = await this.groupModel
      .find(groupFilter)
      .sort({ displayOrder: 1, name: 1 })
      .exec();
    if (groups.length === 0) return result;

    const optionFilter: Record<string, unknown> = { productId: { $in: productIds } };
    if (onlyActiveAndAvailable) {
      optionFilter.available = true;
    }

    const options = await this.optionModel
      .find(optionFilter)
      .sort({ displayOrder: 1, name: 1 })
      .exec();

    const optionsByGroup = new Map<string, AddOnOptionView[]>();
    for (const opt of options) {
      const gid = String(opt.groupId);
      const list = optionsByGroup.get(gid) ?? [];
      list.push(this.toOptionView(opt));
      optionsByGroup.set(gid, list);
    }

    for (const group of groups) {
      const pid = String(group.productId);
      const entry = result.get(pid);
      if (!entry) continue;
      const groupOptions = optionsByGroup.get(String(group._id)) ?? [];
      const visibleGroupOptions = onlyActiveAndAvailable
        ? groupOptions.filter((opt) => opt.available && opt.priceApproved && opt.price !== null)
        : groupOptions;
      const groupView = this.toGroupView(group, visibleGroupOptions);
      entry.groups.push(groupView);
      for (const opt of visibleGroupOptions) {
        if (!onlyActiveAndAvailable || (opt.available && opt.priceApproved && opt.price !== null)) {
          if (opt.price !== null) {
            entry.flatAddOns.push({
              id: opt.id,
              name: opt.name,
              ...(opt.shortName ? { shortName: opt.shortName } : {}),
              price: opt.price,
              groupId: groupView.id,
              groupName: groupView.name,
              required: groupView.required,
            });
          }
        }
      }
    }

    return result;
  }

  async listPublicForProduct(productIdOrSlug: string): Promise<{
    productId: string;
    productSlug: string;
    groups: AddOnGroupView[];
    addOns: FlatAddOnView[];
  }> {
    const product = await this.resolveProduct(productIdOrSlug);
    if (
      !product.available ||
      product.priceApproved === false ||
      product.price === null ||
      product.price <= 0
    ) {
      throw new NotFoundException("Product not found.");
    }
    if (this.categoryModel) {
      const cat = await this.categoryModel.findById(product.categoryId).exec();
      if (!cat || !cat.active) {
        throw new NotFoundException("Product not found.");
      }
    }

    const map = await this.getForProducts([product._id], true);
    const data = map.get(String(product._id)) ?? { groups: [], flatAddOns: [] };
    return {
      productId: String(product._id),
      productSlug: product.slug,
      groups: data.groups,
      addOns: data.flatAddOns,
    };
  }

  async listAdminForProduct(productIdOrSlug: string): Promise<{
    productId: string;
    productSlug: string;
    groups: AddOnGroupView[];
    addOns: FlatAddOnView[];
  }> {
    const product = await this.resolveProduct(productIdOrSlug);
    const map = await this.getForProducts([product._id], false);
    const data = map.get(String(product._id)) ?? { groups: [], flatAddOns: [] };
    return {
      productId: String(product._id),
      productSlug: product.slug,
      groups: data.groups,
      addOns: data.flatAddOns,
    };
  }

  async createGroup(productIdOrSlug: string, dto: CreateAddOnGroupDto): Promise<AddOnGroupView> {
    const product = await this.resolveProduct(productIdOrSlug);
    const required = dto.required ?? false;
    const minSelections = dto.minSelections ?? (required ? 1 : 0);
    const maxSelections = dto.maxSelections ?? Math.max(1, minSelections);

    this.validateSelectionLimits(required, minSelections, maxSelections);

    const groupModel = this.requireGroupModel();
    const displayOrder =
      dto.displayOrder ?? (await groupModel.countDocuments({ productId: product._id }).exec()) + 1;

    const created = await groupModel.create({
      productId: product._id,
      name: dto.name.trim(),
      required,
      minSelections,
      maxSelections,
      active: dto.active ?? true,
      displayOrder,
    });

    return this.toGroupView(created, []);
  }

  async updateGroup(groupId: string, dto: UpdateAddOnGroupDto): Promise<AddOnGroupView> {
    const group = await this.resolveGroup(groupId);
    const nextRequired = dto.required ?? group.required;
    const nextMin = dto.minSelections ?? group.minSelections;
    const nextMax = dto.maxSelections ?? group.maxSelections;

    this.validateSelectionLimits(nextRequired, nextMin, nextMax);

    if (dto.name !== undefined) group.name = dto.name.trim();
    group.required = nextRequired;
    group.minSelections = nextMin;
    group.maxSelections = nextMax;
    if (dto.active !== undefined) group.active = dto.active;
    if (dto.displayOrder !== undefined) group.displayOrder = dto.displayOrder;

    const saved = await group.save();
    const options = await this.requireOptionModel()
      .find({ groupId: saved._id })
      .sort({ displayOrder: 1, name: 1 })
      .exec();

    return this.toGroupView(
      saved,
      options.map((opt) => this.toOptionView(opt)),
    );
  }

  async deleteGroup(groupId: string): Promise<{ message: string; deletedId: string }> {
    const group = await this.resolveGroup(groupId);
    await this.requireOptionModel().deleteMany({ groupId: group._id }).exec();
    await this.requireGroupModel().deleteOne({ _id: group._id }).exec();
    return {
      message: `Add-on group "${group.name}" and its options were deleted.`,
      deletedId: String(group._id),
    };
  }

  async createOption(groupId: string, dto: CreateAddOnOptionDto): Promise<AddOnOptionView> {
    const group = await this.resolveGroup(groupId);
    const price = this.validateOptionPrice(dto.price);
    const optionModel = this.requireOptionModel();

    const displayOrder =
      dto.displayOrder ?? (await optionModel.countDocuments({ groupId: group._id }).exec()) + 1;

    const created = await optionModel.create({
      groupId: group._id,
      productId: group.productId,
      name: dto.name.trim(),
      ...(dto.shortName?.trim() ? { shortName: dto.shortName.trim() } : {}),
      price,
      priceApproved: true,
      available: dto.available ?? true,
      displayOrder,
    });

    return this.toOptionView(created);
  }

  async updateOption(optionId: string, dto: UpdateAddOnOptionDto): Promise<AddOnOptionView> {
    const option = await this.resolveOption(optionId);

    if (dto.name !== undefined) option.name = dto.name.trim();
    if (dto.shortName !== undefined) option.shortName = dto.shortName.trim() || undefined;
    if (dto.price !== undefined) {
      option.price = this.validateOptionPrice(dto.price);
      option.priceApproved = true;
    }
    if (dto.available !== undefined) {
      if (dto.available && (option.priceApproved === false || option.price === null)) {
        throw new BadRequestException("Set a valid INR price before enabling this add-on option.");
      }
      option.available = dto.available;
    }
    if (dto.displayOrder !== undefined) option.displayOrder = dto.displayOrder;

    const saved = await option.save();
    return this.toOptionView(saved);
  }

  async deleteOption(optionId: string): Promise<{ message: string; deletedId: string }> {
    const option = await this.resolveOption(optionId);
    await this.requireOptionModel().deleteOne({ _id: option._id }).exec();
    return {
      message: `Add-on option "${option.name}" deleted.`,
      deletedId: String(option._id),
    };
  }

  async deleteAllForProduct(productId: Types.ObjectId): Promise<void> {
    if (this.optionModel) {
      await this.optionModel.deleteMany({ productId }).exec();
    }
    if (this.groupModel) {
      await this.groupModel.deleteMany({ productId }).exec();
    }
  }
}
