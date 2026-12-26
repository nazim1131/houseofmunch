import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import { AdminShell } from "@/components/layout/AdminShell";
import { toast } from "sonner";
import { OrdersModal } from "@/components/admin/OrdersModal";
import { shouldUseBackendApi } from "@/services/api";
import { adminMenuService } from "@/services/admin-menu-service";
import type { AdminCategory } from "@/services/admin-menu-service";
import { menuActions } from "@/stores/menu-store";
import type { Product } from "@/types";
import { resolveImageUrl } from "@/lib/images";
import { paginateItems } from "@/lib/pagination";
import { PaginationControls } from "@/components/common/PaginationControls";
import { SafeImage } from "@/components/common/SafeImage";
import { privateHead } from "@/lib/seo";

export const Route = createFileRoute("/admin/categories")({
  head: () =>
    privateHead(
      "Admin — Categories Management | House of Munch",
      "Manage House of Munch categories in the owner admin portal.",
    ),
  component: Page,
});
function Page() {
  const apiMode = shouldUseBackendApi();
  const [categories, setCategories] = useState<AdminCategory[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(6);

  const loadCategories = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const { categories: c, products: p } = await adminMenuService.load();
      setCategories(c.map((item) => ({ ...item })));
      setProducts(p);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : "Unable to load categories.");
      toast.error("Unable to load categories.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadCategories();
  }, [loadCategories]);

  const filtered = categories.filter((c) =>
    `${c.name} ${c.displayName}`.toLowerCase().includes(search.trim().toLowerCase()),
  );
  const paginated = paginateItems(filtered, page, pageSize);
  const [dragged, setDragged] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [current, setCurrent] = useState<AdminCategory | null>(null);
  const [name, setName] = useState("");
  const [position, setPosition] = useState("1");
  const [active, setActive] = useState(true);
  const [error, setError] = useState("");
  async function reorder(id: string, index: number) {
    const target = categories.find((c) => c.id === id);
    if (!target || index < 0 || index >= categories.length) return;
    if (!apiMode) {
      setCategories((items) => {
        const next = [...items];
        const from = next.findIndex((c) => c.id === id);
        if (from < 0 || index < 0 || index >= next.length) return items;
        const [item] = next.splice(from, 1);
        if (item) next.splice(index, 0, item);
        return next;
      });
      return;
    }
    try {
      await adminMenuService.setCategoryOrder(target._id ?? target.id, index + 1);
      await loadCategories();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not reorder category.");
    }
  }
  function openEditor(category?: AdminCategory) {
    setCurrent(category ?? null);
    setName(category?.name ?? "");
    setPosition(
      String(
        category ? categories.findIndex((c) => c.id === category.id) + 1 : categories.length + 1,
      ),
    );
    setActive(category?.active ?? true);
    setError("");
    setEditing(true);
  }
  async function save() {
    if (saving) return;
    const validation = adminMenuService.validateCategory(name, position, categories, current);
    if (validation) {
      setError(validation);
      return;
    }
    if (!apiMode) {
      const category = adminMenuService.categoryFromDraft(name, active, current);
      setCategories((items) => {
        const next = items.filter((item) => item.id !== category.id);
        next.splice(Number(position) - 1, 0, category);
        return next;
      });
      setEditing(false);
      toast.success("Demo: category saved in this session.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      const payload = {
        name: name.trim(),
        displayName: name.trim(),
        displayOrder: Number(position),
        active,
      };
      if (current) {
        await adminMenuService.updateCategory(current._id ?? current.id, payload);
      } else {
        await adminMenuService.createCategory(payload);
      }
      setEditing(false);
      toast.success(`Saved category "${payload.name}".`);
      await loadCategories();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save category.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <AdminShell active="categories">
      <header className="bg-light-surface-lowest border-b border-light-outline-variant px-gutter-lg py-gutter-md flex flex-wrap items-center justify-between gap-gutter-md">
        <h1 className="font-headline text-headline-md text-light-on-surface">
          Categories Management
        </h1>
        <div className="flex flex-wrap items-center gap-gutter-sm">
          <input
            aria-label="Search categories"
            type="search"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search categories..."
            className="min-h-11 rounded-full border border-light-outline-variant px-gutter-md py-gutter-xs font-body text-body-sm"
          />
          <button
            type="button"
            onClick={() => openEditor()}
            className="min-h-11 px-gutter-lg py-gutter-sm rounded-full bg-primary-red text-light-on-primary font-label text-label-sm"
          >
            + Create Category
          </button>
        </div>
      </header>
      <main className="p-gutter-lg flex flex-col gap-gutter-lg">
        {loadError ? (
          <div
            role="alert"
            className="rounded-xl bg-light-surface-lowest p-gutter-md border border-error/30 flex items-center justify-between gap-gutter-md"
          >
            <span className="font-body text-body-sm text-error">{loadError}</span>
            <button
              type="button"
              onClick={() => void loadCategories()}
              className="px-gutter-md py-1.5 rounded-full bg-primary-red text-light-on-primary font-label text-label-sm"
            >
              Retry
            </button>
          </div>
        ) : loading ? (
          <p role="status" className="font-body text-body-md text-light-on-surface-variant">
            Loading categories…
          </p>
        ) : filtered.length === 0 ? (
          <div
            role="status"
            className="rounded-xl bg-light-surface-lowest p-gutter-xl border border-light-outline-variant text-center"
          >
            <p className="font-title text-title-md text-light-on-surface">No categories found</p>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-gutter-lg">
              {paginated.items.map((category) => {
                const index = categories.findIndex((c) => c.id === category.id);
                return (
                  <article
                    key={category.id}
                    draggable
                    onDragStart={() => setDragged(category.id)}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => {
                      e.preventDefault();
                      if (dragged) void reorder(dragged, index);
                      setDragged(null);
                    }}
                    className="rounded-xl bg-light-surface-lowest p-gutter-md border border-light-outline-variant shadow-sm flex flex-col gap-gutter-md"
                  >
                    <SafeImage
                      src={resolveImageUrl(category.image)}
                      alt={category.name}
                      fallbackLabel={category.name}
                      width={360}
                      height={144}
                      loading="lazy"
                      className="w-full h-36 object-cover rounded-lg"
                    />
                    <div className="flex items-center justify-between">
                      <div>
                        <h2 className="font-title text-title-lg">{category.name}</h2>
                        <p className="font-body text-body-sm text-light-on-surface-variant">
                          Display Order: #{index + 1} • {category.itemCount} items
                        </p>
                      </div>
                      <button
                        type="button"
                        aria-label={`Toggle ${category.name}`}
                        aria-pressed={category.active}
                        onClick={() => {
                          const next = !category.active;
                          if (!apiMode) {
                            menuActions.setCategoryActive(category.id, next);
                            setCategories((items) =>
                              items.map((c) => (c.id === category.id ? { ...c, active: next } : c)),
                            );
                            return;
                          }
                          void adminMenuService
                            .setCategoryStatus(category._id ?? category.id, next)
                            .then((updated) => {
                              menuActions.setCategoryActive(category.id, updated.active);
                              setCategories((items) =>
                                items.map((c) => (c.id === category.id ? updated : c)),
                              );
                              toast.success(
                                `${updated.name} ${updated.active ? "activated" : "deactivated"}.`,
                              );
                            })
                            .catch((err) => {
                              toast.error(
                                err instanceof Error
                                  ? err.message
                                  : "Could not update category status.",
                              );
                            });
                        }}
                        className={`min-h-11 px-gutter-md py-gutter-xs rounded-full ${category.active ? "bg-success text-on-success" : "bg-light-surface-container-high text-light-on-surface-variant"} font-label text-label-sm`}
                      >
                        {category.active ? "Active" : "Inactive"}
                      </button>
                    </div>
                    <div className="flex justify-end gap-gutter-xs pt-gutter-xs border-t border-light-outline-variant">
                      <button
                        type="button"
                        disabled={index <= 0}
                        aria-label={`Move ${category.name} up`}
                        onClick={() => void reorder(category.id, index - 1)}
                        className="min-w-11 min-h-11 inline-flex items-center justify-center rounded-md font-label text-label-sm text-light-primary hover:bg-light-surface-container disabled:opacity-40"
                      >
                        ↑
                      </button>
                      <button
                        type="button"
                        disabled={index === categories.length - 1}
                        aria-label={`Move ${category.name} down`}
                        onClick={() => void reorder(category.id, index + 1)}
                        className="min-w-11 min-h-11 inline-flex items-center justify-center rounded-md font-label text-label-sm text-light-primary hover:bg-light-surface-container disabled:opacity-40"
                      >
                        ↓
                      </button>
                      <button
                        type="button"
                        onClick={() => openEditor(category)}
                        className="min-w-11 min-h-11 px-gutter-sm inline-flex items-center justify-center rounded-md font-label text-label-sm text-light-primary hover:bg-light-surface-container"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (!window.confirm(`Delete ${category.name}?`)) return;
                          if (!apiMode) {
                            setCategories((items) => items.filter((c) => c.id !== category.id));
                            return;
                          }
                          void adminMenuService
                            .deleteCategory(category._id ?? category.id)
                            .then(() => {
                              setCategories((items) => items.filter((c) => c.id !== category.id));
                              toast.success(`Deleted "${category.name}".`);
                            })
                            .catch((err) => {
                              toast.error(
                                err instanceof Error ? err.message : "Could not delete category.",
                              );
                            });
                        }}
                        className="min-h-11 px-gutter-sm inline-flex items-center rounded-md font-label text-label-sm text-error hover:bg-light-primary-container"
                      >
                        Delete
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
            <PaginationControls
              page={paginated.page}
              pageSize={paginated.pageSize}
              totalItems={paginated.totalItems}
              totalPages={paginated.totalPages}
              startIndex={paginated.startIndex}
              endIndex={paginated.endIndex}
              onPageChange={setPage}
              onPageSizeChange={setPageSize}
              pageSizeOptions={[3, 6, 12, 24]}
              itemLabel="categories"
            />
          </>
        )}
      </main>
      <OrdersModal
        open={editing}
        onClose={() => setEditing(false)}
        id="category-modal"
        label="Create or edit category"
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
            {current ? "Edit Category" : "Create Category"}
          </h2>
          <label className="flex flex-col gap-gutter-xs">
            <span className="font-label text-label-sm">Category Name</span>
            <input
              maxLength={80}
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="rounded-md border border-light-outline-variant px-gutter-md py-gutter-sm"
            />
          </label>
          <label className="flex flex-col gap-gutter-xs">
            <span className="font-label text-label-sm">Display Order</span>
            <input
              type="number"
              min="1"
              max={categories.length + (current ? 0 : 1)}
              value={position}
              onChange={(e) => setPosition(e.target.value)}
              className="rounded-md border border-light-outline-variant px-gutter-md py-gutter-sm"
            />
          </label>
          <label className="flex items-center gap-gutter-sm">
            <input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} />
            Active
          </label>
          {error && (
            <p role="alert" className="text-error font-body text-body-sm">
              {error}
            </p>
          )}
          <div className="flex justify-end gap-gutter-sm">
            <button
              type="button"
              onClick={() => setEditing(false)}
              className="px-gutter-lg py-gutter-sm rounded-full bg-light-surface-container font-label text-label-lg"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-gutter-lg py-gutter-sm rounded-full bg-primary-red text-light-on-primary font-label text-label-lg disabled:opacity-60"
            >
              {saving ? "Saving..." : "Save Category"}
            </button>
          </div>
        </form>
      </OrdersModal>
    </AdminShell>
  );
}
