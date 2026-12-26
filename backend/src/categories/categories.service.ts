import {
  ConflictException,
  Injectable,
  InternalServerErrorException,
  NotFoundException,
  Optional,
  ServiceUnavailableException,
} from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import { Model } from "mongoose";
import {
  assertSafeMediaReference,
  escapeRegex,
  isObjectIdString,
  toSlug,
} from "../common/utils/menu.util";
import { Product, ProductDocument } from "../products/schemas/product.schema";
import { CreateCategoryDto, ListCategoriesQueryDto, UpdateCategoryDto } from "./dto/category.dto";
import { Category, CategoryDocument } from "./schemas/category.schema";

export interface CategoryView {
  _id: string;
  id: string;
  slug: string;
  legacySlugs: string[];
  name: string;
  displayName: string;
  description: string;
  image: string;
  active: boolean;
  displayOrder: number;
  itemCount: number;
  createdAt?: string;
  updatedAt?: string;
}

function isMongoDuplicateError(err: unknown): boolean {
  return (
    typeof err === "object" &&
    err !== null &&
    "code" in err &&
    (err as { code?: unknown }).code === 11000
  );
}

@Injectable()
export class CategoriesService {
  constructor(
    @Optional()
    @InjectModel(Category.name)
    private readonly categoryModel: Model<CategoryDocument> | null,
    @Optional()
    @InjectModel(Product.name)
    private readonly productModel: Model<ProductDocument> | null,
  ) {}

  private requireCategoryModel(): Model<CategoryDocument> {
    if (!this.categoryModel) {
      throw new ServiceUnavailableException("Database is not configured.");
    }
    return this.categoryModel;
  }

  private async getCategoryProductCounts(onlyAvailable: boolean): Promise<Map<string, number>> {
    const counts = new Map<string, number>();
    if (!this.productModel) return counts;

    const query = onlyAvailable ? { available: true } : {};
    const products = await this.productModel
      .find(query)
      .select("categoryId price priceApproved")
      .exec();
    for (const product of products) {
      if (
        onlyAvailable &&
        (product.priceApproved === false || product.price === null || product.price <= 0)
      ) {
        continue;
      }
      const key = String(product.categoryId);
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    return counts;
  }

  toView(doc: CategoryDocument, itemCount = 0): CategoryView {
    return {
      _id: String(doc._id),
      id: doc.slug,
      slug: doc.slug,
      legacySlugs: [...(doc.legacySlugs ?? [])],
      name: doc.name,
      displayName: doc.displayName,
      description: doc.description ?? "",
      image: doc.image ?? "",
      active: Boolean(doc.active),
      displayOrder: doc.displayOrder ?? 1,
      itemCount,
      createdAt: doc.createdAt ? new Date(doc.createdAt).toISOString() : undefined,
      updatedAt: doc.updatedAt ? new Date(doc.updatedAt).toISOString() : undefined,
    };
  }

  async resolveCategory(idOrSlug: string): Promise<CategoryDocument> {
    const model = this.requireCategoryModel();
    const trimmed = idOrSlug.trim();
    const doc = isObjectIdString(trimmed)
      ? await model.findById(trimmed).exec()
      : ((await model.findOne({ slug: trimmed.toLowerCase() }).exec()) ??
        (await model.findOne({ legacySlugs: trimmed.toLowerCase() }).exec()));

    if (!doc) {
      throw new NotFoundException("Category not found.");
    }
    return doc;
  }

  async listPublic(query: ListCategoriesQueryDto): Promise<CategoryView[]> {
    const model = this.requireCategoryModel();
    const docs = await model.find({ active: true }).sort({ displayOrder: 1, name: 1 }).exec();
    const search = query.search?.trim().toLowerCase() ?? "";
    const filtered = search
      ? docs.filter((cat) => `${cat.name} ${cat.displayName}`.toLowerCase().includes(search))
      : docs;
    const counts = await this.getCategoryProductCounts(true);
    return filtered.map((cat) => this.toView(cat, counts.get(String(cat._id)) ?? 0));
  }

  async getPublicByIdOrSlug(idOrSlug: string): Promise<CategoryView> {
    const doc = await this.resolveCategory(idOrSlug);
    if (!doc.active) {
      throw new NotFoundException("Category not found.");
    }
    const counts = await this.getCategoryProductCounts(true);
    return this.toView(doc, counts.get(String(doc._id)) ?? 0);
  }

  async listAdmin(query: ListCategoriesQueryDto): Promise<CategoryView[]> {
    const model = this.requireCategoryModel();
    const filter: Record<string, unknown> = {};
    if (query.active !== undefined) {
      filter.active = query.active;
    }

    const docs = await model.find(filter).sort({ displayOrder: 1, name: 1 }).exec();
    const search = query.search?.trim().toLowerCase() ?? "";
    const filtered = search
      ? docs.filter((cat) =>
          `${cat.name} ${cat.displayName} ${cat.slug}`.toLowerCase().includes(search),
        )
      : docs;
    const counts = await this.getCategoryProductCounts(false);
    return filtered.map((cat) => this.toView(cat, counts.get(String(cat._id)) ?? 0));
  }

  async getAdminByIdOrSlug(idOrSlug: string): Promise<CategoryView> {
    const doc = await this.resolveCategory(idOrSlug);
    const counts = await this.getCategoryProductCounts(false);
    return this.toView(doc, counts.get(String(doc._id)) ?? 0);
  }

  async create(dto: CreateCategoryDto): Promise<CategoryView> {
    const model = this.requireCategoryModel();
    const name = dto.name.trim();
    const nameNormalized = name.toLowerCase();
    const slug = toSlug(dto.slug?.trim() ? dto.slug : name);
    const displayName = (dto.displayName?.trim() || name).trim();
    const description = dto.description?.trim() ?? "";
    const image = dto.image ? assertSafeMediaReference(dto.image, "image") : "";

    const dupSlug = await model.findOne({ slug }).exec();
    if (dupSlug) {
      throw new ConflictException("A category with this slug already exists.");
    }
    const dupName = await model.findOne({ nameNormalized }).exec();
    if (dupName) {
      throw new ConflictException("A category with this name already exists.");
    }

    const legacySlugs = Array.from(
      new Set((dto.legacySlugs ?? []).map((item) => toSlug(item)).filter((item) => item !== slug)),
    );

    let displayOrder = dto.displayOrder;
    if (!displayOrder) {
      const total = await model.countDocuments({}).exec();
      displayOrder = total + 1;
    }

    try {
      const created = await model.create({
        name,
        nameNormalized,
        slug,
        legacySlugs,
        displayName,
        description,
        image,
        active: dto.active ?? true,
        displayOrder,
      });
      return this.toView(created, 0);
    } catch (err) {
      if (isMongoDuplicateError(err)) {
        throw new ConflictException("A category with this name or slug already exists.");
      }
      throw new InternalServerErrorException("Unable to create category.");
    }
  }

  async update(idOrSlug: string, dto: UpdateCategoryDto): Promise<CategoryView> {
    const model = this.requireCategoryModel();
    const doc = await this.resolveCategory(idOrSlug);

    if (dto.name !== undefined) {
      const name = dto.name.trim();
      const nameNormalized = name.toLowerCase();
      const dupName = await model.findOne({ nameNormalized, _id: { $ne: doc._id } }).exec();
      if (dupName) {
        throw new ConflictException("A category with this name already exists.");
      }
      doc.name = name;
      doc.nameNormalized = nameNormalized;
      if (dto.displayName === undefined && !doc.displayName) {
        doc.displayName = name;
      }
    }

    if (dto.slug !== undefined) {
      const slug = toSlug(dto.slug);
      const dupSlug = await model.findOne({ slug, _id: { $ne: doc._id } }).exec();
      if (dupSlug) {
        throw new ConflictException("A category with this slug already exists.");
      }
      doc.slug = slug;
    }

    if (dto.displayName !== undefined) {
      doc.displayName = dto.displayName.trim() || doc.name;
    }
    if (dto.description !== undefined) {
      doc.description = dto.description.trim();
    }
    if (dto.image !== undefined) {
      doc.image = assertSafeMediaReference(dto.image, "image");
    }
    if (dto.active !== undefined) {
      doc.active = dto.active;
    }
    if (dto.displayOrder !== undefined) {
      doc.displayOrder = dto.displayOrder;
    }
    if (dto.legacySlugs !== undefined) {
      doc.legacySlugs = Array.from(
        new Set(dto.legacySlugs.map((item) => toSlug(item)).filter((item) => item !== doc.slug)),
      );
    }

    try {
      const saved = await doc.save();
      const counts = await this.getCategoryProductCounts(false);
      return this.toView(saved, counts.get(String(saved._id)) ?? 0);
    } catch (err) {
      if (isMongoDuplicateError(err)) {
        throw new ConflictException("A category with this name or slug already exists.");
      }
      throw new InternalServerErrorException("Unable to update category.");
    }
  }

  async setStatus(idOrSlug: string, active: boolean): Promise<CategoryView> {
    return this.update(idOrSlug, { active });
  }

  async setOrder(idOrSlug: string, displayOrder: number): Promise<CategoryView> {
    return this.update(idOrSlug, { displayOrder });
  }

  async delete(idOrSlug: string): Promise<{ message: string; deletedId: string }> {
    const model = this.requireCategoryModel();
    const doc = await this.resolveCategory(idOrSlug);

    if (this.productModel) {
      const linkedCount = await this.productModel.countDocuments({ categoryId: doc._id }).exec();
      if (linkedCount > 0) {
        throw new ConflictException(
          `Cannot delete category "${doc.name}" because ${linkedCount} product(s) still reference it.`,
        );
      }
    }

    await model.deleteOne({ _id: doc._id }).exec();
    return {
      message: `Category "${doc.name}" deleted.`,
      deletedId: String(doc._id),
    };
  }
}

export { escapeRegex };
