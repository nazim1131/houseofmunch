import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  InternalServerErrorException,
  Logger,
  NotFoundException,
  Optional,
  ServiceUnavailableException,
} from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import { Model } from "mongoose";
import { AddOnGroupView, AddOnsService, FlatAddOnView } from "../addons/addons.service";
import { Category, CategoryDocument } from "../categories/schemas/category.schema";
import {
  assertSafeMediaReference,
  isObjectIdString,
  isValidMenuPrice,
  roundPrice,
  toSlug,
} from "../common/utils/menu.util";
import {
  CLOUDINARY_PROVIDER_TOKEN,
  type CloudinaryProvider,
  type UploadedImageFile,
} from "../media/cloudinary-provider.interface";
import { CreateProductDto, ListProductsQueryDto, UpdateProductDto } from "./dto/product.dto";
import { Product, ProductDocument, ProductMediaAsset } from "./schemas/product.schema";

export interface ProductView {
  _id: string;
  id: string;
  slug: string;
  name: string;
  categoryId: string;
  categoryObjectId: string;
  categoryName?: string;
  description: string;
  shortDescription?: string;
  longDescription: string;
  price: number | null;
  priceApproved: boolean;
  discountedPrice: number | null;
  veg: boolean;
  image: string;
  gallery: string[];
  mediaAssets: ProductMediaAsset[];
  defaultNote: string;
  badge?: string;
  prepMinutes: number;
  available: boolean;
  featured: boolean;
  displayOrder: number;
  pairsWith: string[];
  addOnGroups: AddOnGroupView[];
  addOns: FlatAddOnView[];
  createdAt?: string;
  updatedAt?: string;
}

export interface PaginatedProductsView {
  items: ProductView[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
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
export class ProductsService {
  private readonly logger = new Logger(ProductsService.name);

  constructor(
    @Optional()
    @InjectModel(Product.name)
    private readonly productModel: Model<ProductDocument> | null,
    @Optional()
    @InjectModel(Category.name)
    private readonly categoryModel: Model<CategoryDocument> | null,
    private readonly addOnsService: AddOnsService,
    @Optional()
    @Inject(CLOUDINARY_PROVIDER_TOKEN)
    private readonly cloudinaryProvider?: CloudinaryProvider | null,
  ) {}

  private requireProductModel(): Model<ProductDocument> {
    if (!this.productModel) {
      throw new ServiceUnavailableException("Database is not configured.");
    }
    return this.productModel;
  }

  private requireCategoryModel(): Model<CategoryDocument> {
    if (!this.categoryModel) {
      throw new ServiceUnavailableException("Database is not configured.");
    }
    return this.categoryModel;
  }

  private async resolveCategoryForMutation(categoryIdOrSlug: string): Promise<CategoryDocument> {
    const model = this.requireCategoryModel();
    const trimmed = categoryIdOrSlug.trim();
    const category = isObjectIdString(trimmed)
      ? await model.findById(trimmed).exec()
      : ((await model.findOne({ slug: trimmed.toLowerCase() }).exec()) ??
        (await model.findOne({ legacySlugs: trimmed.toLowerCase() }).exec()));

    if (!category) {
      throw new BadRequestException("Referenced category does not exist.");
    }
    return category;
  }

  private validatePrices(
    price: number,
    discountedPrice?: number | null,
  ): {
    price: number;
    discountedPrice: number | null;
  } {
    if (!isValidMenuPrice(price, false)) {
      throw new BadRequestException(
        "Price must be between ₹0.01 and ₹1,00,000 with at most two decimal places.",
      );
    }
    const cleanPrice = roundPrice(price);

    if (discountedPrice === undefined || discountedPrice === null) {
      return { price: cleanPrice, discountedPrice: null };
    }

    if (!isValidMenuPrice(discountedPrice, false)) {
      throw new BadRequestException(
        "Discounted price must be greater than ₹0 with at most two decimal places.",
      );
    }
    const cleanDiscount = roundPrice(discountedPrice);
    if (cleanDiscount >= cleanPrice) {
      throw new BadRequestException("Discounted price must be strictly less than regular price.");
    }

    return { price: cleanPrice, discountedPrice: cleanDiscount };
  }

  private async validatePairsWith(
    rawPairs: string[],
    selfId?: string,
    selfSlug?: string,
  ): Promise<string[]> {
    const model = this.requireProductModel();
    const cleaned: string[] = [];
    for (const raw of rawPairs) {
      const trimmed = raw.trim();
      if (!trimmed) continue;
      const target = isObjectIdString(trimmed)
        ? await model.findById(trimmed).exec()
        : await model.findOne({ slug: trimmed.toLowerCase() }).exec();
      if (!target) {
        throw new BadRequestException(`Paired product "${trimmed}" does not exist.`);
      }
      if ((selfId && String(target._id) === selfId) || (selfSlug && target.slug === selfSlug)) {
        continue;
      }
      if (!cleaned.includes(target.slug)) {
        cleaned.push(target.slug);
      }
    }
    return cleaned;
  }

  private toView(
    doc: ProductDocument,
    category: CategoryDocument | undefined,
    addOnGroups: AddOnGroupView[],
    addOns: FlatAddOnView[],
  ): ProductView {
    return {
      _id: String(doc._id),
      id: doc.slug,
      slug: doc.slug,
      name: doc.name,
      categoryId: category?.slug ?? String(doc.categoryId),
      categoryObjectId: String(doc.categoryId),
      ...(category ? { categoryName: category.name } : {}),
      description: doc.description,
      ...(doc.shortDescription ? { shortDescription: doc.shortDescription } : {}),
      longDescription: doc.longDescription || doc.description,
      price: doc.price !== null && doc.price !== undefined ? roundPrice(doc.price) : null,
      priceApproved: doc.priceApproved !== false && doc.price !== null && doc.price !== undefined,
      discountedPrice:
        doc.discountedPrice !== undefined && doc.discountedPrice !== null
          ? roundPrice(doc.discountedPrice)
          : null,
      veg: Boolean(doc.veg),
      image: doc.image ?? "",
      gallery: [...(doc.gallery ?? [])],
      mediaAssets: (doc.mediaAssets ?? []).map((asset) => ({
        publicId: asset.publicId,
        url: asset.url,
        secureUrl: asset.secureUrl,
        ...(asset.thumbnailUrl ? { thumbnailUrl: asset.thumbnailUrl } : {}),
        ...(asset.width !== undefined ? { width: asset.width } : {}),
        ...(asset.height !== undefined ? { height: asset.height } : {}),
        ...(asset.bytes !== undefined ? { bytes: asset.bytes } : {}),
        ...(asset.format ? { format: asset.format } : {}),
        isPrimary: Boolean(asset.isPrimary),
      })),
      defaultNote: doc.defaultNote ?? "Regular size",
      ...(doc.badge ? { badge: doc.badge } : {}),
      prepMinutes: doc.prepMinutes ?? 15,
      available:
        Boolean(doc.available) &&
        doc.priceApproved !== false &&
        doc.price !== null &&
        doc.price !== undefined,
      featured: Boolean(doc.featured),
      displayOrder: doc.displayOrder ?? 1,
      pairsWith: [...(doc.pairsWith ?? [])],
      addOnGroups,
      addOns,
      createdAt: doc.createdAt ? new Date(doc.createdAt).toISOString() : undefined,
      updatedAt: doc.updatedAt ? new Date(doc.updatedAt).toISOString() : undefined,
    };
  }

  private async resolveProduct(idOrSlug: string): Promise<ProductDocument> {
    const model = this.requireProductModel();
    const trimmed = idOrSlug.trim();
    const doc = isObjectIdString(trimmed)
      ? await model.findById(trimmed).exec()
      : await model.findOne({ slug: trimmed.toLowerCase() }).exec();

    if (!doc) {
      throw new NotFoundException("Product not found.");
    }
    return doc;
  }

  private async queryProducts(
    query: ListProductsQueryDto,
    publicOnly: boolean,
  ): Promise<PaginatedProductsView> {
    const productModel = this.requireProductModel();
    const categoryModel = this.requireCategoryModel();

    const allCategories = await categoryModel.find({}).exec();
    const categoryById = new Map<string, CategoryDocument>();
    for (const cat of allCategories) {
      categoryById.set(String(cat._id), cat);
    }

    let filterCategoryObjectId: string | null = null;
    if (query.category?.trim()) {
      const target = query.category.trim().toLowerCase();
      const matchedCategory = isObjectIdString(query.category.trim())
        ? categoryById.get(query.category.trim())
        : allCategories.find((c) => c.slug === target || (c.legacySlugs ?? []).includes(target));

      if (!matchedCategory || (publicOnly && !matchedCategory.active)) {
        const page = query.page ?? 1;
        const limit = query.limit ?? 20;
        return { items: [], total: 0, page, limit, totalPages: 0 };
      }
      filterCategoryObjectId = String(matchedCategory._id);
    }

    const dbFilter: Record<string, unknown> = {};
    if (!publicOnly && query.available !== undefined) {
      dbFilter.available = query.available;
    }
    if (query.veg !== undefined) {
      dbFilter.veg = query.veg;
    }
    if (query.featured !== undefined) {
      dbFilter.featured = query.featured;
    }

    const rawProducts = await productModel.find(dbFilter).exec();
    const search = query.search?.trim().toLowerCase() ?? "";

    const filtered = rawProducts.filter((prod) => {
      const cat = categoryById.get(String(prod.categoryId));
      if (
        publicOnly &&
        (!cat ||
          !cat.active ||
          prod.priceApproved === false ||
          prod.price === null ||
          prod.price <= 0)
      ) {
        return false;
      }
      if (filterCategoryObjectId && String(prod.categoryId) !== filterCategoryObjectId) {
        return false;
      }
      if (search) {
        const haystack = `${prod.name} ${prod.description} ${prod.slug}`.toLowerCase();
        if (!haystack.includes(search)) return false;
      }
      return true;
    });

    const sortMode = query.sort ?? "order";
    filtered.sort((a, b) => {
      switch (sortMode) {
        case "price_asc":
          return (a.discountedPrice ?? a.price ?? 0) - (b.discountedPrice ?? b.price ?? 0);
        case "price_desc":
          return (b.discountedPrice ?? b.price ?? 0) - (a.discountedPrice ?? a.price ?? 0);
        case "name":
          return a.name.localeCompare(b.name);
        case "newest": {
          const at = a.createdAt ? new Date(a.createdAt).getTime() : 0;
          const bt = b.createdAt ? new Date(b.createdAt).getTime() : 0;
          return bt - at;
        }
        case "order":
        default:
          return (a.displayOrder ?? 1) - (b.displayOrder ?? 1) || a.name.localeCompare(b.name);
      }
    });

    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const total = filtered.length;
    const totalPages = total === 0 ? 0 : Math.ceil(total / limit);
    const start = (page - 1) * limit;
    const pageDocs = filtered.slice(start, start + limit);

    const addOnMap = await this.addOnsService.getForProducts(
      pageDocs.map((p) => p._id),
      publicOnly,
    );

    const items = pageDocs.map((doc) => {
      const addOns = addOnMap.get(String(doc._id)) ?? { groups: [], flatAddOns: [] };
      return this.toView(
        doc,
        categoryById.get(String(doc.categoryId)),
        addOns.groups,
        addOns.flatAddOns,
      );
    });

    return { items, total, page, limit, totalPages };
  }

  async listPublic(query: ListProductsQueryDto): Promise<PaginatedProductsView> {
    return this.queryProducts(query, true);
  }

  async getPublicByIdOrSlug(idOrSlug: string): Promise<ProductView> {
    const product = await this.resolveProduct(idOrSlug);
    if (product.priceApproved === false || product.price === null || product.price <= 0) {
      throw new NotFoundException("Product not found.");
    }
    const category = await this.requireCategoryModel().findById(product.categoryId).exec();
    if (!category || !category.active) {
      throw new NotFoundException("Product not found.");
    }

    const addOnMap = await this.addOnsService.getForProducts([product._id], true);
    const addOns = addOnMap.get(String(product._id)) ?? { groups: [], flatAddOns: [] };
    return this.toView(product, category, addOns.groups, addOns.flatAddOns);
  }

  async listAdmin(query: ListProductsQueryDto): Promise<PaginatedProductsView> {
    return this.queryProducts(query, false);
  }

  async getAdminByIdOrSlug(idOrSlug: string): Promise<ProductView> {
    const product = await this.resolveProduct(idOrSlug);
    const category = await this.requireCategoryModel().findById(product.categoryId).exec();
    const addOnMap = await this.addOnsService.getForProducts([product._id], false);
    const addOns = addOnMap.get(String(product._id)) ?? { groups: [], flatAddOns: [] };
    return this.toView(product, category ?? undefined, addOns.groups, addOns.flatAddOns);
  }

  async create(dto: CreateProductDto): Promise<ProductView> {
    const model = this.requireProductModel();
    const category = await this.resolveCategoryForMutation(dto.categoryId);
    const name = dto.name.trim();
    const slug = toSlug(dto.slug?.trim() ? dto.slug : name);

    const dupSlug = await model.findOne({ slug }).exec();
    if (dupSlug) {
      throw new ConflictException("A product with this slug already exists.");
    }

    const { price, discountedPrice } = this.validatePrices(dto.price, dto.discountedPrice);

    const seenPublicIds = new Set<string>();
    const mediaAssets: ProductMediaAsset[] = (dto.mediaAssets ?? []).map((asset, idx) => {
      const publicId = asset.publicId.trim();
      if (!publicId) {
        throw new BadRequestException(`mediaAssets[${idx}].publicId is required.`);
      }
      if (seenPublicIds.has(publicId)) {
        throw new BadRequestException(`Duplicate mediaAssets publicId "${publicId}".`);
      }
      seenPublicIds.add(publicId);

      return {
        publicId,
        url: assertSafeMediaReference(asset.url, `mediaAssets[${idx}].url`),
        secureUrl: assertSafeMediaReference(asset.secureUrl, `mediaAssets[${idx}].secureUrl`),
        ...(asset.thumbnailUrl?.trim()
          ? {
              thumbnailUrl: assertSafeMediaReference(
                asset.thumbnailUrl,
                `mediaAssets[${idx}].thumbnailUrl`,
              ),
            }
          : {}),
        ...(asset.width !== undefined ? { width: asset.width } : {}),
        ...(asset.height !== undefined ? { height: asset.height } : {}),
        ...(asset.bytes !== undefined ? { bytes: asset.bytes } : {}),
        ...(asset.format?.trim() ? { format: asset.format.trim() } : {}),
        isPrimary: Boolean(asset.isPrimary),
      };
    });

    const primaryAssets = mediaAssets.filter((asset) => asset.isPrimary);
    if (primaryAssets.length > 1) {
      throw new BadRequestException("A product can have at most one primary image.");
    }
    const galleryAssets = mediaAssets.filter((asset) => !asset.isPrimary);
    if (galleryAssets.length > 10) {
      throw new BadRequestException("A product can have at most 10 gallery images.");
    }

    const primaryAsset = primaryAssets[0];
    const image = dto.image
      ? assertSafeMediaReference(dto.image, "image")
      : primaryAsset
        ? primaryAsset.secureUrl
        : mediaAssets.length > 0
          ? ""
          : category.image || "";

    const rawGallery =
      dto.gallery !== undefined
        ? dto.gallery
        : mediaAssets.length > 0
          ? galleryAssets.map((asset) => asset.secureUrl)
          : image
            ? [image]
            : [];
    const gallery = rawGallery
      .map((entry, idx) => assertSafeMediaReference(entry, `gallery[${idx}]`))
      .filter(Boolean);
    if (gallery.length > 10) {
      throw new BadRequestException("A product can have at most 10 gallery images.");
    }

    const pairsWith = await this.validatePairsWith(dto.pairsWith ?? [], undefined, slug);

    const displayOrder =
      dto.displayOrder ?? (await model.countDocuments({ categoryId: category._id }).exec()) + 1;

    try {
      const created = await model.create({
        name,
        slug,
        description: dto.description.trim(),
        ...(dto.shortDescription?.trim() ? { shortDescription: dto.shortDescription.trim() } : {}),
        longDescription: (dto.longDescription?.trim() || dto.description.trim()).trim(),
        categoryId: category._id,
        price,
        priceApproved: true,
        discountedPrice,
        veg: dto.veg ?? true,
        image,
        gallery,
        ...(mediaAssets.length > 0 ? { mediaAssets } : {}),
        defaultNote: dto.defaultNote?.trim() || "Regular size",
        ...(dto.badge?.trim() ? { badge: dto.badge.trim() } : {}),
        prepMinutes: dto.prepMinutes ?? 15,
        available: dto.available ?? true,
        featured: dto.featured ?? false,
        displayOrder,
        pairsWith,
      });

      return this.toView(created, category, [], []);
    } catch (err) {
      if (isMongoDuplicateError(err)) {
        throw new ConflictException("A product with this slug already exists.");
      }
      throw new InternalServerErrorException("Unable to create product.");
    }
  }

  async update(idOrSlug: string, dto: UpdateProductDto): Promise<ProductView> {
    const model = this.requireProductModel();
    const doc = await this.resolveProduct(idOrSlug);
    const previousSlug = doc.slug;

    let category: CategoryDocument | null = await this.requireCategoryModel()
      .findById(doc.categoryId)
      .exec();
    if (dto.categoryId !== undefined) {
      const nextCategory = await this.resolveCategoryForMutation(dto.categoryId);
      category = nextCategory;
      doc.categoryId = nextCategory._id;
    }

    if (dto.name !== undefined) {
      doc.name = dto.name.trim();
    }

    if (dto.slug !== undefined) {
      const slug = toSlug(dto.slug);
      const dupSlug = await model.findOne({ slug, _id: { $ne: doc._id } }).exec();
      if (dupSlug) {
        throw new ConflictException("A product with this slug already exists.");
      }
      doc.slug = slug;
    }

    if (dto.description !== undefined) {
      doc.description = dto.description.trim();
    }
    if (dto.shortDescription !== undefined) {
      doc.shortDescription = dto.shortDescription.trim() || undefined;
    }
    if (dto.longDescription !== undefined) {
      doc.longDescription = dto.longDescription.trim() || doc.description;
    }

    const nextPrice = dto.price ?? doc.price;
    const nextDiscount =
      dto.discountedPrice === undefined ? doc.discountedPrice : dto.discountedPrice;

    if (nextPrice === null) {
      if (nextDiscount !== undefined && nextDiscount !== null) {
        throw new BadRequestException("Set a regular price before setting a discounted price.");
      }
      doc.price = null;
      doc.priceApproved = false;
      doc.discountedPrice = null;
    } else {
      const { price, discountedPrice } = this.validatePrices(nextPrice, nextDiscount);
      doc.price = price;
      doc.priceApproved = true;
      doc.discountedPrice = discountedPrice;
    }

    if (dto.veg !== undefined) doc.veg = dto.veg;
    if (dto.image !== undefined) doc.image = assertSafeMediaReference(dto.image, "image");
    if (dto.gallery !== undefined) {
      doc.gallery = dto.gallery
        .map((entry, idx) => assertSafeMediaReference(entry, `gallery[${idx}]`))
        .filter(Boolean);
    }
    if (dto.defaultNote !== undefined) doc.defaultNote = dto.defaultNote.trim() || "Regular size";
    if (dto.badge !== undefined) doc.badge = dto.badge.trim() || undefined;
    if (dto.prepMinutes !== undefined) doc.prepMinutes = dto.prepMinutes;
    if (dto.available !== undefined) {
      if (dto.available && (doc.priceApproved === false || doc.price === null || doc.price <= 0)) {
        throw new BadRequestException(
          "Set a valid INR price before making this product available.",
        );
      }
      doc.available = dto.available;
    }
    if (dto.featured !== undefined) doc.featured = dto.featured;
    if (dto.displayOrder !== undefined) doc.displayOrder = dto.displayOrder;
    if (dto.pairsWith !== undefined) {
      doc.pairsWith = await this.validatePairsWith(dto.pairsWith, String(doc._id), doc.slug);
    }

    try {
      const saved = await doc.save();

      if (previousSlug !== saved.slug) {
        const referencing = await model.find({ pairsWith: previousSlug }).exec();
        for (const other of referencing) {
          other.pairsWith = other.pairsWith.map((s) => (s === previousSlug ? saved.slug : s));
          await other.save();
        }
      }

      const addOnMap = await this.addOnsService.getForProducts([saved._id], false);
      const addOns = addOnMap.get(String(saved._id)) ?? { groups: [], flatAddOns: [] };
      return this.toView(saved, category ?? undefined, addOns.groups, addOns.flatAddOns);
    } catch (err) {
      if (isMongoDuplicateError(err)) {
        throw new ConflictException("A product with this slug already exists.");
      }
      throw new InternalServerErrorException("Unable to update product.");
    }
  }

  async setAvailability(idOrSlug: string, available: boolean): Promise<ProductView> {
    return this.update(idOrSlug, { available });
  }

  private requireCloudinary(): CloudinaryProvider {
    if (!this.cloudinaryProvider) {
      throw new ServiceUnavailableException(
        "Cloudinary media storage is not configured on the server.",
      );
    }
    return this.cloudinaryProvider;
  }

  async attachUploadedImage(
    idOrSlug: string,
    file: UploadedImageFile,
    options: { role?: "primary" | "gallery"; replacePublicId?: string } = {},
  ): Promise<ProductView> {
    const cloudinary = this.requireCloudinary();
    const doc = await this.resolveProduct(idOrSlug);
    const existingAssets = [...(doc.mediaAssets ?? [])];
    const targetRole = options.role ?? (doc.image ? "gallery" : "primary");
    const replacePublicId = options.replacePublicId?.trim();

    let replacedAsset: ProductMediaAsset | undefined;
    if (replacePublicId) {
      replacedAsset = existingAssets.find((a) => a.publicId === replacePublicId);
      if (!replacedAsset) {
        throw new NotFoundException("Referenced image publicId does not belong to this product.");
      }
    } else if (targetRole === "primary") {
      replacedAsset = existingAssets.find((a) => a.isPrimary);
    }

    if (targetRole === "gallery" && !replacePublicId && (doc.gallery?.length ?? 0) >= 10) {
      throw new BadRequestException("A product can have at most 10 gallery images.");
    }

    const uploaded = await cloudinary.uploadImage(file, {
      subfolder: doc.slug,
    });

    const isPrimary = replacedAsset ? replacedAsset.isPrimary : targetRole === "primary";
    const newAsset: ProductMediaAsset = {
      publicId: uploaded.publicId,
      url: uploaded.url,
      secureUrl: uploaded.secureUrl,
      thumbnailUrl: uploaded.thumbnailUrl,
      ...(uploaded.width !== undefined ? { width: uploaded.width } : {}),
      ...(uploaded.height !== undefined ? { height: uploaded.height } : {}),
      bytes: uploaded.bytes,
      format: uploaded.format,
      isPrimary,
    };

    const nextAssets = replacedAsset
      ? existingAssets.map((a) => (a.publicId === replacedAsset.publicId ? newAsset : a))
      : [...existingAssets, newAsset];

    doc.mediaAssets = nextAssets;
    if (isPrimary) {
      doc.image = uploaded.secureUrl;
    } else if (replacedAsset) {
      const currentGallery = [...(doc.gallery ?? [])];
      const idx = currentGallery.indexOf(replacedAsset.secureUrl);
      if (idx >= 0) {
        currentGallery[idx] = uploaded.secureUrl;
        doc.gallery = currentGallery;
      } else {
        doc.gallery = [...currentGallery, uploaded.secureUrl];
      }
    } else {
      doc.gallery = [...(doc.gallery ?? []), uploaded.secureUrl];
    }

    let saved: ProductDocument;
    try {
      saved = await doc.save();
    } catch (err) {
      try {
        await cloudinary.deleteImage(uploaded.publicId);
      } catch {
        this.logger.warn(
          `Best-effort rollback failed for uploaded Cloudinary asset ${uploaded.publicId}.`,
        );
      }
      throw err;
    }

    if (replacedAsset && replacedAsset.publicId !== uploaded.publicId) {
      try {
        await cloudinary.deleteImage(replacedAsset.publicId);
      } catch {
        this.logger.warn(
          `Best-effort cleanup failed for replaced Cloudinary asset ${replacedAsset.publicId}.`,
        );
      }
    }

    const category = await this.requireCategoryModel().findById(doc.categoryId).exec();
    const addOnMap = await this.addOnsService.getForProducts([saved._id], false);
    const addOns = addOnMap.get(String(saved._id)) ?? { groups: [], flatAddOns: [] };
    return this.toView(saved, category ?? undefined, addOns.groups, addOns.flatAddOns);
  }

  async removeProductImage(idOrSlug: string, rawPublicId: string): Promise<ProductView> {
    const cloudinary = this.requireCloudinary();
    const doc = await this.resolveProduct(idOrSlug);
    const publicId = rawPublicId.trim();
    if (!publicId) {
      throw new BadRequestException("publicId is required.");
    }

    const existingAssets = [...(doc.mediaAssets ?? [])];
    const target = existingAssets.find((a) => a.publicId === publicId);
    if (!target) {
      throw new NotFoundException("Image asset not found on this product.");
    }

    const remainingAssets = existingAssets.filter((a) => a.publicId !== publicId);
    let nextGallery = (doc.gallery ?? []).filter(
      (url) => url !== target.secureUrl && url !== target.url,
    );
    let nextImage = doc.image ?? "";

    if (target.isPrimary || nextImage === target.secureUrl || nextImage === target.url) {
      const fallbackAsset = remainingAssets[0];
      if (fallbackAsset) {
        fallbackAsset.isPrimary = true;
        nextImage = fallbackAsset.secureUrl;
        nextGallery = nextGallery.filter(
          (url) => url !== fallbackAsset.secureUrl && url !== fallbackAsset.url,
        );
      } else {
        nextImage = nextGallery.shift() ?? "";
      }
    }

    doc.mediaAssets = remainingAssets;
    doc.image = nextImage;
    doc.gallery = nextGallery;
    const saved = await doc.save();

    if (cloudinary.isConfigured()) {
      try {
        await cloudinary.deleteImage(publicId);
      } catch {
        this.logger.warn(
          `Best-effort Cloudinary deletion failed for removed product image ${publicId}.`,
        );
      }
    }

    const category = await this.requireCategoryModel().findById(doc.categoryId).exec();
    const addOnMap = await this.addOnsService.getForProducts([saved._id], false);
    const addOns = addOnMap.get(String(saved._id)) ?? { groups: [], flatAddOns: [] };
    return this.toView(saved, category ?? undefined, addOns.groups, addOns.flatAddOns);
  }

  async delete(idOrSlug: string): Promise<{ message: string; deletedId: string }> {
    const model = this.requireProductModel();
    const doc = await this.resolveProduct(idOrSlug);
    const assetsToDelete = [...(doc.mediaAssets ?? [])];

    await this.addOnsService.deleteAllForProduct(doc._id);

    const referencing = await model.find({}).exec();
    for (const other of referencing) {
      if (String(other._id) !== String(doc._id) && other.pairsWith?.includes(doc.slug)) {
        other.pairsWith = other.pairsWith.filter((s) => s !== doc.slug);
        await other.save();
      }
    }

    await model.deleteOne({ _id: doc._id }).exec();

    if (this.cloudinaryProvider?.isConfigured()) {
      for (const asset of assetsToDelete) {
        try {
          await this.cloudinaryProvider.deleteImage(asset.publicId);
        } catch {
          this.logger.warn(
            `Best-effort cleanup failed for deleted product asset ${asset.publicId}.`,
          );
        }
      }
    }

    return {
      message: `Product "${doc.name}" deleted.`,
      deletedId: String(doc._id),
    };
  }
}
