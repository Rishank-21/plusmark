"use client";

import { useMemo, useState } from "react";
import { ArrowDown, ArrowUp, FolderPlus, Layers, Package, Plus, Search, Trash2 } from "lucide-react";
import { Input, Pick, Pill } from "@/components/admin/kit";
import { Button } from "@/components/ui/Button";
import { db } from "@/lib/backend/admin";
import { kindDisplayLabel } from "@/lib/collection-meta";
import { classNames } from "@/lib/format";
import { makeNavId, type HeaderNavChildItem } from "@/lib/header-nav";
import { imageUrl } from "@/lib/media";
import { internalProductSlug, productPath } from "@/lib/product-urls";
import { useToast } from "@/state/toast";
import type { CollectionGroupKind } from "@/types";

export interface CatalogLookupProduct {
  id: string;
  slug: string;
  name: string;
  categoryId: string;
  seriesId: string | null;
  published: boolean;
  image: string | null;
  skus: string[];
  minPriceInr: number | null;
}

export interface CatalogLookupCategory {
  id: string;
  parentId: string | null;
  name: string;
  description: string | null;
  image: string | null;
  active: boolean;
  sortOrder: number;
}

export interface CatalogLookupSeries {
  id: string;
  name: string;
  kind: CollectionGroupKind;
  blurb: string | null;
  surface: string;
  image: string | null;
}

export function AdminThumb({ image, products }: { image: string | null; products: CatalogLookupProduct[] }) {
  const [failed, setFailed] = useState(false);

  const resolved = useMemo(() => {
    if (!image) return null;
    if (image.startsWith("product:")) {
      const slug = image.slice("product:".length).trim();
      return products.find((p) => p.slug === slug)?.image ?? null;
    }
    return image;
  }, [image, products]);

  if (!resolved || failed) {
    return (
      <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-subtle text-muted">
        <Layers className="size-4" aria-hidden />
      </span>
    );
  }

  return (
    <span className="size-10 shrink-0 overflow-hidden rounded-xl bg-surface">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={imageUrl(resolved, { fit: "fill", width: 80, height: 80 })}
        alt=""
        referrerPolicy="no-referrer"
        className="size-full object-contain"
        onError={() => setFailed(true)}
      />
    </span>
  );
}

/** Direct selector for any storefront destination (Category, Collection/Series, Product, or Core page) without typing URLs. */
export function CatalogDestinationSelect({
  label,
  value,
  categories,
  series,
  products,
  onSelect
}: {
  label: string;
  value: string;
  categories: CatalogLookupCategory[];
  series: CatalogLookupSeries[];
  products: CatalogLookupProduct[];
  onSelect: (picked: { label: string; href: string; categoryId: string | null; image: string | null }) => void;
}) {
  const [productSearch, setProductSearch] = useState("");
  const topCategories = useMemo(() => categories.filter((c) => !c.parentId), [categories]);
  const childCategories = useMemo(() => categories.filter((c) => Boolean(c.parentId)), [categories]);
  const parentNameMap = useMemo(() => new Map(topCategories.map((c) => [c.id, c.name])), [topCategories]);

  const knownValue = useMemo(() => {
    if (value === "/shop" || value === "/collections" || value === "/contact") return value;
    if (topCategories.some((c) => `/shop/${c.id}` === value)) return value;
    if (childCategories.some((c) => c.parentId && `/shop/${c.parentId}/${c.id}` === value)) return value;
    if (series.some((s) => `/collections/${s.id}` === value)) return value;
    if (products.some((p) => productPath(p.slug) === value || `/product/${p.slug}` === value)) {
      const matched = products.find((p) => productPath(p.slug) === value || `/product/${p.slug}` === value);
      if (matched) return productPath(matched.slug);
    }
    return "__custom__";
  }, [value, topCategories, childCategories, series, products]);

  const handleHrefChange = (href: string) => {
    if (!href || href === "__custom__") return;
    if (href === "/shop") {
      onSelect({ label: "All products", href, categoryId: null, image: null });
      return;
    }
    if (href === "/collections") {
      onSelect({ label: "Collections & Series", href, categoryId: null, image: null });
      return;
    }
    if (href === "/contact") {
      onSelect({ label: "Contact", href, categoryId: null, image: null });
      return;
    }
    const top = topCategories.find((c) => `/shop/${c.id}` === href);
    if (top) {
      onSelect({ label: top.name, href, categoryId: top.id, image: top.image });
      return;
    }
    const sub = childCategories.find((c) => c.parentId && `/shop/${c.parentId}/${c.id}` === href);
    if (sub) {
      onSelect({ label: sub.name, href, categoryId: sub.parentId, image: sub.image });
      return;
    }
    const ser = series.find((s) => `/collections/${s.id}` === href);
    if (ser) {
      onSelect({ label: ser.name, href, categoryId: null, image: ser.image });
      return;
    }
    const rawSlugMatch = href.match(/^\/product\/([^/?#]+)/);
    const prod = rawSlugMatch
      ? products.find((p) => p.slug === rawSlugMatch[1] || p.slug === internalProductSlug(rawSlugMatch[1]))
      : undefined;
    if (prod) {
      onSelect({ label: prod.name, href: productPath(prod.slug), categoryId: prod.categoryId, image: prod.image ? `product:${prod.slug}` : null });
    }
  };

  const filteredProducts = useMemo(() => {
    const q = productSearch.trim().toLowerCase();
    return products
      .filter((p) => !q || p.name.toLowerCase().includes(q) || p.slug.toLowerCase().includes(q))
      .slice(0, 60);
  }, [products, productSearch]);

  return (
    <div className="flex flex-col gap-1.5">
      <Pick
        label={label}
        value={knownValue}
        onChange={handleHrefChange}
        options={[
          ...(knownValue === "__custom__" ? ([["__custom__", `Current: ${value}`]] as [string, string][]) : []),
          ["/shop", "Page: All products"],
          ["/collections", "Page: Collections & Series"],
          ["/contact", "Page: Contact"],
          ...topCategories.map((c) => [`/shop/${c.id}`, `Category: ${c.name}`] as [string, string]),
          ...childCategories.map(
            (c) => [`/shop/${c.parentId}/${c.id}`, `Subcategory: ${parentNameMap.get(c.parentId ?? "") ?? c.parentId} → ${c.name}`] as [string, string]
          ),
          ...series.map((s) => [`/collections/${s.id}`, `${kindDisplayLabel(s.kind)}: ${s.name}`] as [string, string]),
          ...filteredProducts.map((p) => [productPath(p.slug), `Product: ${p.name}`] as [string, string])
        ]}
      />
      <input
        type="search"
        value={productSearch}
        onChange={(e) => setProductSearch(e.target.value)}
        placeholder="Filter product list above…"
        aria-label="Filter product choices"
        className="h-8 rounded-xl border-0 bg-surface px-3 text-caption text-ink focus:outline-none focus:ring-2 focus:ring-ink/15"
      />
    </div>
  );
}

export function ProductLookupPicker({
  products,
  categories,
  selectedSlugs,
  onChange
}: {
  products: CatalogLookupProduct[];
  categories: CatalogLookupCategory[];
  selectedSlugs: string[];
  onChange: (next: string[]) => void;
}) {
  const [query, setQuery] = useState("");
  const [catFilter, setCatFilter] = useState("");

  const topCategories = useMemo(() => categories.filter((c) => !c.parentId), [categories]);
  const productBySlug = useMemo(() => new Map(products.map((p) => [p.slug, p])), [products]);
  const categoryNameById = useMemo(() => new Map(categories.map((c) => [c.id, c.name])), [categories]);

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    return products
      .filter((p) => {
        if (catFilter && p.categoryId !== catFilter) return false;
        if (!q) return true;
        return (
          p.name.toLowerCase().includes(q) ||
          p.slug.toLowerCase().includes(q) ||
          p.categoryId.toLowerCase().includes(q) ||
          p.skus.some((sku) => sku.toLowerCase().includes(q))
        );
      })
      .slice(0, 20);
  }, [products, query, catFilter]);

  const move = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= selectedSlugs.length) return;
    const copy = [...selectedSlugs];
    const [picked] = copy.splice(index, 1);
    copy.splice(target, 0, picked);
    onChange(copy);
  };

  return (
    <div className="flex flex-col gap-4">
      {selectedSlugs.length > 0 ? (
        <ul className="flex flex-col gap-2">
          {selectedSlugs.map((slug, index) => {
            const p = productBySlug.get(slug);
            return (
              <li key={slug} className="flex flex-wrap items-center gap-3 rounded-2xl bg-page/75 p-2.5">
                <AdminThumb image={p?.image ?? null} products={products} />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="truncate text-body-sm font-medium text-ink">{p?.name ?? slug}</span>
                    {!p && <Pill tone="red">Missing</Pill>}
                    {p && !p.published && <Pill tone="amber">Draft</Pill>}
                  </div>
                  <p className="truncate text-caption text-muted">
                    {p ? categoryNameById.get(p.categoryId) ?? p.categoryId : slug}
                    {p?.minPriceInr != null && ` · ₹${p.minPriceInr.toLocaleString("en-IN")}`}
                  </p>
                </div>
                <div className="flex items-center gap-1">
                  <Button type="button" size="sm" variant="quiet" aria-label="Move product up" disabled={index === 0} onClick={() => move(index, -1)}>
                    <ArrowUp className="size-3.5" aria-hidden />
                  </Button>
                  <Button type="button" size="sm" variant="quiet" aria-label="Move product down" disabled={index === selectedSlugs.length - 1} onClick={() => move(index, 1)}>
                    <ArrowDown className="size-3.5" aria-hidden />
                  </Button>
                  <Button type="button" size="sm" variant="quiet" aria-label="Remove product" onClick={() => onChange(selectedSlugs.filter((s) => s !== slug))}>
                    <Trash2 className="size-3.5" aria-hidden />
                  </Button>
                </div>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="rounded-xl bg-page/65 px-3.5 py-3 text-caption text-muted">
          No pinned products — uses category defaults.
        </p>
      )}

      <div className="rounded-2xl bg-page/65 p-3.5">
        <p className="mb-2 text-caption font-semibold uppercase tracking-[0.06em] text-muted">Pick products</p>
        <div className="grid gap-2 sm:grid-cols-[1fr_13rem]">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search name or SKU…"
              aria-label="Lookup products in catalogue"
              className="h-10 w-full rounded-xl border-0 bg-surface pl-9 pr-3 text-body-sm text-ink focus:outline-none focus:ring-2 focus:ring-ink/15"
            />
          </div>
          <select
            value={catFilter}
            onChange={(e) => setCatFilter(e.target.value)}
            aria-label="Filter product lookup by category"
            className="h-10 w-full rounded-xl border-0 bg-surface px-3 text-body-sm text-ink focus:outline-none focus:ring-2 focus:ring-ink/15"
          >
            <option value="">All categories</option>
            {topCategories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>

        <ul className="mt-2.5 flex max-h-60 flex-col gap-1.5 overflow-y-auto pr-1">
          {matches.length === 0 ? (
            <li className="py-4 text-center text-caption text-muted">No matching products.</li>
          ) : (
            matches.map((p) => {
              const selected = selectedSlugs.includes(p.slug);
              return (
                <li key={p.slug} className="flex items-center gap-2.5 rounded-xl bg-surface px-2.5 py-2">
                  <AdminThumb image={p.image} products={products} />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="truncate text-body-sm font-medium text-ink">{p.name}</span>
                      {!p.published && <Pill tone="amber">Draft</Pill>}
                    </div>
                    <p className="truncate text-caption text-muted">
                      {categoryNameById.get(p.categoryId) ?? p.categoryId}
                      {p.minPriceInr != null ? ` · ₹${p.minPriceInr.toLocaleString("en-IN")}` : " · On request"}
                    </p>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant={selected ? "quiet" : "secondary"}
                    className={selected ? "" : "rounded-full !border-0 !bg-subtle !text-ink hover:!bg-hair"}
                    disabled={selected}
                    onClick={() => onChange([...selectedSlugs, p.slug])}
                  >
                    {selected ? "Added" : "Add"}
                  </Button>
                </li>
              );
            })
          )}
        </ul>
      </div>
    </div>
  );
}

type AddMode = "category" | "collection" | "product" | "new-subcategory";

export function ChildItemAdder({
  parentCategories,
  childCategories,
  series,
  products,
  defaultParentCategoryId,
  onAddChildItem,
  onCategoryCreated
}: {
  parentCategories: CatalogLookupCategory[];
  childCategories: CatalogLookupCategory[];
  series: CatalogLookupSeries[];
  products: CatalogLookupProduct[];
  defaultParentCategoryId: string | null;
  onAddChildItem: (item: HeaderNavChildItem) => void;
  onCategoryCreated: (created: CatalogLookupCategory) => void;
}) {
  const toast = useToast();
  const [mode, setMode] = useState<AddMode>("category");
  const [existingCatId, setExistingCatId] = useState("");
  const [existingSeriesId, setExistingSeriesId] = useState("");
  const [prodQuery, setProdQuery] = useState("");

  // Quick-create subcategory without leaving Header Navigation
  const validDefaultParent =
    defaultParentCategoryId && parentCategories.some((c) => c.id === defaultParentCategoryId)
      ? defaultParentCategoryId
      : parentCategories[0]?.id ?? "";
  const [newParentId, setNewParentId] = useState(validDefaultParent);
  const [newName, setNewName] = useState("");
  const [newProductPhotoSlug, setNewProductPhotoSlug] = useState("");
  const [creating, setCreating] = useState(false);

  const parentNameMap = useMemo(() => new Map(parentCategories.map((c) => [c.id, c.name])), [parentCategories]);
  const catNameMap = useMemo(() => new Map(parentCategories.map((c) => [c.id, c.name])), [parentCategories]);

  const prodMatches = useMemo(() => {
    const q = prodQuery.trim().toLowerCase();
    return products
      .filter((p) => !q || p.name.toLowerCase().includes(q) || p.slug.toLowerCase().includes(q))
      .slice(0, 15);
  }, [products, prodQuery]);

  const handleAddCategory = () => {
    if (!existingCatId) return;
    const sub = childCategories.find((c) => c.id === existingCatId);
    if (sub && sub.parentId) {
      onAddChildItem({
        id: sub.id,
        label: sub.name,
        href: `/shop/${sub.parentId}/${sub.id}`,
        image: sub.image,
        subcategoryId: sub.id
      });
      setExistingCatId("");
      return;
    }
    const top = parentCategories.find((c) => c.id === existingCatId);
    if (top) {
      onAddChildItem({
        id: top.id,
        label: top.name,
        href: `/shop/${top.id}`,
        image: top.image,
        subcategoryId: null
      });
      setExistingCatId("");
    }
  };

  const handleAddCollection = () => {
    const s = series.find((entry) => entry.id === existingSeriesId);
    if (!s) return;
    const fallbackProduct = products.find((p) => p.seriesId === s.id && p.image);
    onAddChildItem({
      id: s.id,
      label: s.name,
      href: `/collections/${s.id}`,
      image: s.image ?? (fallbackProduct ? `product:${fallbackProduct.slug}` : null),
      subcategoryId: null
    });
    setExistingSeriesId("");
  };

  const handleAddProduct = (p: CatalogLookupProduct) => {
    onAddChildItem({
      id: p.slug,
      label: p.name,
      href: productPath(p.slug),
      image: p.image ? `product:${p.slug}` : null,
      subcategoryId: null
    });
  };

  const handleCreateSubcategory = async (e: React.FormEvent) => {
    e.preventDefault();
    const name = newName.trim();
    const parentId = newParentId || validDefaultParent;
    const id = makeNavId(`${parentId}-${name}`);
    if (!name || !id || !parentId) {
      toast.push("Enter name and parent category.", "error");
      return;
    }
    setCreating(true);
    try {
      const sortOrder = childCategories.filter((c) => c.parentId === parentId).length + 1;
      const image = newProductPhotoSlug ? `product:${newProductPhotoSlug}` : null;
      const row = {
        id,
        parent_id: parentId,
        name,
        description: null,
        subject: null,
        image,
        sort_order: sortOrder,
        active: true
      };
      const { error } = await db().from("categories").insert(row);
      if (error) throw new Error(error.message);

      const created: CatalogLookupCategory = {
        id,
        parentId,
        name,
        description: null,
        image,
        active: true,
        sortOrder
      };
      onCategoryCreated(created);
      onAddChildItem({
        id,
        label: name,
        href: `/shop/${parentId}/${id}`,
        image,
        subcategoryId: id
      });
      setNewName("");
      setNewProductPhotoSlug("");
      toast.push(`Subcategory "${name}" added.`, "success");
    } catch (err) {
      toast.push((err as Error).message, "error");
    } finally {
      setCreating(false);
    }
  };

  const pickTabCls = (active: boolean) =>
    classNames(
      "inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-caption font-medium transition-colors",
      active ? "bg-ink text-page" : "bg-surface text-ink-soft hover:bg-hair hover:text-ink"
    );

  return (
    <div className="rounded-2xl bg-page/65 p-3.5">
      <div className="mb-3 flex flex-wrap gap-1.5">
        <button type="button" onClick={() => setMode("category")} className={pickTabCls(mode === "category")}>
          <Plus className="size-3.5" aria-hidden />
          Category
        </button>
        <button type="button" onClick={() => setMode("collection")} className={pickTabCls(mode === "collection")}>
          <Layers className="size-3.5" aria-hidden />
          Collection / Series
        </button>
        <button type="button" onClick={() => setMode("product")} className={pickTabCls(mode === "product")}>
          <Package className="size-3.5" aria-hidden />
          Product
        </button>
        <button type="button" onClick={() => setMode("new-subcategory")} className={pickTabCls(mode === "new-subcategory")}>
          <FolderPlus className="size-3.5" aria-hidden />
          + New subcategory
        </button>
      </div>

      {mode === "category" && (
        <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
          <div className="min-w-0 flex-1">
            <Pick
              label="Choose category or subcategory"
              value={existingCatId}
              onChange={setExistingCatId}
              options={[
                ["", "Select category or subcategory…"],
                ...childCategories.map(
                  (c) => [c.id, `${parentNameMap.get(c.parentId ?? "") ?? c.parentId} → ${c.name}`] as [string, string]
                ),
                ...parentCategories.map((c) => [c.id, `Category: ${c.name}`] as [string, string])
              ]}
            />
          </div>
          <Button type="button" size="sm" variant="secondary" className="rounded-full !border-0 !bg-surface !text-ink hover:!bg-hair" disabled={!existingCatId} onClick={handleAddCategory}>
            Add
          </Button>
        </div>
      )}

      {mode === "collection" && (
        <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
          <div className="min-w-0 flex-1">
            <Pick
              label="Choose Collection or Series"
              value={existingSeriesId}
              onChange={setExistingSeriesId}
              options={[
                ["", "Select Collection / Series…"],
                ...series.map((s) => [s.id, `${s.name} (${kindDisplayLabel(s.kind)})`] as [string, string])
              ]}
            />
          </div>
          <Button type="button" size="sm" variant="secondary" className="rounded-full !border-0 !bg-surface !text-ink hover:!bg-hair" disabled={!existingSeriesId} onClick={handleAddCollection}>
            Add
          </Button>
        </div>
      )}

      {mode === "product" && (
        <div className="flex flex-col gap-2.5">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden />
            <input
              type="search"
              value={prodQuery}
              onChange={(e) => setProdQuery(e.target.value)}
              placeholder="Search products by name…"
              className="h-10 w-full rounded-xl border-0 bg-surface pl-9 pr-3 text-body-sm text-ink focus:outline-none focus:ring-2 focus:ring-ink/15"
            />
          </div>
          <ul className="flex max-h-52 flex-col gap-1.5 overflow-y-auto pr-1">
            {prodMatches.map((p) => (
              <li key={p.slug} className="flex items-center gap-2.5 rounded-xl bg-surface px-2.5 py-1.5">
                <AdminThumb image={p.image} products={products} />
                <div className="min-w-0 flex-1">
                  <span className="block truncate text-body-sm font-medium text-ink">{p.name}</span>
                  <span className="block truncate text-caption text-muted">
                    {catNameMap.get(p.categoryId) ?? p.categoryId}
                  </span>
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  className="rounded-full !border-0 !bg-subtle !text-ink hover:!bg-hair"
                  onClick={() => handleAddProduct(p)}
                >
                  Add
                </Button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {mode === "new-subcategory" && (
        <form onSubmit={(e) => void handleCreateSubcategory(e)} className="grid gap-3 sm:grid-cols-2">
          <Pick
            label="Parent category"
            value={newParentId || validDefaultParent}
            onChange={setNewParentId}
            options={parentCategories.map((c) => [c.id, c.name] as [string, string])}
          />
          <Input
            label="Subcategory name"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="e.g. Heavy Stand White Boards"
            required
          />
          <Pick
            label="Icon photo from product (optional)"
            value={newProductPhotoSlug}
            onChange={setNewProductPhotoSlug}
            options={[["", "No photo"], ...products.slice(0, 120).map((p) => [p.slug, p.name] as [string, string])]}
            className="sm:col-span-2"
          />
          <div className="flex items-end sm:col-span-2">
            <Button type="submit" size="sm" className="rounded-full" loading={creating} disabled={creating || !parentCategories.length}>
              Create & add
            </Button>
          </div>
        </form>
      )}
    </div>
  );
}
