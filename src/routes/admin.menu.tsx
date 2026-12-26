import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { AdminShell } from "@/components/layout/AdminShell";
import { toast } from "sonner";
import { OrdersModal } from "@/components/admin/OrdersModal";
import { shouldUseBackendApi } from "@/services/api";
import {
  adminMenuService,
  MAX_PRODUCT_GALLERY_IMAGES,
  PRODUCT_IMAGE_ACCEPT_ATTR,
  validateProductImageFile,
} from "@/services/admin-menu-service";
import { menuActions } from "@/stores/menu-store";
import type { Product, Category, ProductMediaAsset } from "@/types";
import { resolveImageUrl } from "@/lib/images";
import { formatMoney, formatProductPrice } from "@/lib/pricing";
import { paginateItems } from "@/lib/pagination";
import { PaginationControls } from "@/components/common/PaginationControls";
import { SafeImage } from "@/components/common/SafeImage";
import { privateHead } from "@/lib/seo";

function formatFileBytes(bytes?: number): string {
  if (!bytes || !Number.isFinite(bytes)) return "";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
export const Route = createFileRoute("/admin/menu")({
  head: () =>
    privateHead(
      "Admin — Menu Management | House of Munch",
      "Manage House of Munch menu in the owner admin portal.",
    ),
  component: Page,
});
function Page() {
  const apiMode = shouldUseBackendApi();
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("all");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploadingTarget, setUploadingTarget] = useState<string | null>(null);
  const [draftMediaAssets, setDraftMediaAssets] = useState<ProductMediaAsset[]>([]);
  const [localPreview, setLocalPreview] = useState<{ targetKey: string; url: string } | null>(null);
  const [imageError, setImageError] = useState("");
  const pendingReplacePublicIdRef = useRef<string | null>(null);
  const replaceInputRef = useRef<HTMLInputElement | null>(null);
  const [addonGroupName, setAddonGroupName] = useState("");
  const [addonOptionName, setAddonOptionName] = useState("");
  const [addonOptionPrice, setAddonOptionPrice] = useState("");
  const [selectedGroupId, setSelectedGroupId] = useState("");
  const [current, setCurrent] = useState<Product | null>(null);
  const [name, setName] = useState("");
  const [categoryId, setCategoryId] = useState<Product["categoryId"]>("burgers");
  const [price, setPrice] = useState("");
  const [description, setDescription] = useState("");
  const [veg, setVeg] = useState(true);
  const [prepMinutes, setPrepMinutes] = useState("15");
  const [featured, setFeatured] = useState(false);
  const [error, setError] = useState("");

  const loadCatalog = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const { products: p, categories: c } = await adminMenuService.load();
      setProducts(p.map((item) => ({ ...item })));
      setCategories(c);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : "Unable to load menu.");
      toast.error("Unable to load menu.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadCatalog();
  }, [loadCatalog]);

  const uploadingImage = uploadingTarget !== null;

  const revokePreviewUrl = useCallback((url?: string | null) => {
    if (url && typeof URL !== "undefined" && typeof URL.revokeObjectURL === "function") {
      URL.revokeObjectURL(url);
    }
  }, []);

  useEffect(() => {
    return () => {
      revokePreviewUrl(localPreview?.url);
    };
  }, [localPreview?.url, revokePreviewUrl]);

  function cleanupDraftAssets(assetsToClean: ProductMediaAsset[]) {
    if (!apiMode || assetsToClean.length === 0) return;
    void Promise.allSettled(
      assetsToClean.map((asset) => adminMenuService.deleteDraftMedia(asset.publicId)),
    );
  }

  function closeEditor() {
    if (saving || uploadingImage) return;
    if (!current && draftMediaAssets.length > 0) {
      cleanupDraftAssets(draftMediaAssets);
    }
    revokePreviewUrl(localPreview?.url);
    setLocalPreview(null);
    setDraftMediaAssets([]);
    setImageError("");
    pendingReplacePublicIdRef.current = null;
    setEditing(false);
  }

  const visible = products.filter(
    (p) =>
      (category === "all" || category === p.categoryId) &&
      `${p.name} ${p.description}`.toLowerCase().includes(search.trim().toLowerCase()),
  );
  const paginated = paginateItems(visible, page, pageSize);

  function openEditor(product?: Product) {
    revokePreviewUrl(localPreview?.url);
    setLocalPreview(null);
    setDraftMediaAssets([]);
    setUploadingTarget(null);
    setImageError("");
    pendingReplacePublicIdRef.current = null;
    setCurrent(product ?? null);
    setName(product?.name ?? "");
    setCategoryId(product?.categoryId ?? categories[0]?.id ?? "burgers");
    setPrice(
      product && product.priceApproved !== false && product.rawPrice !== null
        ? String(product.price)
        : "",
    );
    setDescription(product?.description ?? "");
    setVeg(product?.veg ?? true);
    setPrepMinutes(String(product?.prepMinutes ?? 15));
    setFeatured(Boolean(product?.featured));
    setSelectedGroupId(product?.addOnGroups?.[0]?.id ?? "");
    setAddonGroupName("");
    setAddonOptionName("");
    setAddonOptionPrice("");
    setError("");
    setEditing(true);
  }

  async function save() {
    if (saving || uploadingImage) return;
    const draft = { name, categoryId, price, description };
    const validation = adminMenuService.validateProduct(draft, categories);
    if (validation) {
      setError(validation);
      return;
    }
    if (!apiMode) {
      const product = adminMenuService.productFromDraft(draft, categories, current);
      setProducts((items) =>
        current
          ? items.map((item) => (item.id === current.id ? product : item))
          : [...items, product],
      );
      setEditing(false);
      setSearch("");
      setCategory("all");
      setPage(1);
      toast.success("Demo: product saved in this session.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      const cat = categories.find((c) => c.id === categoryId);
      const basePayload = {
        name: name.trim(),
        categoryId: cat?._id ?? categoryId,
        price: Math.round(Number(price) * 100) / 100,
        description: description.trim(),
        veg,
        prepMinutes: Math.max(1, Number.parseInt(prepMinutes, 10) || 15),
        featured,
      };
      const draftPrimary = draftMediaAssets.find((asset) => asset.isPrimary);
      const draftGallery = draftMediaAssets.filter((asset) => !asset.isPrimary);
      const saved = current
        ? await adminMenuService.updateProduct(current._id ?? current.id, basePayload)
        : await adminMenuService.createProduct({
            ...basePayload,
            ...(draftPrimary ? { image: draftPrimary.secureUrl } : {}),
            ...(draftGallery.length > 0
              ? { gallery: draftGallery.map((asset) => asset.secureUrl) }
              : {}),
            ...(draftMediaAssets.length > 0 ? { mediaAssets: draftMediaAssets } : {}),
          });
      setProducts((items) =>
        current
          ? items.map((item) => (item.id === current.id || item._id === current._id ? saved : item))
          : [saved, ...items],
      );
      setDraftMediaAssets([]);
      setImageError("");
      setEditing(false);
      setSearch("");
      setCategory("all");
      setPage(1);
      toast.success(`Saved "${saved.name}" to menu.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save product.");
    } finally {
      setSaving(false);
    }
  }

  async function handleImageUpload(
    file: File | undefined,
    options: { role: "primary" | "gallery"; replacePublicId?: string; targetKey: string },
  ) {
    if (!file || uploadingImage || saving || !apiMode) return;
    setImageError("");

    const fileError = validateProductImageFile(file);
    if (fileError) {
      setImageError(fileError);
      toast.error(fileError);
      return;
    }

    const activeAssets = current ? (current.mediaAssets ?? []) : draftMediaAssets;
    const currentGalleryCount = activeAssets.filter((asset) => !asset.isPrimary).length;
    if (
      options.role === "gallery" &&
      !options.replacePublicId &&
      currentGalleryCount >= MAX_PRODUCT_GALLERY_IMAGES
    ) {
      const limitMsg = `A product can have at most ${MAX_PRODUCT_GALLERY_IMAGES} gallery images.`;
      setImageError(limitMsg);
      toast.error(limitMsg);
      return;
    }

    const previewUrl =
      typeof URL !== "undefined" && typeof URL.createObjectURL === "function"
        ? URL.createObjectURL(file)
        : "";
    if (previewUrl) {
      setLocalPreview({ targetKey: options.targetKey, url: previewUrl });
    }
    setUploadingTarget(options.targetKey);

    try {
      if (current) {
        const updated = await adminMenuService.uploadProductImage(current._id ?? current.id, file, {
          role: options.role,
          ...(options.replacePublicId ? { replacePublicId: options.replacePublicId } : {}),
        });
        setCurrent(updated);
        setProducts((items) =>
          items.map((p) => (p.id === updated.id || p._id === updated._id ? updated : p)),
        );
      } else {
        const uploaded = await adminMenuService.uploadDraftImage(file, {
          subfolder: name.trim() || "drafts",
        });
        const newAsset: ProductMediaAsset = {
          ...uploaded,
          isPrimary: options.role === "primary",
        };
        const previousPrimary =
          options.role === "primary"
            ? draftMediaAssets.find((asset) => asset.isPrimary)
            : undefined;
        const replaceId = options.replacePublicId ?? previousPrimary?.publicId;

        setDraftMediaAssets((prev) => {
          if (replaceId) {
            const exists = prev.some((asset) => asset.publicId === replaceId);
            if (exists) {
              return prev.map((asset) => (asset.publicId === replaceId ? newAsset : asset));
            }
          }
          return options.role === "primary" ? [newAsset, ...prev] : [...prev, newAsset];
        });

        if (replaceId && replaceId !== uploaded.publicId) {
          void adminMenuService.deleteDraftMedia(replaceId).catch(() => undefined);
        }
      }
      toast.success(
        options.role === "primary"
          ? "Primary image uploaded to Cloudinary."
          : "Gallery image uploaded to Cloudinary.",
      );
    } catch (err) {
      const message = err instanceof Error ? err.message : "Could not upload product image.";
      setImageError(message);
      toast.error(message);
    } finally {
      setUploadingTarget(null);
      setLocalPreview((prev) => (prev?.url === previewUrl ? null : prev));
      revokePreviewUrl(previewUrl);
    }
  }

  async function handleDeleteImage(publicId: string) {
    if (uploadingImage || saving || !apiMode) return;
    setImageError("");
    setUploadingTarget(`delete:${publicId}`);
    try {
      if (current) {
        const updated = await adminMenuService.deleteProductImage(
          current._id ?? current.id,
          publicId,
        );
        setCurrent(updated);
        setProducts((items) =>
          items.map((p) => (p.id === updated.id || p._id === updated._id ? updated : p)),
        );
      } else {
        await adminMenuService.deleteDraftMedia(publicId);
        setDraftMediaAssets((prev) => prev.filter((asset) => asset.publicId !== publicId));
      }
      toast.success("Image deleted from Cloudinary.");
    } catch (err) {
      const message = err instanceof Error ? err.message : "Could not delete image.";
      setImageError(message);
      toast.error(message);
    } finally {
      setUploadingTarget(null);
    }
  }

  async function handleAddGroup() {
    if (!current || !addonGroupName.trim() || !apiMode) return;
    try {
      const created = await adminMenuService.createAddOnGroup(current._id ?? current.id, {
        name: addonGroupName.trim(),
        required: false,
        minSelections: 0,
        maxSelections: 3,
      });
      setAddonGroupName("");
      setSelectedGroupId(created.id);
      await loadCatalog();
      const refreshed = (await adminMenuService.load()).products.find(
        (p) => p.id === current.id || p._id === current._id,
      );
      if (refreshed) setCurrent(refreshed);
      toast.success(`Added group "${created.name}".`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not create add-on group.");
    }
  }

  async function handleAddOption() {
    const groupId = selectedGroupId || current?.addOnGroups?.[0]?.id;
    const priceNum = Number(addonOptionPrice);
    if (
      !current ||
      !groupId ||
      !addonOptionName.trim() ||
      !Number.isFinite(priceNum) ||
      priceNum < 0
    ) {
      toast.error("Select a group and enter a valid option name & INR price.");
      return;
    }
    try {
      await adminMenuService.createAddOnOption(groupId, {
        name: addonOptionName.trim(),
        price: Math.round(priceNum * 100) / 100,
        available: true,
      });
      setAddonOptionName("");
      setAddonOptionPrice("");
      const refreshed = (await adminMenuService.load()).products.find(
        (p) => p.id === current.id || p._id === current._id,
      );
      if (refreshed) setCurrent(refreshed);
      toast.success("Add-on option saved.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not save add-on option.");
    }
  }

  return (
    <AdminShell active="menu">
      <header className="bg-light-surface-lowest border-b border-light-outline-variant px-gutter-lg py-gutter-md flex flex-wrap items-center justify-between gap-gutter-md">
        <h1 className="font-headline text-headline-md text-light-on-surface">Menu Management</h1>
        <div className="flex items-center gap-gutter-sm">
          <button
            type="button"
            onClick={() => openEditor()}
            className="min-h-11 px-gutter-lg py-gutter-sm rounded-full bg-primary-red text-light-on-primary font-label text-label-sm"
          >
            + Add New Product
          </button>
        </div>
      </header>
      <main className="p-gutter-lg flex flex-col gap-gutter-lg">
        <div className="flex flex-wrap gap-gutter-md">
          <input
            aria-label="Search menu"
            type="search"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search products..."
            className="rounded-md border border-light-outline-variant px-gutter-md py-gutter-sm"
          />
          <select
            aria-label="Filter category"
            value={category}
            onChange={(e) => {
              setCategory(e.target.value);
              setPage(1);
            }}
            className="rounded-md border border-light-outline-variant px-gutter-md py-gutter-sm"
          >
            <option value="all">All categories</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>
        {loadError && (
          <div
            role="alert"
            className="rounded-xl bg-light-surface-lowest p-gutter-md border border-error/30 flex items-center justify-between gap-gutter-md"
          >
            <span className="font-body text-body-sm text-error">{loadError}</span>
            <button
              type="button"
              onClick={() => void loadCatalog()}
              className="px-gutter-md py-1.5 rounded-full bg-primary-red text-light-on-primary font-label text-label-sm"
            >
              Retry
            </button>
          </div>
        )}
        {loading && <p role="status">Loading menu…</p>}
        {!loadError && visible.length > 0 && (
          <div
            id="menu-table-wrap"
            className="rounded-xl bg-light-surface-lowest border border-light-outline-variant shadow-sm overflow-x-auto"
          >
            <table className="w-full text-left border-collapse">
              <thead className="bg-light-surface-container">
                <tr>
                  <th className="px-gutter-lg py-gutter-md font-label text-label-sm text-light-on-surface-variant">
                    Product
                  </th>
                  <th className="px-gutter-lg py-gutter-md font-label text-label-sm text-light-on-surface-variant">
                    Category
                  </th>
                  <th className="px-gutter-lg py-gutter-md font-label text-label-sm text-light-on-surface-variant">
                    Type
                  </th>
                  <th className="px-gutter-lg py-gutter-md font-label text-label-sm text-light-on-surface-variant">
                    Price
                  </th>
                  <th className="px-gutter-lg py-gutter-md font-label text-label-sm text-light-on-surface-variant">
                    Availability
                  </th>
                  <th className="px-gutter-lg py-gutter-md font-label text-label-sm text-light-on-surface-variant">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-light-outline-variant">
                {paginated.items.map((product) => {
                  const primaryThumb =
                    product.mediaAssets?.find((a) => a.isPrimary)?.thumbnailUrl ||
                    product.mediaAssets?.find((a) => a.isPrimary)?.secureUrl ||
                    product.image;
                  return (
                    <tr key={product.id} className={product.available ? "" : "bg-light-surface"}>
                      <td className="px-gutter-lg py-gutter-md flex items-center gap-gutter-md">
                        <SafeImage
                          src={resolveImageUrl(primaryThumb)}
                          alt={product.name}
                          fallbackLabel={product.name}
                          width={48}
                          height={48}
                          loading="lazy"
                          className={`w-12 h-12 rounded-lg object-cover ${product.available ? "" : "opacity-60"}`}
                        />
                        <div>
                          <p
                            className={`font-title text-title-md ${product.available ? "" : "text-light-on-surface-variant"}`}
                          >
                            {product.name}
                          </p>
                          <p className="font-body text-body-sm text-light-on-surface-variant">
                            {product.description}
                          </p>
                        </div>
                      </td>
                      <td className="px-gutter-lg py-gutter-md font-body text-body-md">
                        {categories.find((c) => c.id === product.categoryId)?.name}
                      </td>
                      <td className="px-gutter-lg py-gutter-md">
                        <span
                          className={`whitespace-nowrap px-gutter-sm py-gutter-xs rounded-full ${product.veg ? "bg-light-secondary-container text-light-on-secondary-container" : "bg-light-primary-container text-light-on-primary-container"} font-label text-label-sm`}
                        >
                          {product.veg ? "Veg" : "Non-Veg"}
                        </span>
                      </td>
                      <td className="px-gutter-lg py-gutter-md tabular-nums font-bold">
                        {formatProductPrice(product)}
                      </td>
                      <td className="px-gutter-lg py-gutter-md">
                        <button
                          type="button"
                          aria-label={`Toggle availability for ${product.name}`}
                          aria-pressed={product.available}
                          onClick={() => {
                            const next = !product.available;
                            if (!apiMode) {
                              menuActions.setProductAvailability(product.id, next);
                              setProducts((items) =>
                                items.map((p) =>
                                  p.id === product.id ? { ...p, available: next } : p,
                                ),
                              );
                              return;
                            }
                            void adminMenuService
                              .setProductAvailability(product._id ?? product.id, next)
                              .then((updated) => {
                                menuActions.setProductAvailability(product.id, updated.available);
                                setProducts((items) =>
                                  items.map((p) => (p.id === product.id ? updated : p)),
                                );
                                toast.success(
                                  `${updated.name} marked ${updated.available ? "available" : "unavailable"}.`,
                                );
                              })
                              .catch((err) => {
                                toast.error(
                                  err instanceof Error
                                    ? err.message
                                    : "Could not update product availability.",
                                );
                              });
                          }}
                          className={`min-h-11 px-gutter-md py-gutter-xs rounded-full ${product.available ? "bg-success text-on-success" : "bg-error text-on-error"} font-label text-label-sm`}
                        >
                          {product.available ? "Available" : "Unavailable"}
                        </button>
                      </td>
                      <td className="px-gutter-lg py-gutter-md">
                        <div className="flex items-center gap-gutter-sm">
                          <button
                            type="button"
                            onClick={() => openEditor(product)}
                            className="min-w-11 min-h-11 px-gutter-sm inline-flex items-center justify-center rounded-md font-label text-label-sm text-light-primary hover:bg-light-surface-container"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              if (!window.confirm(`Delete ${product.name}?`)) return;
                              if (!apiMode) {
                                setProducts((items) => items.filter((p) => p.id !== product.id));
                                return;
                              }
                              void adminMenuService
                                .deleteProduct(product._id ?? product.id)
                                .then(() => {
                                  setProducts((items) => items.filter((p) => p.id !== product.id));
                                  toast.success(`Deleted "${product.name}".`);
                                })
                                .catch((err) => {
                                  toast.error(
                                    err instanceof Error
                                      ? err.message
                                      : "Could not delete product.",
                                  );
                                });
                            }}
                            className="min-h-11 px-gutter-sm inline-flex items-center rounded-md font-label text-label-sm text-error hover:bg-light-primary-container"
                          >
                            Delete
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <div className="px-gutter-lg pb-gutter-md">
              <PaginationControls
                page={paginated.page}
                pageSize={paginated.pageSize}
                totalItems={paginated.totalItems}
                totalPages={paginated.totalPages}
                startIndex={paginated.startIndex}
                endIndex={paginated.endIndex}
                onPageChange={setPage}
                onPageSizeChange={setPageSize}
                itemLabel="products"
              />
            </div>
          </div>
        )}
        {/* Empty Menu State */}
        {!loading && visible.length === 0 && (
          <div
            id="menu-empty"
            className=" rounded-2xl bg-light-surface-lowest p-section-lg text-center border border-light-outline-variant"
          >
            <h2 className="font-headline text-headline-md text-light-on-surface">
              No Menu Items Found
            </h2>
            <p className="font-body text-body-md text-light-on-surface-variant mt-gutter-xs">
              Add your first dish to publish it to the House of Munch storefront.
            </p>
            <button
              type="button"
              onClick={() => openEditor()}
              className="mt-gutter-md px-gutter-xl py-gutter-sm rounded-full bg-primary-red text-light-on-primary font-label text-label-lg"
            >
              + Add Product
            </button>
          </div>
        )}
      </main>
      {/* Add / Edit Product Modal */}
      <OrdersModal
        open={editing}
        onClose={closeEditor}
        id="product-modal"
        label="Add / Edit Menu Product"
      >
        <form
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            void save();
          }}
          className="max-w-lg w-full max-h-[90vh] overflow-y-auto rounded-2xl bg-light-surface-lowest p-gutter-xl shadow-2xl flex flex-col gap-gutter-md"
        >
          <h2 className="font-headline text-headline-md text-light-on-surface">
            Add / Edit Menu Product
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
            <label className="flex flex-col gap-gutter-xs sm:col-span-2">
              <span className="font-label text-label-sm">Product Name</span>
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                maxLength={120}
                required
                type="text"
                placeholder="Double Smash Melt"
                className="rounded-md border border-light-outline-variant px-gutter-md py-gutter-sm"
              />
            </label>
            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-sm">Category</span>
              <select
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value as Product["categoryId"])}
                className="rounded-md border border-light-outline-variant px-gutter-md py-gutter-sm"
              >
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-sm">Price (₹)</span>
              <input
                type="number"
                min="0.01"
                step="0.01"
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                className="rounded-md border border-light-outline-variant px-gutter-md py-gutter-sm"
              />
            </label>
            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-sm">Prep Time (mins)</span>
              <input
                type="number"
                min="1"
                max="180"
                value={prepMinutes}
                onChange={(e) => setPrepMinutes(e.target.value)}
                className="rounded-md border border-light-outline-variant px-gutter-md py-gutter-sm"
              />
            </label>
            <div className="flex flex-wrap items-center gap-gutter-md pt-gutter-sm">
              <label className="inline-flex items-center gap-gutter-xs font-label text-label-sm">
                <input type="checkbox" checked={veg} onChange={(e) => setVeg(e.target.checked)} />
                <span>Vegetarian</span>
              </label>
              <label className="inline-flex items-center gap-gutter-xs font-label text-label-sm">
                <input
                  type="checkbox"
                  checked={featured}
                  onChange={(e) => setFeatured(e.target.checked)}
                />
                <span>Featured</span>
              </label>
            </div>
            <label className="flex flex-col gap-gutter-xs sm:col-span-2">
              <span className="font-label text-label-sm">Description</span>
              <textarea
                maxLength={2000}
                required
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="rounded-md border border-light-outline-variant px-gutter-md py-gutter-sm"
              />
            </label>
          </div>
          {(() => {
            const activeAssets = current ? (current.mediaAssets ?? []) : draftMediaAssets;
            const primaryAsset = activeAssets.find((asset) => asset.isPrimary);
            const galleryAssets = activeAssets.filter((asset) => !asset.isPrimary);
            const primarySrc =
              localPreview?.targetKey === "primary"
                ? localPreview.url
                : primaryAsset
                  ? primaryAsset.thumbnailUrl || primaryAsset.secureUrl
                  : current?.image
                    ? resolveImageUrl(current.image)
                    : "";
            const primaryDims =
              primaryAsset?.width && primaryAsset?.height
                ? `${primaryAsset.width}×${primaryAsset.height}`
                : "";
            const primaryMeta = [
              primaryAsset?.format?.toUpperCase(),
              primaryDims,
              formatFileBytes(primaryAsset?.bytes),
            ]
              .filter(Boolean)
              .join(" • ");

            return (
              <div className="border-t border-light-outline-variant pt-gutter-md flex flex-col gap-gutter-md">
                <div className="flex flex-col gap-gutter-xs">
                  <div className="flex flex-wrap items-center justify-between gap-gutter-xs">
                    <span className="font-title text-title-sm text-light-on-surface">
                      Product Images
                    </span>
                    <span className="font-body text-body-sm text-light-on-surface-variant">
                      JPEG, PNG, WebP, AVIF • Max 5 MB
                    </span>
                  </div>
                  <p className="font-body text-body-sm text-light-on-surface-variant">
                    {!apiMode
                      ? "Cloudinary upload requires the NestJS backend API (VITE_API_BASE_URL)."
                      : current
                        ? "Primary and gallery changes upload to Cloudinary and save directly to this product."
                        : "Images upload to Cloudinary now and attach when you save this dish."}
                  </p>
                </div>

                {apiMode ? (
                  <>
                    {/* Primary Product Image */}
                    <div className="rounded-xl border border-light-outline-variant bg-light-surface p-gutter-sm flex flex-col sm:flex-row sm:items-center gap-gutter-md">
                      <div className="w-24 h-24 shrink-0 rounded-lg border border-light-outline-variant bg-light-surface-lowest overflow-hidden flex items-center justify-center">
                        {primarySrc ? (
                          <img
                            src={primarySrc}
                            alt={`${name.trim() || current?.name || "Product"} primary preview`}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <span className="px-2 text-center font-body text-body-sm text-light-on-surface-variant">
                            No primary image
                          </span>
                        )}
                      </div>
                      <div className="flex-1 min-w-0 flex flex-col gap-gutter-xs">
                        <div className="flex items-center gap-gutter-xs">
                          <span className="font-label text-label-md text-light-on-surface">
                            Primary Image
                          </span>
                          {localPreview?.targetKey === "primary" ? (
                            <span className="px-2 py-0.5 rounded-full bg-light-surface-container font-label text-label-sm text-light-on-surface-variant">
                              Uploading...
                            </span>
                          ) : primaryAsset ? (
                            <span className="px-2 py-0.5 rounded-full bg-light-secondary-container font-label text-label-sm text-light-on-secondary-container">
                              Uploaded
                            </span>
                          ) : null}
                        </div>
                        {primaryMeta ? (
                          <span className="font-body text-body-sm text-light-on-surface-variant">
                            {primaryMeta}
                          </span>
                        ) : (
                          <span className="font-body text-body-sm text-light-on-surface-variant">
                            Displayed on menu cards, storefront, and product hero.
                          </span>
                        )}
                        <div className="flex flex-wrap items-center gap-gutter-xs pt-1">
                          <input
                            id="product-primary-image-input"
                            type="file"
                            aria-label="Upload primary product image"
                            accept={PRODUCT_IMAGE_ACCEPT_ATTR}
                            disabled={uploadingImage || saving}
                            onChange={(e) => {
                              const file = e.target.files?.[0];
                              void handleImageUpload(file, {
                                role: "primary",
                                ...(primaryAsset ? { replacePublicId: primaryAsset.publicId } : {}),
                                targetKey: "primary",
                              });
                              e.target.value = "";
                            }}
                            className="sr-only"
                          />
                          <label
                            htmlFor="product-primary-image-input"
                            className={`inline-flex items-center justify-center min-h-9 px-gutter-md py-gutter-xs rounded-full bg-light-surface-container font-label text-label-sm ${
                              uploadingImage || saving
                                ? "opacity-50 pointer-events-none"
                                : "cursor-pointer hover:bg-light-surface-high"
                            }`}
                          >
                            {uploadingTarget === "primary"
                              ? "Uploading..."
                              : primaryAsset || current?.image
                                ? "Replace Primary"
                                : "Upload Primary Image"}
                          </label>
                          {primaryAsset ? (
                            <button
                              type="button"
                              disabled={uploadingImage || saving}
                              onClick={() => void handleDeleteImage(primaryAsset.publicId)}
                              className="min-h-9 px-gutter-md py-gutter-xs rounded-full border border-error text-error font-label text-label-sm disabled:opacity-50"
                            >
                              {uploadingTarget === `delete:${primaryAsset.publicId}`
                                ? "Removing..."
                                : "Remove Primary"}
                            </button>
                          ) : null}
                        </div>
                      </div>
                    </div>

                    {/* Optional Gallery Images */}
                    <div className="flex flex-col gap-gutter-xs">
                      <div className="flex flex-wrap items-center justify-between gap-gutter-xs">
                        <span className="font-label text-label-md text-light-on-surface">
                          Gallery Images ({galleryAssets.length}/{MAX_PRODUCT_GALLERY_IMAGES})
                        </span>
                        <div>
                          <input
                            id="product-gallery-image-input"
                            type="file"
                            aria-label="Add gallery product image"
                            accept={PRODUCT_IMAGE_ACCEPT_ATTR}
                            disabled={
                              uploadingImage ||
                              saving ||
                              galleryAssets.length >= MAX_PRODUCT_GALLERY_IMAGES
                            }
                            onChange={(e) => {
                              const file = e.target.files?.[0];
                              void handleImageUpload(file, {
                                role: "gallery",
                                targetKey: "gallery-add",
                              });
                              e.target.value = "";
                            }}
                            className="sr-only"
                          />
                          <label
                            htmlFor="product-gallery-image-input"
                            className={`inline-flex items-center justify-center min-h-9 px-gutter-md py-gutter-xs rounded-full bg-light-surface-container font-label text-label-sm ${
                              uploadingImage ||
                              saving ||
                              galleryAssets.length >= MAX_PRODUCT_GALLERY_IMAGES
                                ? "opacity-50 pointer-events-none"
                                : "cursor-pointer hover:bg-light-surface-high"
                            }`}
                          >
                            {uploadingTarget === "gallery-add"
                              ? "Uploading..."
                              : "+ Add Gallery Image"}
                          </label>
                        </div>
                      </div>

                      <input
                        ref={replaceInputRef}
                        type="file"
                        aria-label="Replace gallery image"
                        accept={PRODUCT_IMAGE_ACCEPT_ATTR}
                        disabled={uploadingImage || saving}
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          const targetPublicId = pendingReplacePublicIdRef.current ?? undefined;
                          pendingReplacePublicIdRef.current = null;
                          if (file && targetPublicId) {
                            void handleImageUpload(file, {
                              role: "gallery",
                              replacePublicId: targetPublicId,
                              targetKey: `replace:${targetPublicId}`,
                            });
                          }
                          e.target.value = "";
                        }}
                        className="sr-only"
                      />

                      {galleryAssets.length > 0 ? (
                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-gutter-sm">
                          {galleryAssets.map((asset, index) => {
                            const replaceKey = `replace:${asset.publicId}`;
                            const previewSrc =
                              localPreview?.targetKey === replaceKey
                                ? localPreview.url
                                : asset.thumbnailUrl || asset.secureUrl;
                            return (
                              <div
                                key={asset.publicId}
                                className="rounded-lg border border-light-outline-variant bg-light-surface p-1.5 flex flex-col gap-1"
                              >
                                <img
                                  src={previewSrc}
                                  alt={`${name.trim() || current?.name || "Product"} gallery ${index + 1}`}
                                  className="w-full h-20 object-cover rounded"
                                />
                                <div className="flex items-center justify-between gap-1">
                                  <button
                                    type="button"
                                    disabled={uploadingImage || saving}
                                    onClick={() => {
                                      pendingReplacePublicIdRef.current = asset.publicId;
                                      replaceInputRef.current?.click();
                                    }}
                                    className="text-body-sm font-label text-light-on-surface hover:underline disabled:opacity-50"
                                  >
                                    {uploadingTarget === replaceKey ? "Replacing..." : "Replace"}
                                  </button>
                                  <button
                                    type="button"
                                    disabled={uploadingImage || saving}
                                    onClick={() => void handleDeleteImage(asset.publicId)}
                                    className="text-body-sm font-label text-error hover:underline disabled:opacity-50"
                                  >
                                    Remove
                                  </button>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      ) : (
                        <p className="font-body text-body-sm text-light-on-surface-variant">
                          No gallery images added.
                        </p>
                      )}
                    </div>

                    {uploadingImage ? (
                      <p role="status" className="text-body-sm text-light-on-surface-variant">
                        Uploading image to Cloudinary...
                      </p>
                    ) : null}
                    {imageError ? (
                      <p role="alert" className="text-body-sm text-error">
                        {imageError}
                      </p>
                    ) : null}
                  </>
                ) : null}

                {apiMode && current ? (
                  <div className="border-t border-light-outline-variant pt-gutter-sm flex flex-col gap-gutter-xs">
                    <span className="font-label text-label-sm">Add-on Groups &amp; Options</span>
                    {current.addOnGroups?.map((grp) => (
                      <div
                        key={grp.id}
                        className="rounded-lg bg-light-surface p-gutter-sm flex flex-col gap-1"
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-label text-label-sm">{grp.name}</span>
                          <button
                            type="button"
                            onClick={() =>
                              void adminMenuService
                                .deleteAddOnGroup(grp.id)
                                .then(() => adminMenuService.load())
                                .then((res) => {
                                  const found = res.products.find(
                                    (p) => p.id === current.id || p._id === current._id,
                                  );
                                  if (found) setCurrent(found);
                                  toast.success("Add-on group deleted.");
                                })
                                .catch((err) =>
                                  toast.error(
                                    err instanceof Error ? err.message : "Could not delete group.",
                                  ),
                                )
                            }
                            className="text-body-sm text-error hover:underline"
                          >
                            Delete Group
                          </button>
                        </div>
                        {grp.options.map((opt) => (
                          <div
                            key={opt.id}
                            className="flex items-center justify-between text-body-sm"
                          >
                            <span>
                              {opt.name} (+{formatMoney(opt.price)})
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                void adminMenuService
                                  .deleteAddOnOption(opt.id)
                                  .then(() => adminMenuService.load())
                                  .then((res) => {
                                    const found = res.products.find(
                                      (p) => p.id === current.id || p._id === current._id,
                                    );
                                    if (found) setCurrent(found);
                                    toast.success("Option removed.");
                                  })
                              }
                              className="text-error hover:underline"
                            >
                              Remove
                            </button>
                          </div>
                        ))}
                      </div>
                    ))}
                    <div className="flex gap-gutter-xs mt-1">
                      <input
                        type="text"
                        placeholder="New group name (e.g. Cheese)"
                        value={addonGroupName}
                        onChange={(e) => setAddonGroupName(e.target.value)}
                        className="flex-1 rounded-md border border-light-outline-variant px-gutter-sm py-1 text-body-sm"
                      />
                      <button
                        type="button"
                        onClick={() => void handleAddGroup()}
                        className="px-gutter-md py-1 rounded-full bg-light-surface-container font-label text-label-sm"
                      >
                        + Group
                      </button>
                    </div>
                    {current.addOnGroups && current.addOnGroups.length > 0 ? (
                      <div className="flex flex-wrap gap-gutter-xs mt-1">
                        <select
                          aria-label="Target add-on group"
                          value={selectedGroupId || current.addOnGroups[0]?.id || ""}
                          onChange={(e) => setSelectedGroupId(e.target.value)}
                          className="rounded-md border border-light-outline-variant px-gutter-sm py-1 text-body-sm"
                        >
                          {current.addOnGroups.map((grp) => (
                            <option key={grp.id} value={grp.id}>
                              {grp.name}
                            </option>
                          ))}
                        </select>
                        <input
                          type="text"
                          placeholder="Option name"
                          value={addonOptionName}
                          onChange={(e) => setAddonOptionName(e.target.value)}
                          className="flex-1 rounded-md border border-light-outline-variant px-gutter-sm py-1 text-body-sm"
                        />
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          placeholder="₹"
                          value={addonOptionPrice}
                          onChange={(e) => setAddonOptionPrice(e.target.value)}
                          className="w-20 rounded-md border border-light-outline-variant px-gutter-sm py-1 text-body-sm"
                        />
                        <button
                          type="button"
                          onClick={() => void handleAddOption()}
                          className="px-gutter-md py-1 rounded-full bg-primary-yellow text-light-on-secondary font-label text-label-sm"
                        >
                          + Option
                        </button>
                      </div>
                    ) : null}
                  </div>
                ) : null}
              </div>
            );
          })()}
          {error && (
            <p role="alert" className="text-error font-body text-body-sm">
              {error}
            </p>
          )}
          <div className="flex justify-end gap-gutter-sm pt-gutter-sm">
            <button
              type="button"
              disabled={saving || uploadingImage}
              onClick={closeEditor}
              className="px-gutter-lg py-gutter-sm rounded-full bg-light-surface-container font-label text-label-lg disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving || uploadingImage}
              className="px-gutter-lg py-gutter-sm rounded-full bg-primary-red text-light-on-primary font-label text-label-lg disabled:opacity-60"
            >
              {saving ? "Saving..." : "Save Product"}
            </button>
          </div>
        </form>
      </OrdersModal>
    </AdminShell>
  );
}
