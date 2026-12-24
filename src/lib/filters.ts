import { allSizes, categories, isStorefrontListed, priceRangeFor, products, seriesList } from "@/lib/catalog";
import { productPath } from "@/lib/product-urls";
import { buildProductKeywordPack } from "@/lib/seo-keywords";
import { compareShowcaseProducts } from "@/lib/showcase-order";
import type { Product, ProductFilterState, SearchSuggestion, SortKey } from "@/types";

export const EMPTY_FILTERS: ProductFilterState = {
  categoryId: null,
  subcategoryId: null,
  seriesIds: [],
  boardType: "any",
  surfaceKind: "any",
  magnetic: "any",
  doubleSided: "any",
  sizeIds: [],
  priceBand: null,
  availability: "any",
  inStockOnly: false,
  query: ""
};

export const SORT_OPTIONS: { value: SortKey; label: string; available: boolean }[] = [
  { value: "featured", label: "Featured", available: true },
  { value: "price_asc", label: "Price: low to high", available: true },
  { value: "price_desc", label: "Price: high to low", available: true },
  { value: "newest", label: "Newest additions", available: true },
  { value: "name_asc", label: "Name: A to Z", available: true }
];

const BANDS: Record<string, [number, number] | null> = {
  under_2000: [0, 2000],
  "2000_5000": [2000, 5000],
  "5000_10000": [5000, 10000],
  over_10000: [10000, Number.POSITIVE_INFINITY],
  on_request: null
};

export const PRICE_BANDS = [
  { value: "under_2000", label: "Under ₹2,000" },
  { value: "2000_5000", label: "₹2,000 – ₹5,000" },
  { value: "5000_10000", label: "₹5,000 – ₹10,000" },
  { value: "over_10000", label: "Above ₹10,000" }
] as const;

export function filterProducts(state: ProductFilterState, options?: { includeUnpriced?: boolean }): Product[] {
  let list = options?.includeUnpriced ? products.filter((p) => p.published) : products.filter(isStorefrontListed);

  if (state.categoryId) list = list.filter((p) => p.categoryId === state.categoryId);
  const sub = state.subcategoryId;
  if (sub) list = list.filter((p) => p.subcategoryIds.includes(sub));
  if (state.seriesIds.length) list = list.filter((p) => p.seriesId && state.seriesIds.includes(p.seriesId));
  if (state.boardType !== "any") list = list.filter((p) => p.boardType === state.boardType);
  if (state.surfaceKind !== "any") list = list.filter((p) => p.surfaceKind === state.surfaceKind);
  if (state.magnetic !== "any") {
    const want = state.magnetic === "yes";
    list = list.filter((p) => p.magnetic === want);
  }
  if (state.doubleSided !== "any") {
    const want = state.doubleSided === "yes";
    list = list.filter((p) => p.doubleSided === want);
  }
  if (state.sizeIds.length) {
    list = list.filter((p) => p.variants.some((v) => state.sizeIds.includes(v.size.id)));
  }
  if (state.priceBand) {
    const band = BANDS[state.priceBand];
    if (band) {
      list = list.filter((p) => {
        const range = priceRangeFor(p);
        return range.min !== null && range.min >= band[0] && range.min < band[1];
      });
    } else {
      list = list.filter((p) => priceRangeFor(p).min === null);
    }
  }
  if (state.availability === "in_stock") list = list.filter((p) => p.variants.some((v) => v.available && v.stock !== null && v.stock > 0));
  if (state.availability === "on_request") list = list.filter((p) => p.priceMode === "on_request");
  if (state.inStockOnly) list = list.filter((p) => p.variants.some((v) => v.available));

  const q = state.query.trim().toLowerCase();
  if (q) list = list.filter((p) => matches(p, q));

  return sortProducts(list, "featured");
}

export function sortProducts(list: Product[], sort: SortKey): Product[] {
  const copy = [...list];
  const hasPrice = (p: Product) => (priceRangeFor(p).min !== null ? 1 : 0);
  switch (sort) {
    case "price_asc":
      return copy.sort((a, b) => (priceRangeFor(a).min ?? Infinity) - (priceRangeFor(b).min ?? Infinity));
    case "price_desc":
      return copy.sort((a, b) => (priceRangeFor(b).max ?? -1) - (priceRangeFor(a).max ?? -1));
    case "newest":
      return copy.sort((a, b) => b.createdAt.localeCompare(a.createdAt) || a.name.localeCompare(b.name));
    case "name_asc":
      return copy.sort((a, b) => a.name.localeCompare(b.name));
    case "popular":
      return copy.sort((a, b) => hasPrice(b) - hasPrice(a));
    case "featured":
    default:
      return copy.sort((a, b) => hasPrice(b) - hasPrice(a) || compareShowcaseProducts(a, b));
  }
}

const haystackCache = new Map<string, string>();

function buildProductHaystack(p: Product): string {
  const cacheKey = `${p.slug}:${p.name}:${p.tags?.length ?? 0}:${p.keywords?.length ?? 0}:${p.variants.length}`;
  const cached = haystackCache.get(cacheKey);
  if (cached) return cached;

  const cat = categories.find((c) => c.id === p.categoryId);
  const ser = seriesList.find((s) => s.id === p.seriesId);
  const seoPack = buildProductKeywordPack(p, cat?.name, ser?.name);
  const haystack = [
    p.name,
    p.surface,
    p.frame,
    p.corners,
    p.boardType,
    p.surfaceKind,
    p.blurb,
    p.hsnCode,
    ...(p.tags ?? []),
    ...(p.keywords ?? []),
    ...seoPack.keywords,
    ...(p.highlights ?? []),
    ...(p.colours ?? []),
    ...p.specs.map((spec) => `${spec.label} ${spec.value}`),
    cat?.name,
    ser?.name,
    ...p.variants.map((v) => v.sku),
    ...p.variants.flatMap((v) => (v.colourSkus ? Object.values(v.colourSkus) : [])),
    ...p.variants.map((v) => v.size.label)
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();

  haystackCache.set(cacheKey, haystack);
  return haystack;
}

function matches(p: Product, q: string): boolean {
  const haystack = buildProductHaystack(p);
  return q.split(/\s+/).every((token) => haystack.includes(token));
}

export function searchCatalog(query: string, limit = 8): SearchSuggestion[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const out: SearchSuggestion[] = [];

  for (const c of categories) {
    const count = productsIn(c.id);
    if (count === 0) continue;
    if (c.name.toLowerCase().includes(q) || c.subject.toLowerCase().includes(q)) {
      out.push({
        kind: "category",
        label: c.name,
        sublabel: `${count} products`,
        href: `/shop/${c.slug}`,
        imagePublicId: c.image
      });
    }
  }
  for (const s of seriesList) {
    if (!products.some((p) => p.seriesId === s.id && isStorefrontListed(p))) continue;
    if (s.name.toLowerCase().includes(q)) {
      out.push({ kind: "series", label: s.name, sublabel: `${s.surface}`, href: `/shop?series=${s.id}`, imagePublicId: null });
    }
  }
  for (const p of products) {
    if (!isStorefrontListed(p)) continue;
    if (out.length >= limit + out.filter((o) => o.kind !== "product").length) break;
    if (matches(p, q)) {
      out.push({
        kind: "product",
        label: p.name,
        sublabel: categoryName(p.categoryId),
        href: productPath(p),
        imagePublicId: p.media[0]?.publicId ?? null
      });
      if (out.filter((o) => o.kind === "product").length >= limit) break;
    }
  }
  return out;
}

function productsIn(id: string): number {
  return products.filter((p) => p.categoryId === id && isStorefrontListed(p)).length;
}

function categoryName(id: string): string {
  return categories.find((c) => c.id === id)?.name ?? "";
}

export function activeFilterCount(state: ProductFilterState): number {
  let n = 0;
  if (state.subcategoryId) n += 1;
  if (state.seriesIds.length) n += 1;
  if (state.boardType !== "any") n += 1;
  if (state.surfaceKind !== "any") n += 1;
  if (state.magnetic !== "any") n += 1;
  if (state.doubleSided !== "any") n += 1;
  if (state.sizeIds.length) n += state.sizeIds.length;
  if (state.priceBand) n += 1;
  if (state.availability !== "any") n += 1;
  return n;
}

export const FILTER_SIZE_OPTIONS = allSizes().filter((s) => s.label.includes("ft"));

export function countByCategory(): Record<string, number> {
  return Object.fromEntries(categories.map((c) => [c.id, productsIn(c.id)]));
}
