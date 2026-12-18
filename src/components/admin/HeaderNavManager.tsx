"use client";

import { useEffect, useMemo, useState } from "react";
import { ArrowDown, ArrowUp, Eye, EyeOff, Plus, RotateCcw, Save, Search, Trash2 } from "lucide-react";
import { AdminPageHeader } from "@/components/admin/Metrics";
import { Check, ErrorLine, Input, Loading, Pick, Pill, Section } from "@/components/admin/kit";
import {
  AdminThumb,
  CatalogDestinationSelect,
  ChildItemAdder,
  ProductLookupPicker,
  type CatalogLookupCategory,
  type CatalogLookupProduct,
  type CatalogLookupSeries
} from "@/components/admin/NavLookupControls";
import { useAdminQuery } from "@/components/admin/useAdminQuery";
import { Button, ButtonLink } from "@/components/ui/Button";
import { db, revalidateStorefront, type Json } from "@/lib/backend/admin";
import { categories as builtinCategories, products as builtinProducts, seriesList as builtinSeries } from "@/lib/catalog";
import { COLLECTION_META_KEY, kindDisplayLabel, normalizeCollectionSeriesMeta } from "@/lib/collection-meta";
import { classNames } from "@/lib/format";
import { productPath } from "@/lib/product-urls";
import {
  autoMegaCategories,
  autoRangesForCategory,
  buildDefaultHeaderNav,
  buildStripItemFromCategory,
  makeNavId,
  normalizeHeaderNav,
  type HeaderNavChildItem,
  type HeaderNavConfig,
  type HeaderNavCustomLink,
  type HeaderNavMiddleMode,
  type HeaderNavRangesMode,
  type HeaderNavStripItem
} from "@/lib/header-nav";
import { useToast } from "@/state/toast";
import type { Category, Product } from "@/types";

interface DbCategoryRow {
  id: string;
  parent_id: string | null;
  name: string;
  description: string | null;
  image: string | null;
  sort_order: number;
  active: boolean;
}

interface DbProductRow {
  id: string;
  slug: string;
  name: string;
  category_id: string;
  series_id: string | null;
  subcategory_ids: string[] | null;
  published: boolean;
  product_media?: { public_id: string; sort_order: number }[];
  product_variants?: { sku: string; price_inr: number | string | null; price_mode: string }[];
}

type StripAddTab = "category" | "collection" | "product";

function mapBuiltinCategories(): CatalogLookupCategory[] {
  const rows: CatalogLookupCategory[] = [];
  builtinCategories.forEach((c, idx) => {
    rows.push({
      id: c.id,
      parentId: null,
      name: c.name,
      description: c.description,
      image: c.image,
      active: true,
      sortOrder: idx + 1
    });
    c.subcategories.forEach((s, subIdx) => {
      rows.push({
        id: s.id,
        parentId: c.id,
        name: s.name,
        description: null,
        image: s.image,
        active: true,
        sortOrder: subIdx + 1
      });
    });
  });
  return rows;
}

function mapBuiltinProducts(): CatalogLookupProduct[] {
  return builtinProducts.map((p) => {
    const prices = p.variants.map((v) => v.priceInr).filter((v): v is number => v !== null);
    return {
      id: p.id,
      slug: p.slug,
      name: p.name,
      categoryId: p.categoryId,
      seriesId: p.seriesId,
      published: p.published,
      image: p.media[0]?.publicId ?? null,
      skus: p.variants.map((v) => v.sku),
      minPriceInr: prices.length ? Math.min(...prices) : null
    };
  });
}

function toCategoryTree(rows: CatalogLookupCategory[]): Category[] {
  const tops = rows.filter((c) => !c.parentId && c.active);
  return tops.map((c) => ({
    id: c.id,
    slug: c.id,
    name: c.name,
    description: c.description ?? "",
    subject: c.name,
    image: c.image,
    subcategories: rows
      .filter((s) => s.parentId === c.id && s.active)
      .map((s) => ({ id: s.id, name: s.name, image: s.image }))
  }));
}

function toLightProducts(rows: DbProductRow[]): Product[] {
  return rows
    .filter((p) => p.published)
    .map((p) => {
      const firstMedia = [...(p.product_media ?? [])].sort((a, b) => a.sort_order - b.sort_order)[0];
      return {
        ...builtinProducts[0],
        id: p.slug,
        slug: p.slug,
        name: p.name,
        categoryId: p.category_id,
        seriesId: p.series_id,
        subcategoryIds: p.subcategory_ids ?? [],
        media: firstMedia ? [{ publicId: firstMedia.public_id, alt: p.name, width: 800, height: 800, source: "product" }] : []
      };
    });
}

export function HeaderNavManager() {
  const toast = useToast();
  const q = useAdminQuery(async () => {
    const client = db();
    const [contentRes, metaRes, catsRes, prodsRes, seriesFullRes] = await Promise.all([
      client.from("site_content").select("value").eq("key", "header_nav").maybeSingle(),
      client.from("site_content").select("value").eq("key", COLLECTION_META_KEY).maybeSingle(),
      client.from("categories").select("id,parent_id,name,description,image,sort_order,active").order("sort_order"),
      client
        .from("products")
        .select("id,slug,name,category_id,series_id,subcategory_ids,published,product_media(public_id,sort_order),product_variants(sku,price_inr,price_mode)")
        .is("deleted_at", null)
        .order("name")
        .limit(1000),
      client.from("series").select("id,name,surface,rank,kind,blurb,image,active").order("rank")
    ]);
    if (contentRes.error) throw new Error(contentRes.error.message);

    let seriesRaw = seriesFullRes.data as Json[] | null;
    if (seriesFullRes.error) {
      const serBase = await client.from("series").select("id,name,surface,rank").order("rank");
      seriesRaw = serBase.data as Json[] | null;
    }

    const dbCats = ((catsRes.data ?? []) as DbCategoryRow[]).map<CatalogLookupCategory>((r) => ({
      id: r.id,
      parentId: r.parent_id,
      name: r.name,
      description: r.description,
      image: r.image,
      active: r.active,
      sortOrder: r.sort_order
    }));

    const dbProdsRaw = (prodsRes.data ?? []) as DbProductRow[];
    const dbProds: CatalogLookupProduct[] = dbProdsRaw.map((p) => {
      const sortedMedia = [...(p.product_media ?? [])].sort((a, b) => a.sort_order - b.sort_order);
      const prices = (p.product_variants ?? [])
        .filter((v) => v.price_mode === "fixed" && v.price_inr !== null)
        .map((v) => Number(v.price_inr))
        .filter((n) => Number.isFinite(n));
      return {
        id: p.id,
        slug: p.slug,
        name: p.name,
        categoryId: p.category_id,
        seriesId: p.series_id,
        published: p.published,
        image: sortedMedia[0]?.public_id ?? null,
        skus: (p.product_variants ?? []).map((v) => v.sku),
        minPriceInr: prices.length ? Math.min(...prices) : null
      };
    });

    const metaMap = normalizeCollectionSeriesMeta(metaRes.data?.value);
    const dbSeries: CatalogLookupSeries[] = (seriesRaw ?? [])
      .map((s) => {
        const meta = metaMap[s.id];
        const active = typeof s.active === "boolean" ? s.active : meta?.active ?? true;
        return {
          id: s.id,
          name: s.name,
          kind: s.kind === "collection" || s.kind === "series" ? s.kind : meta?.kind ?? "series",
          blurb: s.blurb ?? meta?.blurb ?? null,
          surface: s.surface ?? "",
          image: s.image ?? meta?.image ?? null,
          active
        };
      })
      .filter((s) => s.active);

    const fallbackSeries: CatalogLookupSeries[] = builtinSeries.map((s) => ({
      id: s.id,
      name: s.name,
      kind: s.kind ?? "series",
      blurb: s.blurb ?? null,
      surface: s.surface,
      image: s.image ?? null
    }));

    return {
      savedNav: contentRes.data?.value ? normalizeHeaderNav(contentRes.data.value) : null,
      categories: dbCats.length ? dbCats : mapBuiltinCategories(),
      products: dbProds.length ? dbProds : mapBuiltinProducts(),
      lightProducts: dbProdsRaw.length ? toLightProducts(dbProdsRaw) : builtinProducts,
      series: dbSeries.length ? dbSeries : fallbackSeries
    };
  });

  const [draft, setDraft] = useState<HeaderNavConfig>(() => buildDefaultHeaderNav());
  const [createdCategories, setCreatedCategories] = useState<CatalogLookupCategory[]>([]);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [selectedKey, setSelectedKey] = useState<string>("mega");

  // Direct add-to-strip selectors (no manual URL input!)
  const [addTab, setAddTab] = useState<StripAddTab>("category");
  const [pickCatId, setPickCatId] = useState("");
  const [pickCollectionSlug, setPickCollectionSlug] = useState("");
  const [stripProdSearch, setStripProdSearch] = useState("");

  useEffect(() => {
    if (!q.data) return;
    setDraft(q.data.savedNav ?? buildDefaultHeaderNav());
    setDirty(false);
    setSelectedKey((prev) => {
      if (prev === "mega") return "mega";
      const items = (q.data?.savedNav ?? buildDefaultHeaderNav()).items;
      return items.some((x) => x.id === prev) ? prev : items[0]?.id ?? "mega";
    });
  }, [q.data]);

  const allCategories = useMemo(() => {
    const base = q.data?.categories ?? [];
    const seen = new Set(base.map((c) => c.id));
    return [...base, ...createdCategories.filter((c) => !seen.has(c.id))];
  }, [q.data?.categories, createdCategories]);

  const parentCategories = useMemo(() => allCategories.filter((c) => !c.parentId), [allCategories]);
  const childCategories = useMemo(() => allCategories.filter((c) => Boolean(c.parentId)), [allCategories]);
  const categoryTree = useMemo(() => toCategoryTree(allCategories), [allCategories]);
  const liveSeries = useMemo(() => q.data?.series ?? [], [q.data?.series]);
  const allProducts = useMemo(() => q.data?.products ?? [], [q.data?.products]);

  const stripProdMatches = useMemo(() => {
    const qStr = stripProdSearch.trim().toLowerCase();
    return allProducts
      .filter((p) => !qStr || p.name.toLowerCase().includes(qStr) || p.slug.toLowerCase().includes(qStr))
      .slice(0, 12);
  }, [allProducts, stripProdSearch]);

  const mutateDraft = (updater: (cur: HeaderNavConfig) => HeaderNavConfig) => {
    setDraft((cur) => updater(cur));
    setDirty(true);
  };

  const selectedStripItem =
    selectedKey === "mega" ? null : draft.items.find((item) => item.id === selectedKey) ?? null;

  const activeData = selectedKey === "mega" ? draft.megaMenu : selectedStripItem;

  const patchActive = (patch: Partial<HeaderNavStripItem>) => {
    if (selectedKey === "mega") {
      mutateDraft((cur) => ({
        ...cur,
        megaMenu: {
          ...cur.megaMenu,
          label: patch.label ?? cur.megaMenu.label,
          rangesHeading: patch.rangesHeading ?? cur.megaMenu.rangesHeading,
          rangesMode: patch.rangesMode ?? cur.megaMenu.rangesMode,
          ranges: patch.ranges ?? cur.megaMenu.ranges,
          middleHeading: patch.middleHeading ?? cur.megaMenu.middleHeading,
          middleMode: patch.middleMode ?? cur.megaMenu.middleMode,
          middleLinks: patch.middleLinks ?? cur.megaMenu.middleLinks,
          featuredHeading: patch.featuredHeading ?? cur.megaMenu.featuredHeading,
          showFeatured: patch.showFeatured ?? cur.megaMenu.showFeatured,
          featuredSlugs: patch.featuredSlugs ?? cur.megaMenu.featuredSlugs,
          ctaLabel: patch.ctaLabel ?? cur.megaMenu.ctaLabel,
          ctaHref: patch.ctaHref ?? cur.megaMenu.ctaHref
        }
      }));
      return;
    }
    if (!selectedStripItem) return;
    mutateDraft((cur) => ({
      ...cur,
      items: cur.items.map((it) => (it.id === selectedStripItem.id ? { ...it, ...patch } : it))
    }));
  };

  const saveAll = async () => {
    setSaving(true);
    try {
      const normalized = normalizeHeaderNav(draft);
      const { error } = await db()
        .from("site_content")
        .upsert({ key: "header_nav", value: normalized as unknown as Json });
      if (error) throw new Error(error.message);
      setDraft(normalized);
      setDirty(false);
      void revalidateStorefront("site-content");
      toast.push("Header navigation published.", "success");
      q.reload();
    } catch (err) {
      toast.push((err as Error).message, "error");
    } finally {
      setSaving(false);
    }
  };

  const resetToDefault = () => {
    if (!window.confirm("Reset the header strip back to defaults?")) return;
    const def = buildDefaultHeaderNav();
    setDraft(def);
    setSelectedKey("mega");
    setDirty(true);
  };

  const moveStripItem = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= draft.items.length) return;
    mutateDraft((cur) => {
      const next = [...cur.items];
      const [item] = next.splice(index, 1);
      next.splice(target, 0, item);
      return { ...cur, items: next };
    });
  };

  const removeStripItem = (id: string) => {
    mutateDraft((cur) => {
      const next = cur.items.filter((item) => item.id !== id);
      if (selectedKey === id) setSelectedKey(next[0]?.id ?? "mega");
      return { ...cur, items: next };
    });
  };

  const ensureUniqueStripId = (seed: string) => {
    const base = makeNavId(seed);
    let candidate = base;
    let n = 2;
    const existing = new Set(draft.items.map((i) => i.id));
    while (existing.has(candidate)) {
      candidate = `${base}-${n}`;
      n += 1;
    }
    return candidate;
  };

  const handleAddCategoryStrip = () => {
    const sub = childCategories.find((c) => c.id === pickCatId);
    if (sub && sub.parentId) {
      const item = buildStripItemFromCategory({
        id: ensureUniqueStripId(sub.id),
        label: sub.name,
        href: `/shop/${sub.parentId}/${sub.id}`,
        categoryId: sub.parentId
      });
      mutateDraft((cur) => ({ ...cur, items: [...cur.items, item] }));
      setSelectedKey(item.id);
      setPickCatId("");
      return;
    }
    const cat = parentCategories.find((c) => c.id === pickCatId);
    if (!cat) return;
    const item = buildStripItemFromCategory({
      id: ensureUniqueStripId(cat.id),
      label: cat.name,
      href: `/shop/${cat.id}`,
      categoryId: cat.id
    });
    mutateDraft((cur) => ({ ...cur, items: [...cur.items, item] }));
    setSelectedKey(item.id);
    setPickCatId("");
  };

  const handleAddCollectionStrip = () => {
    const ser = liveSeries.find((s) => s.id === pickCollectionSlug);
    if (!ser) return;
    const item: HeaderNavStripItem = {
      id: ensureUniqueStripId(ser.id),
      label: ser.name,
      href: `/collections/${ser.id}`,
      visible: true,
      categoryId: null,
      rangesHeading: "Products",
      showRanges: true,
      rangesMode: "custom",
      ranges: allProducts
        .filter((p) => p.seriesId === ser.id)
        .slice(0, 6)
        .map((p) => ({
          id: p.slug,
          label: p.name,
          href: productPath(p.slug),
          image: p.image ? `product:${p.slug}` : null,
          subcategoryId: null
        })),
      middleHeading: "Collections & Series",
      middleMode: "series",
      middleLinks: [],
      featuredHeading: "Featured",
      showFeatured: true,
      featuredSlugs: allProducts.filter((p) => p.seriesId === ser.id).slice(0, 2).map((p) => p.slug),
      ctaLabel: `Browse ${ser.name}`,
      ctaHref: `/collections/${ser.id}`
    };
    mutateDraft((cur) => ({ ...cur, items: [...cur.items, item] }));
    setSelectedKey(item.id);
    setPickCollectionSlug("");
  };

  const handleAddProductStrip = (prod: CatalogLookupProduct) => {
    const item: HeaderNavStripItem = {
      id: ensureUniqueStripId(prod.slug),
      label: prod.name,
      href: productPath(prod.slug),
      visible: true,
      categoryId: prod.categoryId,
      rangesHeading: "Category products",
      showRanges: true,
      rangesMode: "custom",
      ranges: [],
      middleHeading: "Collections & Series",
      middleMode: "hidden",
      middleLinks: [],
      featuredHeading: "Selected product",
      showFeatured: true,
      featuredSlugs: [prod.slug],
      ctaLabel: `View ${prod.name}`,
      ctaHref: productPath(prod.slug)
    };
    mutateDraft((cur) => ({ ...cur, items: [...cur.items, item] }));
    setSelectedKey(item.id);
  };

  const getAutoRangesForActive = (): HeaderNavChildItem[] => {
    const prods = q.data?.lightProducts ?? builtinProducts;
    if (selectedKey === "mega") {
      return autoMegaCategories(categoryTree);
    }
    return autoRangesForCategory(selectedStripItem?.categoryId ?? null, categoryTree, prods);
  };

  const importRangesFromCategory = () => {
    const autoList = getAutoRangesForActive();
    if (autoList.length === 0) {
      toast.push("No subcategories found for this category.", "error");
      return;
    }
    const existing = activeData?.ranges ?? [];
    const seenHref = new Set(existing.map((r) => r.href));
    const merged = [...existing, ...autoList.filter((a) => !seenHref.has(a.href))];
    patchActive({ rangesMode: "custom", showRanges: true, ranges: merged });
  };

  const addChildToActive = (child: HeaderNavChildItem) => {
    if (!activeData) return;
    let baseList = activeData.ranges;
    if (activeData.rangesMode === "auto") {
      const autoList = getAutoRangesForActive();
      const seenHref = new Set(baseList.map((r) => r.href));
      baseList = [...autoList, ...baseList.filter((r) => !seenHref.has(r.href) && !autoList.some((a) => a.href === r.href))];
    }
    patchActive({
      showRanges: true,
      rangesMode: "custom",
      ranges: [...baseList, child]
    });
  };

  const patchChildItem = (index: number, patch: Partial<HeaderNavChildItem>) => {
    if (!activeData) return;
    const next = activeData.ranges.map((item, idx) => (idx === index ? { ...item, ...patch } : item));
    patchActive({ rangesMode: "custom", ranges: next });
  };

  const moveChildItem = (index: number, delta: -1 | 1) => {
    if (!activeData) return;
    const target = index + delta;
    if (target < 0 || target >= activeData.ranges.length) return;
    const next = [...activeData.ranges];
    const [picked] = next.splice(index, 1);
    next.splice(target, 0, picked);
    patchActive({ rangesMode: "custom", ranges: next });
  };

  const importSeriesToMiddle = () => {
    const links: HeaderNavCustomLink[] = liveSeries.map((s) => ({
      id: s.id,
      label: s.name,
      subtitle: s.blurb || s.surface || kindDisplayLabel(s.kind),
      href: `/collections/${s.id}`
    }));
    patchActive({ middleMode: "custom", middleLinks: links });
  };

  const moveMiddleLink = (index: number, delta: -1 | 1) => {
    if (!activeData) return;
    const target = index + delta;
    if (target < 0 || target >= activeData.middleLinks.length) return;
    const next = [...activeData.middleLinks];
    const [picked] = next.splice(index, 1);
    next.splice(target, 0, picked);
    patchActive({ middleLinks: next });
  };

  if (q.error) return <ErrorLine message={q.error} onRetry={q.reload} />;
  if (q.loading && !q.data) return <Loading what="Loading header navigation" />;

  const addTabCls = (active: boolean) =>
    classNames(
      "rounded-full px-3 py-1 text-caption font-medium transition-colors",
      active ? "bg-primary text-onprimary" : "bg-subtle text-ink-soft hover:text-ink"
    );

  return (
    <>
      <AdminPageHeader
        title="Header navigation"
        crumbs={[{ label: "Admin", href: "/admin" }, { label: "Header navigation" }]}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {dirty && <Pill tone="amber">Unsaved</Pill>}
            <ButtonLink href="/admin/categories" size="sm" variant="secondary" className="rounded-full !border-0 !bg-subtle !text-ink hover:!bg-hair">
              Categories
            </ButtonLink>
            <ButtonLink href="/admin/collections" size="sm" variant="secondary" className="rounded-full !border-0 !bg-subtle !text-ink hover:!bg-hair">
              Collections & Series
            </ButtonLink>
            <Button type="button" size="sm" variant="secondary" className="rounded-full !border-0 !bg-subtle !text-ink hover:!bg-hair" onClick={resetToDefault}>
              <RotateCcw className="size-3.5" aria-hidden />
              Reset
            </Button>
            <Button type="button" size="sm" className="rounded-full" loading={saving} disabled={saving} onClick={() => void saveAll()}>
              <Save className="size-3.5" aria-hidden />
              Publish
            </Button>
          </div>
        }
      />

      {/* Live Preview of storefront category strip */}
      <div className="mb-5 overflow-hidden rounded-2xl bg-subtle/50 p-3">
        <div className="mb-2 flex items-center justify-between px-1">
          <span className="text-caption font-medium text-muted">Click any tab below to edit</span>
          <span className="text-caption text-muted">{draft.items.filter((i) => i.visible).length} active tabs</span>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 rounded-xl bg-[#181816] px-4 py-2.5 text-[#FAF9F6]">
          {draft.megaMenu.enabled && (
            <button
              type="button"
              onClick={() => setSelectedKey("mega")}
              className={classNames(
                "rounded-full px-3 py-1 text-xs font-semibold uppercase tracking-[0.11em] transition-colors",
                selectedKey === "mega" ? "bg-white text-ink" : "text-white/90 hover:bg-white/10"
              )}
            >
              {draft.megaMenu.label}
            </button>
          )}
          {draft.items.filter((it) => it.visible).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setSelectedKey(item.id)}
              className={classNames(
                "rounded-full px-3 py-1 text-xs uppercase tracking-[0.11em] transition-colors",
                selectedKey === item.id ? "bg-white font-semibold text-ink" : "text-white/80 hover:bg-white/10"
              )}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-[21rem_1fr]">
        {/* Left Sidebar: Strip order + Direct Catalog Add */}
        <div className="flex flex-col gap-4">
          <Section title="Header strip tabs">
            <div className="flex flex-col gap-2">
              <div
                className={classNames(
                  "flex items-center justify-between gap-2 rounded-2xl px-3.5 py-2.5 transition-all",
                  selectedKey === "mega" ? "bg-surface shadow-sm ring-2 ring-primary/25" : "bg-surface/65 hover:bg-surface"
                )}
              >
                <button type="button" onClick={() => setSelectedKey("mega")} className="min-w-0 flex-1 text-left">
                  <div className="flex items-center gap-2">
                    <span className="truncate text-body-sm font-semibold text-ink">{draft.megaMenu.label}</span>
                    <Pill tone={draft.megaMenu.enabled ? "green" : "grey"}>{draft.megaMenu.enabled ? "Mega menu" : "Off"}</Pill>
                  </div>
                </button>
                <Button
                  type="button"
                  size="sm"
                  variant="quiet"
                  aria-label={draft.megaMenu.enabled ? "Hide All Boards button" : "Show All Boards button"}
                  onClick={() =>
                    mutateDraft((cur) => ({
                      ...cur,
                      megaMenu: { ...cur.megaMenu, enabled: !cur.megaMenu.enabled }
                    }))
                  }
                >
                  {draft.megaMenu.enabled ? <Eye className="size-4" aria-hidden /> : <EyeOff className="size-4" aria-hidden />}
                </Button>
              </div>

              {draft.items.map((item, index) => (
                <div
                  key={item.id}
                  className={classNames(
                    "flex items-center gap-1.5 rounded-2xl px-3.5 py-2.5 transition-all",
                    selectedKey === item.id ? "bg-surface shadow-sm ring-2 ring-primary/25" : "bg-surface/65 hover:bg-surface"
                  )}
                >
                  <button type="button" onClick={() => setSelectedKey(item.id)} className="min-w-0 flex-1 text-left">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className={classNames("truncate text-body-sm font-medium", item.visible ? "text-ink" : "text-muted line-through")}>
                        {item.label}
                      </span>
                      {!item.visible && <Pill tone="grey">Hidden</Pill>}
                    </div>
                  </button>
                  <div className="flex shrink-0 items-center">
                    <button
                      type="button"
                      aria-label={`Move ${item.label} left`}
                      disabled={index === 0}
                      onClick={() => moveStripItem(index, -1)}
                      className="flex size-7 items-center justify-center rounded-full text-muted hover:bg-subtle hover:text-ink disabled:opacity-30"
                    >
                      <ArrowUp className="size-3.5" aria-hidden />
                    </button>
                    <button
                      type="button"
                      aria-label={`Move ${item.label} right`}
                      disabled={index === draft.items.length - 1}
                      onClick={() => moveStripItem(index, 1)}
                      className="flex size-7 items-center justify-center rounded-full text-muted hover:bg-subtle hover:text-ink disabled:opacity-30"
                    >
                      <ArrowDown className="size-3.5" aria-hidden />
                    </button>
                    <button
                      type="button"
                      aria-label={item.visible ? `Hide ${item.label}` : `Show ${item.label}`}
                      onClick={() =>
                        mutateDraft((cur) => ({
                          ...cur,
                          items: cur.items.map((x) => (x.id === item.id ? { ...x, visible: !x.visible } : x))
                        }))
                      }
                      className="flex size-7 items-center justify-center rounded-full text-muted hover:bg-subtle hover:text-ink"
                    >
                      {item.visible ? <Eye className="size-3.5" aria-hidden /> : <EyeOff className="size-3.5" aria-hidden />}
                    </button>
                    <button
                      type="button"
                      aria-label={`Remove ${item.label} from strip`}
                      onClick={() => removeStripItem(item.id)}
                      className="flex size-7 items-center justify-center rounded-full text-muted hover:text-danger"
                    >
                      <Trash2 className="size-3.5" aria-hidden />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </Section>

          <Section title="Add tab to strip">
            <div className="mb-3 flex flex-wrap gap-1.5">
              <button type="button" onClick={() => setAddTab("category")} className={addTabCls(addTab === "category")}>
                Category
              </button>
              <button type="button" onClick={() => setAddTab("collection")} className={addTabCls(addTab === "collection")}>
                Collection / Series
              </button>
              <button type="button" onClick={() => setAddTab("product")} className={addTabCls(addTab === "product")}>
                Product
              </button>
            </div>

            {addTab === "category" && (
              <div className="flex flex-col gap-3">
                <Pick
                  label="Select category or subcategory"
                  value={pickCatId}
                  onChange={setPickCatId}
                  options={[
                    ["", "Choose category…"],
                    ...parentCategories.map((c) => [c.id, c.name] as [string, string]),
                    ...childCategories.map((c) => [c.id, `${parentCategories.find((p) => p.id === c.parentId)?.name ?? c.parentId} → ${c.name}`] as [string, string])
                  ]}
                />
                <Button type="button" size="sm" className="rounded-full" disabled={!pickCatId} onClick={handleAddCategoryStrip}>
                  <Plus className="size-3.5" aria-hidden />
                  Add category tab
                </Button>
              </div>
            )}

            {addTab === "collection" && (
              <div className="flex flex-col gap-3">
                <Pick
                  label="Select Collection or Series"
                  value={pickCollectionSlug}
                  onChange={setPickCollectionSlug}
                  options={[
                    ["", "Choose Collection / Series…"],
                    ...liveSeries.map((s) => [s.id, `${s.name} (${kindDisplayLabel(s.kind)})`] as [string, string])
                  ]}
                />
                <Button type="button" size="sm" className="rounded-full" disabled={!pickCollectionSlug} onClick={handleAddCollectionStrip}>
                  <Plus className="size-3.5" aria-hidden />
                  Add Collection / Series tab
                </Button>
              </div>
            )}

            {addTab === "product" && (
              <div className="flex flex-col gap-2.5">
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden />
                  <input
                    type="search"
                    value={stripProdSearch}
                    onChange={(e) => setStripProdSearch(e.target.value)}
                    placeholder="Search products…"
                    className="h-10 w-full rounded-xl border-0 bg-surface pl-9 pr-3 text-body-sm text-ink focus:outline-none focus:ring-2 focus:ring-ink/15"
                  />
                </div>
                <ul className="flex max-h-56 flex-col gap-1.5 overflow-y-auto pr-1">
                  {stripProdMatches.map((p) => (
                    <li key={p.slug} className="flex items-center gap-2 rounded-xl bg-surface px-2.5 py-2">
                      <AdminThumb image={p.image} products={allProducts} />
                      <span className="min-w-0 flex-1 truncate text-caption font-medium text-ink">{p.name}</span>
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        className="rounded-full !border-0 !bg-subtle !text-ink hover:!bg-hair"
                        onClick={() => handleAddProductStrip(p)}
                      >
                        Add
                      </Button>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </Section>
        </div>

        {/* Right Inspector — ZERO manual link inputs */}
        {activeData ? (
          <div className="flex flex-col gap-4">
            <Section title={selectedKey === "mega" ? `Edit "${draft.megaMenu.label}"` : `Edit "${selectedStripItem?.label}"`}>
              <div className="grid gap-3 sm:grid-cols-2">
                <Input
                  label="Tab label"
                  value={activeData.label}
                  onChange={(e) => patchActive({ label: e.target.value })}
                  required
                />
                {selectedKey === "mega" ? (
                  <div className="flex items-end pb-1">
                    <Check
                      label="Show mega menu button on strip"
                      checked={draft.megaMenu.enabled}
                      onChange={(enabled) =>
                        mutateDraft((cur) => ({ ...cur, megaMenu: { ...cur.megaMenu, enabled } }))
                      }
                    />
                  </div>
                ) : (
                  <>
                    <CatalogDestinationSelect
                      label="Tab opens"
                      value={selectedStripItem?.href ?? "/shop"}
                      categories={allCategories}
                      series={liveSeries}
                      products={allProducts}
                      onSelect={(picked) =>
                        patchActive({
                          href: picked.href,
                          categoryId: picked.categoryId
                        })
                      }
                    />
                    <div className="flex items-end pb-1 sm:col-span-2">
                      <Check
                        label="Visible on storefront strip"
                        checked={selectedStripItem?.visible ?? true}
                        onChange={(visible) => patchActive({ visible })}
                      />
                    </div>
                  </>
                )}
              </div>
            </Section>

            {/* Dropdown Column 1: Subcategories / Categories / Collections / Products */}
            <Section
              title="Dropdown left column"
              aside={
                <Button type="button" size="sm" variant="secondary" className="rounded-full !border-0 !bg-surface !text-ink hover:!bg-hair" onClick={importRangesFromCategory}>
                  Load category subcategories
                </Button>
              }
            >
              <div className="flex flex-col gap-4">
                <div className="grid gap-3 sm:grid-cols-3">
                  <Input
                    label="Column heading"
                    value={activeData.rangesHeading}
                    onChange={(e) => patchActive({ rangesHeading: e.target.value })}
                  />
                  <Pick
                    label="Items source"
                    value={activeData.rangesMode}
                    onChange={(v) => patchActive({ rangesMode: v as HeaderNavRangesMode })}
                    options={[
                      ["auto", "Auto from category"],
                      ["custom", "Selected items below"]
                    ]}
                  />
                  {selectedKey !== "mega" && (
                    <div className="flex items-end pb-1">
                      <Check
                        label="Show left column"
                        checked={selectedStripItem?.showRanges ?? true}
                        onChange={(showRanges) => patchActive({ showRanges })}
                      />
                    </div>
                  )}
                </div>

                {activeData.ranges.length > 0 && (
                  <ul className="flex flex-col gap-2">
                    {activeData.ranges.map((child, idx) => (
                      <li
                        key={`${child.id}-${idx}`}
                        className="flex flex-wrap items-center gap-2.5 rounded-2xl bg-page/75 p-2.5"
                      >
                        <AdminThumb image={child.image} products={allProducts} />
                        <div className="min-w-0 flex-1">
                          <input
                            aria-label="Dropdown item label"
                            value={child.label}
                            onChange={(e) => patchChildItem(idx, { label: e.target.value })}
                            className="h-9 w-full rounded-xl border-0 bg-surface px-3 text-body-sm font-medium text-ink focus:outline-none focus:ring-2 focus:ring-ink/15"
                          />
                        </div>
                        <div className="flex items-center gap-1">
                          <Button type="button" size="sm" variant="quiet" aria-label="Move up" disabled={idx === 0} onClick={() => moveChildItem(idx, -1)}>
                            <ArrowUp className="size-3.5" aria-hidden />
                          </Button>
                          <Button type="button" size="sm" variant="quiet" aria-label="Move down" disabled={idx === activeData.ranges.length - 1} onClick={() => moveChildItem(idx, 1)}>
                            <ArrowDown className="size-3.5" aria-hidden />
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="quiet"
                            aria-label="Remove item"
                            onClick={() =>
                              patchActive({
                                rangesMode: "custom",
                                ranges: activeData.ranges.filter((_, j) => j !== idx)
                              })
                            }
                          >
                            <Trash2 className="size-3.5" aria-hidden />
                          </Button>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}

                <ChildItemAdder
                  key={`adder-${selectedKey}`}
                  parentCategories={parentCategories}
                  childCategories={childCategories}
                  series={liveSeries}
                  products={allProducts}
                  defaultParentCategoryId={selectedKey === "mega" ? null : selectedStripItem?.categoryId ?? null}
                  onAddChildItem={addChildToActive}
                  onCategoryCreated={(created) => setCreatedCategories((cur) => [...cur, created])}
                />
              </div>
            </Section>

            {/* Dropdown Column 2: Collections / Series */}
            <Section
              title="Dropdown middle column — Collections & Series"
              aside={
                <Button type="button" size="sm" variant="secondary" className="rounded-full !border-0 !bg-surface !text-ink hover:!bg-hair" onClick={importSeriesToMiddle}>
                  Load all Collections & Series
                </Button>
              }
            >
              <div className="flex flex-col gap-4">
                <div className="grid gap-3 sm:grid-cols-2">
                  <Pick
                    label="Display"
                    value={activeData.middleMode}
                    onChange={(v) => patchActive({ middleMode: v as HeaderNavMiddleMode })}
                    options={[
                      ["series", "Auto: Active Collections & Series"],
                      ["custom", "Custom picked items"],
                      ["hidden", "Hidden"]
                    ]}
                  />
                  <Input
                    label="Column heading"
                    value={activeData.middleHeading}
                    onChange={(e) => patchActive({ middleHeading: e.target.value })}
                    disabled={activeData.middleMode === "hidden"}
                  />
                </div>

                {activeData.middleMode === "custom" && (
                  <div className="flex flex-col gap-3">
                    {activeData.middleLinks.map((lnk, idx) => (
                      <div key={lnk.id} className="grid items-center gap-2 rounded-2xl bg-page/75 p-2.5 sm:grid-cols-[1fr_1fr_auto]">
                        <Input
                          label={idx === 0 ? "Label" : ""}
                          aria-label="Middle link label"
                          value={lnk.label}
                          onChange={(e) =>
                            patchActive({
                              middleLinks: activeData.middleLinks.map((x, j) => (j === idx ? { ...x, label: e.target.value } : x))
                            })
                          }
                        />
                        <Input
                          label={idx === 0 ? "Subtitle (optional)" : ""}
                          aria-label="Middle link subtitle"
                          value={lnk.subtitle ?? ""}
                          onChange={(e) =>
                            patchActive({
                              middleLinks: activeData.middleLinks.map((x, j) => (j === idx ? { ...x, subtitle: e.target.value || null } : x))
                            })
                          }
                        />
                        <div className={classNames("flex items-center gap-1", idx === 0 && "sm:pt-5")}>
                          <Button type="button" size="sm" variant="quiet" disabled={idx === 0} onClick={() => moveMiddleLink(idx, -1)}>
                            <ArrowUp className="size-3.5" aria-hidden />
                          </Button>
                          <Button type="button" size="sm" variant="quiet" disabled={idx === activeData.middleLinks.length - 1} onClick={() => moveMiddleLink(idx, 1)}>
                            <ArrowDown className="size-3.5" aria-hidden />
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="quiet"
                            onClick={() =>
                              patchActive({
                                middleLinks: activeData.middleLinks.filter((_, j) => j !== idx)
                              })
                            }
                          >
                            <Trash2 className="size-3.5" aria-hidden />
                          </Button>
                        </div>
                      </div>
                    ))}

                    <div className="rounded-2xl bg-page/65 p-3.5">
                      <CatalogDestinationSelect
                        label="Add a Collection / Series, Category, or Product"
                        value="/shop"
                        categories={allCategories}
                        series={liveSeries}
                        products={allProducts}
                        onSelect={(picked) => {
                          patchActive({
                            middleMode: "custom",
                            middleLinks: [
                              ...activeData.middleLinks,
                              {
                                id: makeNavId(`${picked.label}-${Date.now().toString(36).slice(-4)}`),
                                label: picked.label,
                                subtitle: null,
                                href: picked.href
                              }
                            ]
                          });
                        }}
                      />
                    </div>
                  </div>
                )}
              </div>
            </Section>

            {/* Dropdown Column 3: Products + Bottom CTA */}
            <Section title="Dropdown right column — Featured products & button">
              <div className="flex flex-col gap-4">
                <div className="grid gap-3 sm:grid-cols-3">
                  <Input
                    label="Products heading"
                    value={activeData.featuredHeading}
                    onChange={(e) => patchActive({ featuredHeading: e.target.value })}
                  />
                  <Input
                    label="Button label"
                    value={activeData.ctaLabel}
                    onChange={(e) => patchActive({ ctaLabel: e.target.value })}
                    placeholder="Optional"
                  />
                  <CatalogDestinationSelect
                    label="Button opens"
                    value={activeData.ctaHref}
                    categories={allCategories}
                    series={liveSeries}
                    products={allProducts}
                    onSelect={(picked) =>
                      patchActive({
                        ctaHref: picked.href,
                        ctaLabel: activeData.ctaLabel || `Browse ${picked.label}`
                      })
                    }
                  />
                </div>

                <Check
                  label="Show product cards in dropdown"
                  checked={activeData.showFeatured}
                  onChange={(showFeatured) => patchActive({ showFeatured })}
                />

                {activeData.showFeatured && (
                  <ProductLookupPicker
                    key={`lookup-${selectedKey}`}
                    products={allProducts}
                    categories={allCategories}
                    selectedSlugs={activeData.featuredSlugs}
                    onChange={(featuredSlugs) => patchActive({ featuredSlugs })}
                  />
                )}
              </div>
            </Section>
          </div>
        ) : (
          <Section title="Select a tab">
            <p className="text-body-sm text-muted">Click any tab above or on the left to configure it.</p>
          </Section>
        )}
      </div>
    </>
  );
}
