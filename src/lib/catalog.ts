import raw from "@/data/catalog.json";
import driveManifestRaw from "@/data/drive-media-manifest.json";
import faqRaw from "@/data/live-faq.json";
import orgRaw from "@/data/live-org.json";
import { DEMO_PRICING_ENABLED } from "@/lib/config";
import { CATALOG_COPY, type CatalogCopy } from "@/lib/catalog-copy";
import { buildSize } from "@/lib/demo-pricing";
import { extractGoogleDriveId, imageUrl } from "@/lib/media";
import { isDeadSeedMediaId, localCategoryImage, localProductImages } from "@/lib/local-assets";
import { setLiveCompareCuration, type CompareCurationMap } from "@/lib/compare-meta";
import {
  setLiveCheckoutGstConfig,
  setLivePrepaidCancelPolicy,
  setLiveProductReviewSettings,
  type PrepaidCancellationPolicy,
  type ProductReviewSettings,
  type StorefrontCheckoutGstConfig
} from "@/lib/storefront-flags";
import {
  setLiveProductSeoMap,
  setLiveSiteSeoConfig,
  type ProductSeoMap,
  type SiteSeoConfig
} from "@/lib/seo-meta";
import { canonicalProductSlug, internalProductSlug } from "@/lib/product-urls";
import type {
  BoardType,
  Category,
  CollectionGroupKind,
  FaqItem,
  MediaAsset,
  Product,
  ProductSpec,
  Series,
  Subcategory,
  SurfaceKind,
  Variant
} from "@/types";

interface RawVariantEntry {
  sizeLabel: string;
  packQty: number;
  sku?: string;
  colourSkus?: Record<string, string>;
  priceInr: number | null;
  compareAtInr: number | null;
  packageCm?: string | null;
  weightKg?: number | null;
  coreType?: string | null;
}

interface DriveManifestEntry {
  media?: string[];
  aPlusMedia?: string[];
  aPlusBySize?: Record<string, string[]>;
  bySize?: Record<string, string[]>;
  byPack?: Record<string, string>;
  byColour?: Record<string, { default?: string[]; bySize?: Record<string, string[]> }>;
}

const DRIVE_MANIFEST = driveManifestRaw as Record<string, DriveManifestEntry>;

interface RawSeries {
  name: string;
  rank: number;
  surface: string;
  frame: string;
  corners: string;
  sizes: string[];
}

interface RawCategory {
  id: string;
  name: string;
  subject: string;
  description: string;
  image: string | null;
  subcategories: { id: string; name: string; image: string | null }[];
}

interface RawProduct {
  slug: string;
  name: string;
  categoryId: string;
  seriesId: string | null;
  frameGroupKey?: string | null;
  frameSeries?: string | null;
  subcategoryIds: string[];
  magnetic: boolean | null;
  doubleSided: boolean | null;
  sizes: string[];
  variantData?: RawVariantEntry[];
  images: string[];
  aPlusMedia?: string[];
  imageSource: "product" | "video-poster" | "none";
  videoId: string | null;
  surface: string | null;
  frame: string | null;
  corners: string | null;
  boardType?: BoardType;
  surfaceKind?: SurfaceKind;
  enquiryOnly?: boolean;
  needsData?: boolean;
  specs?: ProductSpec[];
  highlights?: string[];
  colours?: string[];
  tags?: string[];
  keywords?: string[];
  warranty?: string | null;
  recommendedUses?: string[];
  targetAudience?: string[];
  seoTitle?: string | null;
  seoDescription?: string | null;
  hsnCode?: string | null;
  gstRatePercent?: number;
  sourceDescription?: string | null;
  published?: boolean;
}

const SERIES_ORDER = ["metallic-premium", "eco-premium", "deluxe-standard", "eco-regular"] as const;

/**
 * Sizes Plusmark supplies as multi-board packs. Only sizes with supplied pack
 * photography are listed, and pack prices wait on Plusmark's rate card.
 */
const PACK_OFFERS: Record<string, Record<string, number[]>> = {
  "eco-regular-white-board": { "1 x 1 ft": [2, 4] }
};

export const brand = {
  ...raw.brand,
  legalName: (orgRaw as { name?: string }).name ?? raw.brand.legalName,
  foundingYear: "2015",
  address: (orgRaw as { address?: Record<string, string> }).address ?? null
};

export const seriesList: Series[] = SERIES_ORDER.map((id) => {
  const s = (raw.series as Record<string, RawSeries>)[id];
  return {
    id,
    name: s.name,
    kind: "series",
    blurb: null,
    image: null,
    active: true,
    rank: s.rank,
    surface: s.surface,
    frame: s.frame,
    corners: s.corners,
    sizes: s.sizes
  };
});
const BASE_SERIES: Series[] = seriesList.map((s) => ({ ...s }));
const baseSeriesById = new Map(BASE_SERIES.map((s) => [s.id, s]));

export const categories: Category[] = (raw.categories as RawCategory[]).map((c) => ({
  id: c.id,
  slug: c.id,
  name: c.name,
  description: c.description,
  subject: c.subject,
  image: localCategoryImage(c.id) ?? c.image,
  subcategories: c.subcategories.map<Subcategory>((s) => ({ id: s.id, name: s.name, image: s.image }))
}));

const seriesById = new Map(seriesList.map((s) => [s.id, s]));
const BASE_CATEGORIES: Category[] = categories.map((c) => ({
  ...c,
  subcategories: c.subcategories.map((s) => ({ ...s }))
}));
const baseCategoryById = new Map(BASE_CATEGORIES.map((c) => [c.id, c]));
const categoryById = new Map(categories.map((c) => [c.id, c]));

const CATEGORY_SUBJECT: Record<string, string> = Object.fromEntries(
  categories.map((c) => [c.id, c.subject])
);

/** Deterministic SKU so the same variant always resolves to the same code. */
function skuFor(product: RawProduct, sizeLabel: string): string {
  const seriesCode = product.seriesId
    ? product.seriesId.split("-").map((p) => p[0]).join("").toUpperCase()
    : "STD";
  const catCode = product.categoryId.slice(0, 3).toUpperCase();
  const sizeCode = sizeLabel
    .replace(/[^0-9a-z]/gi, "")
    .toUpperCase()
    .slice(0, 6)
    .padEnd(6, "0");
  return `PM-${seriesCode}-${catCode}-${sizeCode}`;
}

function sizeId(label: string): string {
  return label
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

function mediaFor(product: RawProduct, series: Series | null): MediaAsset[] {
  const type = CATEGORY_SUBJECT[product.categoryId] ?? "product";
  const alt = `${product.name} - ${series ? `${series.name} ` : ""}${type} by Plusmark`;
  const feedImages = (product.images ?? []).filter(
    (publicId) => !publicId.startsWith("plusmark/videos/") && !isDeadSeedMediaId(publicId)
  );
  // Prefer verified multi-photo / Google Drive product galleries when present; fall back to Cloudinary slugs otherwise.
  const hasRichFeed = feedImages.some((id) => id.startsWith("gdrive:") || id.startsWith("/") || id.startsWith("http")) || feedImages.length > 1;
  if (hasRichFeed) {
    return feedImages.map((publicId) => ({
      publicId,
      alt,
      width: 1400,
      height: 1400,
      source: product.imageSource === "video-poster" ? "video-poster" : "product"
    }));
  }
  const local = localProductImages(product.slug);
  if (local) {
    return local.map((publicId) => ({ publicId, alt, width: 1400, height: 1400, source: "product" }));
  }
  return feedImages.map((publicId) => ({
    publicId,
    alt,
    width: 2000,
    height: 1600,
    source: product.imageSource === "video-poster" ? "video-poster" : "product"
  }));
}

function aPlusMediaFor(product: RawProduct): MediaAsset[] {
  const manifestAPlus = DRIVE_MANIFEST[product.slug]?.aPlusMedia ?? [];
  const ids = (product.aPlusMedia && product.aPlusMedia.length > 0) ? product.aPlusMedia : manifestAPlus;
  return ids.map((publicId, idx) => ({
    publicId,
    alt: `${product.name} — feature banner ${idx + 1}`,
    width: 1600,
    height: 1000,
    source: "a_plus"
  }));
}

function blurbFor(product: RawProduct, copy?: CatalogCopy): string {
  const surface = copy?.surface ?? product.surface;
  const frame = copy?.frame ?? product.frame;
  const specs = [surface, frame].filter((value): value is string => Boolean(value));
  const lead = specs.length ? `${product.name}: ${specs.join(" · ")}.` : `${product.name}.`;
  return `${lead} Made to order in the sizes listed here; confirm the exact specification with Plusmark before dispatch.`;
}

function descriptionFor(product: RawProduct, series: Series | null, copy?: CatalogCopy): string {
  const subject = CATEGORY_SUBJECT[product.categoryId] ?? "board";
  const paragraphs: string[] = [];

  if (copy) {
    paragraphs.push(...copy.about);
  } else if (product.sourceDescription) {
    paragraphs.push(product.sourceDescription);
  } else {
    paragraphs.push(
      `${product.name} is part of the Plusmark ${subject.toLowerCase()} range${series ? ` in the ${series.name} series` : ""
      }.`
    );

    if (series) {
      paragraphs.push(
        `Surface: ${series.surface}. Frame: ${series.frame}. Corners: ${series.corners}.`
      );
    }
  }

  return paragraphs.join("\n\n");
}

function buildVariants(product: RawProduct): Variant[] {
  const packPhotos = DRIVE_MANIFEST[product.slug]?.byPack ?? {};
  const pricingAllowed = DEMO_PRICING_ENABLED && !product.enquiryOnly;

  if (product.variantData && product.variantData.length > 0) {
    return product.variantData.map((item) => {
      const packQty = item.packQty ?? 1;
      const baseId = `${product.slug}--${sizeId(item.sizeLabel)}`;
      const id = packQty > 1 ? `${baseId}--pack-${packQty}` : baseId;
      const priceInr = pricingAllowed && item.priceInr !== null && item.priceInr !== undefined ? Number(item.priceInr) : null;
      const compareAtInr = priceInr !== null && item.compareAtInr !== null && item.compareAtInr !== undefined ? Number(item.compareAtInr) : null;
      const size = buildSize(sizeId(item.sizeLabel), item.sizeLabel);
      const packImageId = packPhotos[`${item.sizeLabel}|${packQty}`];

      return {
        id,
        productId: product.slug,
        sku: item.sku ?? (packQty > 1 ? `${skuFor(product, item.sizeLabel)}-P${packQty}` : skuFor(product, item.sizeLabel)),
        size,
        priceMode: priceInr !== null ? "fixed" : "on_request",
        priceInr,
        compareAtInr,
        stock: null,
        trackInventory: false,
        available: true,
        leadTimeDays: null,
        ...(packQty > 1 ? { packQty } : {}),
        ...(item.colourSkus ? { colourSkus: item.colourSkus } : {}),
        ...(item.packageCm ? { packageCm: item.packageCm } : {}),
        ...(item.weightKg !== undefined && item.weightKg !== null ? { weightKg: item.weightKg } : {}),
        ...(item.coreType ? { coreType: item.coreType } : {}),
        ...(packImageId
          ? {
            imageOverride: {
              publicId: packImageId,
              alt: `${product.name} ${item.sizeLabel} Pack of ${packQty}`,
              width: 1400,
              height: 1400,
              source: "product" as const
            }
          }
          : {})
      };
    });
  }

  const offers = PACK_OFFERS[product.slug] ?? {};
  const variants: Variant[] = [];

  for (const label of product.sizes) {
    const id = `${product.slug}--${sizeId(label)}`;
    const size = buildSize(id.split("--")[1], label);

    variants.push({
      id,
      productId: product.slug,
      sku: skuFor(product, label),
      size,
      priceMode: "on_request",
      priceInr: null,
      compareAtInr: null,
      // Plusmark works make-to-order without list prices for unpriced lines.
      stock: null,
      trackInventory: false,
      available: true,
      leadTimeDays: null
    });

    for (const packQty of offers[label] ?? []) {
      variants.push({
        id: `${id}--pack-${packQty}`,
        productId: product.slug,
        sku: `${skuFor(product, label)}-P${packQty}`,
        size,
        priceMode: "on_request",
        priceInr: null,
        compareAtInr: null,
        stock: null,
        trackInventory: false,
        available: true,
        leadTimeDays: null,
        packQty
      });
    }
  }

  return variants;
}

const FAQ_SECTIONS: { match: RegExp; section: string }[] = [
  { match: /series|HPL|glare|magnetic|ceramic|surfaces|products does/i, section: "Products & Materials" },
  { match: /size|custom|sketch/i, section: "Sizes & Customisation" },
  { match: /supply|GEM|dealer|warranty|quotation|located/i, section: "Supply & Ordering" }
];

// The storefront is retail-only now, so Plusmark's published GEM, dealer and
// quotation answers are not surfaced here. live-faq.json keeps them intact.
const B2B_FAQ_QUESTIONS = /GEM Portal|dealers and distributors|price quotation/i;

export const faqItems: FaqItem[] = (faqRaw as { name: string; acceptedAnswer: { text: string } }[])
  .filter((item) => !B2B_FAQ_QUESTIONS.test(item.name))
  .map((item, index) => ({
    id: `faq-${index + 1}`,
    section: FAQ_SECTIONS.find((s) => s.match.test(item.name))?.section ?? "General",
    question: item.name,
    answer: item.acceptedAnswer.text,
    source: "verified"
  }));

// Curation flag used only for default "Featured" sort order. Plusmark publishes no
// sales statistics, so this is manual selection, not a bestseller ranking.
const FEATURED = new Set([
  "metallic-premium-white-board",
  "metallic-premium-chalk-board",
  "metallic-premium-magnetic-board",
  "metallic-premium-notice-board",
  "eco-premium-white-board",
  "eco-premium-chalk-board",
  "deluxe-standard-white-board",
  "eco-regular-white-board",
  "laminate-mdf-base-clipboard",
  "four-leg-stand",
  "dry-wipe-schedule-board",
  "cork-notice-board"
]);

/** Every catalogue record, including drafts — admin and seed scripts only. */
export const allProducts: Product[] = (raw.products as RawProduct[])
  .map((p) => {
    const series = p.seriesId ? seriesById.get(p.seriesId) ?? null : null;
    const copy = CATALOG_COPY[p.slug];
    const variants = buildVariants(p);
    return {
      id: p.slug,
      slug: p.slug,
      name: p.name,
      categoryId: p.categoryId,
      seriesId: p.seriesId,
      frameGroupKey: p.frameGroupKey ?? null,
      frameSeries: p.frameSeries ?? p.seriesId ?? null,
      subcategoryIds: p.subcategoryIds,
      surface: p.surface ?? copy?.surface ?? null,
      frame: p.frame ?? copy?.frame ?? null,
      corners: p.corners !== undefined && p.corners !== null ? p.corners : copy?.corners ?? null,
      magnetic: Boolean(p.magnetic),
      doubleSided: Boolean(p.doubleSided),
      boardType: p.boardType ?? "n/a",
      surfaceKind: p.surfaceKind ?? "other",
      blurb: blurbFor(p, copy),
      description: descriptionFor(p, series, copy),
      highlights: p.highlights ?? copy?.built ?? [],
      specs: p.specs ?? [],
      colours: p.colours,
      tags: p.tags ?? [],
      keywords: p.keywords ?? [],
      warranty: p.warranty ?? null,
      recommendedUses: p.recommendedUses,
      targetAudience: p.targetAudience,
      seoTitle: p.seoTitle ?? null,
      seoDescription: p.seoDescription ?? null,
      media: mediaFor(p, series),
      aPlusMedia: aPlusMediaFor(p),
      videoId: p.videoId,
      variants,
      priceMode: variants.every((v) => v.priceMode === "on_request") ? "on_request" : "fixed",
      gstRatePercent: p.gstRatePercent ?? 12,
      hsnCode: p.hsnCode ?? null,
      minimumOrderQuantity: 1,
      bulkSuggestionQuantity: 10,
      enquiryOnly: Boolean(p.enquiryOnly),
      needsData: Boolean(p.needsData),
      published: p.published !== false,
      featured: FEATURED.has(p.slug),
      createdAt: "2026-01-01T09:30:00.000Z"
    } satisfies Product;
  })
  .sort((a, b) => (a.seriesId ? 0 : 1) - (b.seriesId ? 0 : 1) || a.name.localeCompare(b.name));

/** Storefront catalogue — drafts never reach the site, sitemap or search. */
export const products: Product[] = allProducts.filter((product) => product.published);

export const industries = (raw.media as { industries: string[] }).industries.map((publicId) => ({
  publicId,
  name: publicId.split("/").pop() ?? publicId,
  slug: publicId.split("/").pop() ?? publicId
}));

export const clients = (raw.media as { clients: string[] }).clients.map((publicId) => ({
  publicId,
  name: (publicId.split("/").pop() ?? publicId).replace(/-/g, " ")
}));

export const institutions: string[] = raw.institutions as unknown as string[];
export const assurances: string[] = raw.assurances as unknown as string[];

/* ------------------------------- accessors ------------------------------- */

export function getProduct(slug: string): Product | undefined {
  const internal = internalProductSlug(slug);
  return products.find((p) => p.slug === slug || p.slug === internal || canonicalProductSlug(p.slug) === slug);
}

/** Resolves a live or static Product from an order line using slug, ID, or variant SKU. */
export function findProductForOrderLine(line: {
  slug?: string | null;
  productId?: string | null;
  sku?: string | null;
}): Product | undefined {
  if (line.slug) {
    const internal = internalProductSlug(line.slug);
    const bySlug = products.find((p) => p.slug === line.slug || p.slug === internal);
    if (bySlug) return bySlug;
  }
  if (line.productId) {
    const byId = products.find((p) => p.id === line.productId || p.slug === line.productId);
    if (byId) return byId;
  }
  if (line.sku) {
    return products.find((p) => p.variants.some((v) => v.sku === line.sku));
  }
  return undefined;
}

export function getCategory(idOrSlug: string): Category | undefined {
  return categories.find((c) => c.id === idOrSlug || c.slug === idOrSlug);
}

export function getSeries(id: string | null): Series | undefined {
  return id ? seriesById.get(id) : undefined;
}

export function productsInCategory(id: string): Product[] {
  return products.filter((p) => p.categoryId === id);
}

export function productsInSubcategory(id: string): Product[] {
  return products.filter((p) => p.subcategoryIds.includes(id));
}

/** True when a product should appear in storefront browse, search, and recommendation lists (published + has a live price). Direct /product/[slug] pages and sitemap remain accessible. */
export function isStorefrontListed(product: Product): boolean {
  return product.published && priceRangeFor(product).min !== null;
}

export function relatedProducts(product: Product, count = 4): Product[] {
  const sameCategory = products.filter(
    (p) => isStorefrontListed(p) && p.categoryId === product.categoryId && p.slug !== product.slug
  );
  const sameSeries = products.filter(
    (p) => isStorefrontListed(p) && p.seriesId === product.seriesId && p.categoryId !== product.categoryId
  );
  const seen = new Set([product.slug]);
  return [...sameCategory, ...sameSeries]
    .filter((p) => (seen.has(p.slug) ? false : (seen.add(p.slug), true)))
    .slice(0, count);
}

export function variantOf(product: Product, variantId: string): Variant | undefined {
  return product.variants.find((v) => v.id === variantId);
}

export function allSizes(): { id: string; label: string }[] {
  const map = new Map<string, string>();
  for (const p of products) for (const v of p.variants) map.set(v.size.id, v.size.label);
  return [...map.entries()].map(([id, label]) => ({ id, label })).sort((a, b) => a.label.localeCompare(b.label));
}

/** Single-board variants, excluding multi-board packs. */
export function baseVariants(product: Product): Variant[] {
  return product.variants.filter((variant) => (variant.packQty ?? 1) === 1);
}

export function priceRangeFor(product: Product): { min: number | null; max: number | null } {
  if (product.enquiryOnly) return { min: null, max: null };
  const values = baseVariants(product)
    .filter((v) => v.available && v.priceMode !== "on_request" && v.priceInr !== null)
    .map((v) => v.priceInr as number);
  if (!values.length) return { min: null, max: null };
  return { min: Math.min(...values), max: Math.max(...values) };
}

export function heroImageFor(publicId: string): string {
  return imageUrl(publicId, { fit: "fill", width: 1600, height: 1000 });
}

/** Resolves SKU for a variant, accounting for Notice Board cloth colour overrides. */
export function skuForVariant(variant: Variant | null, colour?: string | null): string | null {
  if (!variant) return null;
  if (colour && variant.colourSkus?.[colour]) return variant.colourSkus[colour];
  return variant.sku;
}

/**
 * Resolves the best ordered gallery for the selected size, pack, and colour
 * from Drive media manifest entries, falling back to `product.media`.
 */
export function resolveProductGallery(
  product: Product,
  variant?: Variant | null,
  colour?: string | null
): MediaAsset[] {
  const entry = DRIVE_MANIFEST[product.slug];
  if (!entry) return product.media;

  const sizeLabel = variant?.size.label;
  let ids: string[] | undefined;

  if (colour && entry.byColour?.[colour]) {
    const cEntry = entry.byColour[colour];
    if (sizeLabel && cEntry.bySize?.[sizeLabel]?.length) ids = cEntry.bySize[sizeLabel];
    else if (cEntry.default?.length) ids = cEntry.default;
  }

  if (!ids && sizeLabel && entry.bySize?.[sizeLabel]?.length) {
    ids = entry.bySize[sizeLabel];
  }

  // Ensure curated manifest galleries/fixes supersede stale partial DB overrides
  if (!ids && entry.media && entry.media.length > 0) {
    const firstLiveId = product.media[0]?.publicId ?? "";
    const isStaleGraphicClip =
      product.slug === "heavy-duty-clear-acrylic-clipboard" &&
      firstLiveId.includes("1gNrLLm-paNDIU90kRE6i-dN8PLR_H_aI");
    const isStaleMetallicCeramicChalk =
      product.slug === "deluxe-standard-ceramic-chalk-board" &&
      firstLiveId.includes("1GZK4CHWI5QbdKfTDLv3o_07GGGi7mmii");
    const isIncompleteManifestGallery =
      Object.keys(entry.bySize ?? {}).length === 0 &&
      Object.keys(entry.byColour ?? {}).length === 0 &&
      product.media.length < entry.media.length;
    if (product.media.length === 0 || isStaleGraphicClip || isStaleMetallicCeramicChalk || isIncompleteManifestGallery) {
      ids = entry.media;
    }
  }

  if (!ids || ids.length === 0) return product.media;

  // Put explicit pack hero photo first when e.g. Pack of 2 / Pack of 4 has a dedicated lead shot
  let ordered = [...ids];
  if (variant?.imageOverride?.publicId) {
    const packId = variant.imageOverride.publicId;
    ordered = [packId, ...ordered.filter((id) => id !== packId)];
  }

  return ordered.map((publicId, idx) => ({
    publicId,
    alt: `${product.name}${colour ? ` (${colour})` : ""}${sizeLabel ? ` ${sizeLabel}` : ""} — view ${idx + 1}`,
    width: 1400,
    height: 1400,
    source: "product"
  }));
}

/**
 * Resolves the best ordered A+ feature banners for the active product & size,
 * switching the lead banner dynamically to the size-matched hero banner when available.
 */
export function resolveProductAPlus(
  product: Product,
  variant?: Variant | null
): MediaAsset[] {
  const entry = DRIVE_MANIFEST[product.slug];
  const sizeLabel = variant?.size.label;
  const bySizeIds = sizeLabel ? entry?.aPlusBySize?.[sizeLabel] : undefined;
  const fallbackIds = entry?.aPlusMedia ?? [];

  const chosen = bySizeIds && bySizeIds.length > 0 ? bySizeIds : null;
  if (chosen) {
    return chosen.map((publicId, idx) => ({
      publicId,
      alt: `${product.name}${sizeLabel ? ` ${sizeLabel}` : ""} — feature banner ${idx + 1}`,
      width: 1600,
      height: 1000,
      source: "a_plus"
    }));
  }

  if (product.aPlusMedia && product.aPlusMedia.length > 0) {
    return product.aPlusMedia;
  }

  return fallbackIds.map((publicId, idx) => ({
    publicId,
    alt: `${product.name} — feature banner ${idx + 1}`,
    width: 1600,
    height: 1000,
    source: "a_plus"
  }));
}

/**
 * Finds sibling boards across the 4 frame grades sharing the same board family (`frameGroupKey`),
 * ordered canonically by `SERIES_ORDER`.
 */
export const FRAME_TAG_PREFIX = "frame:";
export const FRAME_LINKS_PREFIX = "frame-links:";
export const FRAME_LABEL_PREFIX = "frame-label:";

const CORE_FRAME_SERIES = new Set<string>(SERIES_ORDER);
const LEGACY_FRAME_GROUP_SLUGS = /^(?:key-hanger-board|deluxe-key-hanger-board|(?:deluxe-45mm|eco)-adc-notice-board-(?:single|double)-door)$/;

export function isInternalFrameTag(tag: string): boolean {
  const clean = String(tag).trim().toLowerCase();
  return (
    clean.startsWith(FRAME_TAG_PREFIX) ||
    clean.startsWith(FRAME_LINKS_PREFIX) ||
    clean.startsWith(FRAME_LABEL_PREFIX)
  );
}

export const FRAME_GROUP_OPTIONS: { value: string; label: string }[] = [
  { value: "white-board--non-magnetic", label: "White Board (Non-Magnetic)" },
  { value: "white-board--magnetic", label: "White Board (Magnetic)" },
  { value: "white-board--ceramic", label: "White Board (Ceramic)" },
  { value: "chalk-board--non-magnetic", label: "Chalk Board (Non-Magnetic)" },
  { value: "chalk-board--magnetic", label: "Chalk Board (Magnetic)" },
  { value: "chalk-board--ceramic", label: "Chalk Board (Ceramic)" },
  { value: "double-sided-board", label: "Double-Sided Board" },
  { value: "notice-board--pin-up", label: "Notice Board (Pin-Up)" },
  { value: "adc-notice-board--single-door", label: "ADC Notice Board (Single Door)" },
  { value: "adc-notice-board--double-door", label: "ADC Notice Board (Double Door)" },
  { value: "key-hanger-board", label: "Key Hanger Board" }
];

export function parseFrameTag(tags?: string[] | null): string | null | undefined {
  if (!Array.isArray(tags)) return undefined;
  const hit = tags.find((t) => String(t).trim().toLowerCase().startsWith(FRAME_TAG_PREFIX));
  if (!hit) return undefined;
  const rawVal = hit.trim().slice(FRAME_TAG_PREFIX.length).trim().toLowerCase();
  if (!rawVal || rawVal === "none" || rawVal === "off") return null;
  return rawVal;
}

export const FRAME_TIER_OPTIONS = [
  { id: "metallic-premium", label: "Metallic Premium" },
  { id: "eco-premium", label: "Eco Premium" },
  { id: "deluxe-standard", label: "Deluxe Standard" },
  { id: "eco-regular", label: "Eco Regular" }
] as const;

export type FrameTierId = (typeof FRAME_TIER_OPTIONS)[number]["id"];

export interface FrameLinkEntry {
  tier: FrameTierId | null;
  slug: string;
}

const VALID_FRAME_TIER_IDS = new Set<string>(FRAME_TIER_OPTIONS.map((t) => t.id));

export function parseFrameLinkEntries(tags?: string[] | null): FrameLinkEntry[] {
  if (!Array.isArray(tags)) return [];
  const hit = tags.find((t) => String(t).trim().toLowerCase().startsWith(FRAME_LINKS_PREFIX));
  if (!hit) return [];
  const raw = hit.trim().slice(FRAME_LINKS_PREFIX.length);
  const out: FrameLinkEntry[] = [];
  const seen = new Set<string>();
  for (const part of raw.split(/[|;]+/)) {
    const clean = part.trim().toLowerCase();
    if (!clean) continue;
    const eqIdx = clean.indexOf("=");
    let tier: FrameTierId | null = null;
    let slug = clean;
    if (eqIdx > 0) {
      const maybeTier = clean.slice(0, eqIdx).trim();
      const maybeSlug = clean.slice(eqIdx + 1).trim();
      if (maybeSlug) {
        slug = maybeSlug;
        if (VALID_FRAME_TIER_IDS.has(maybeTier)) {
          tier = maybeTier as FrameTierId;
        }
      }
    }
    if (!slug || seen.has(slug)) continue;
    seen.add(slug);
    out.push({ tier, slug });
  }
  return out;
}

export function parseFrameLinksTag(tags?: string[] | null): string[] {
  return parseFrameLinkEntries(tags).map((e) => e.slug);
}

export function parseFrameLinkTierMap(tags?: string[] | null): Record<string, string> {
  const map: Record<string, string> = {};
  for (const entry of parseFrameLinkEntries(tags)) {
    if (entry.tier) map[entry.slug] = entry.tier;
  }
  return map;
}

export function parseFrameLabelTag(tags?: string[] | null): string | null {
  if (!Array.isArray(tags)) return null;
  const hit = tags.find((t) => String(t).trim().toLowerCase().startsWith(FRAME_LABEL_PREFIX));
  if (!hit) return null;
  const raw = hit.trim().slice(FRAME_LABEL_PREFIX.length).trim();
  return raw || null;
}

export function canonicalFrameSeries(
  seriesId?: string | null,
  slug?: string | null,
  frame?: string | null
): string | null {
  if (seriesId && (SERIES_ORDER as readonly string[]).includes(seriesId)) return seriesId;
  const hay = `${slug ?? ""} ${frame ?? ""}`.toLowerCase();
  for (const sid of SERIES_ORDER) {
    if (hay.includes(sid) || hay.includes(sid.replace("-", " "))) return sid;
  }
  if (hay.includes("metallic")) return "metallic-premium";
  if (hay.includes("deluxe")) return "deluxe-standard";
  if (hay.includes("eco") && (hay.includes("dual-tone") || hay.includes("dual tone") || hay.includes("premium"))) {
    return "eco-premium";
  }
  if (hay.includes("eco")) return "eco-regular";
  return seriesId ?? null;
}

/**
 * Computes the canonical frame switcher group for a product:
 * - Explicit `frame:off` disables grouping, `frame:<group>` sets exact group
 * - Custom `frame-links:` disables auto family grouping so Admin picks exact siblings
 * - Auto-detection only applies to the 4 core frame series & legacy ADC/key-hanger pairs,
 *   so newly added custom products never accidentally inherit Eco Premium / other frames.
 */
export function deriveFrameGroupKey(input: {
  slug?: string | null;
  name?: string | null;
  categoryId?: string | null;
  seriesId?: string | null;
  boardType?: BoardType | string | null;
  surfaceKind?: SurfaceKind | string | null;
  doubleSided?: boolean | null;
  tags?: string[] | null;
}): string | null {
  const explicit = parseFrameTag(input.tags);
  if (explicit !== undefined) return explicit;
  if (parseFrameLinksTag(input.tags).length > 0) return null;

  const cleanSlug = (input.slug ?? "").trim().toLowerCase();
  const cleanSeries = (input.seriesId ?? "").trim().toLowerCase();
  const isCoreSeries = Boolean(cleanSeries && CORE_FRAME_SERIES.has(cleanSeries));
  const isLegacyPair = Boolean(cleanSlug && LEGACY_FRAME_GROUP_SLUGS.test(cleanSlug));
  if (!isCoreSeries && !isLegacyPair) {
    return null;
  }

  const slugName = `${input.slug ?? ""} ${input.name ?? ""}`.toLowerCase();
  const cat = (input.categoryId ?? "").trim();
  const bt = (input.boardType ?? "n/a").trim();
  const sk = (input.surfaceKind ?? "other").trim();
  const ds = Boolean(input.doubleSided);

  if (ds || cat === "double-sided-boards") return "double-sided-board";
  if (cat === "white-boards" || (sk === "marker" && cat === "")) {
    if (sk === "marker" || cat === "white-boards") {
      if (bt === "ceramic") return "white-board--ceramic";
      if (bt === "magnetic") return "white-board--magnetic";
      if (bt === "non-magnetic" || bt === "n/a") return "white-board--non-magnetic";
    }
  }
  if (cat === "chalk-boards" || sk === "chalk") {
    if (bt === "ceramic") return "chalk-board--ceramic";
    if (bt === "magnetic") return "chalk-board--magnetic";
    if (bt === "non-magnetic" || bt === "n/a") return "chalk-board--non-magnetic";
  }
  if (cat === "notice-boards" || (sk === "pin-up" && cat !== "acrylic-door-cover-notice-boards")) {
    if (slugName.includes("cork") || slugName.includes("combination") || slugName.includes("fabric")) return null;
    return "notice-board--pin-up";
  }
  if (cat === "acrylic-door-cover-notice-boards") {
    if (/double[\s-]*door/.test(slugName)) return "adc-notice-board--double-door";
    if (/single[\s-]*door/.test(slugName)) return "adc-notice-board--single-door";
  }
  if (/key[\s-]*hanger/.test(slugName)) return "key-hanger-board";
  return null;
}

function extractColoursFromLiveRow(row: Pick<LiveRow, "specs" | "product_options">): string[] | undefined {
  const colorOpt = (row.product_options ?? []).find((o) => o.kind === "color");
  const fromOpts = (colorOpt?.product_option_values ?? []).map((v) => v.value.trim()).filter(Boolean);
  if (fromOpts.length > 0) return fromOpts;

  const colourSpec = (row.specs ?? []).find((s) => /^(?:felt\s+)?colou?rs?$/i.test(String(s.label ?? "").trim()));
  if (colourSpec?.value) {
    const parsed = String(colourSpec.value)
      .split(/,\s*|\s+and\s+/)
      .map((c) => c.trim().replace(/\.$/, ""))
      .filter(Boolean);
    if (parsed.length > 0) return parsed;
  }
  return undefined;
}

export function frameSiblingsFor(product: Product): Product[] {
  const linkedSlugs = product.frameLinks ?? parseFrameLinksTag(product.tags);
  if (linkedSlugs.length > 0) {
    const bySlug = new Map(products.map((p) => [p.slug.toLowerCase(), p]));
    const out: Product[] = [product];
    const seen = new Set<string>([product.slug.toLowerCase()]);
    for (const s of linkedSlugs) {
      if (seen.has(s)) continue;
      const match = bySlug.get(s);
      if (match && match.published) {
        out.push(match);
        seen.add(s);
      }
    }
    return out.length > 1 ? out : [];
  }
  if (!product.frameGroupKey) return [];
  const rankMap = new Map<string, number>(SERIES_ORDER.map((id, i) => [id, i]));
  return products
    .filter((p) => p.published && p.frameGroupKey === product.frameGroupKey)
    .sort((a, b) => {
      const ra = rankMap.get(a.frameSeries ?? a.seriesId ?? "") ?? 99;
      const rb = rankMap.get(b.frameSeries ?? b.seriesId ?? "") ?? 99;
      return ra - rb || a.name.localeCompare(b.name);
    });
}

export function matchingVariantForSize(
  target: Product,
  sizeLabel?: string | null,
  packQty?: number | null
): Variant | null {
  if (!sizeLabel) return null;
  const desiredPack = packQty ?? 1;
  return (
    target.variants.find((v) => v.size.label === sizeLabel && (v.packQty ?? 1) === desiredPack && v.available) ??
    target.variants.find((v) => v.size.label === sizeLabel && (v.packQty ?? 1) === 1 && v.available) ??
    target.variants.find((v) => v.size.label === sizeLabel) ??
    null
  );
}

/**
 * Matches a sibling frame's closest available variant so every available frame option
 * remains visible in the PDP frame switcher even when the current size is narrower
 * than that frame's size range (e.g., 1x1 ft Eco -> 2x3 ft Metallic / 3x4 ft Deluxe).
 */
export function bestMatchingVariantForFrame(
  target: Product,
  sizeLabel?: string | null,
  packQty?: number | null
): { variant: Variant; exactSize: boolean } | null {
  const exact = matchingVariantForSize(target, sizeLabel, packQty);
  if (exact && exact.available) {
    return { variant: exact, exactSize: true };
  }

  const available = target.variants.filter((v) => v.available);
  if (available.length === 0) return null;

  const single = available.filter((v) => (v.packQty ?? 1) === 1);
  const pool = single.length > 0 ? single : available;

  if (sizeLabel) {
    const dim = /^(\d+(?:\.\d+)?)\s*x\s*(\d+(?:\.\d+)?)/i.exec(sizeLabel);
    if (dim) {
      const targetArea = Number(dim[1]) * Number(dim[2]);
      let closest: Variant | null = null;
      let bestDelta = Number.POSITIVE_INFINITY;
      for (const candidate of pool) {
        const cdim = /^(\d+(?:\.\d+)?)\s*x\s*(\d+(?:\.\d+)?)/i.exec(candidate.size.label);
        if (!cdim) continue;
        const delta = Math.abs(Number(cdim[1]) * Number(cdim[2]) - targetArea);
        if (delta < bestDelta) {
          bestDelta = delta;
          closest = candidate;
        }
      }
      if (closest) return { variant: closest, exactSize: false };
    }
  }

  const fallback =
    pool.find((v) => v.priceInr !== null && v.priceMode !== "on_request") ??
    pool[0];
  return fallback ? { variant: fallback, exactSize: false } : null;
}

/* ------------------------------ live overlay ------------------------------ */
/*
 * The built-in catalogue above is the starting point. The backend (Supabase) is the authority for what is
 * published, what things cost and which products exist: prices and visibility edited in the admin, new
 * products, and new variants are applied on top of it. The server refreshes this about once a minute and
 * the browser applies the same snapshot, so every sync accessor above keeps working unchanged.
 */

/** A row as read from the database (products with media, options and variants embedded). */
export interface LiveRow {
  slug: string;
  name: string;
  category_id: string;
  series_id: string | null;
  subcategory_ids: string[] | null;
  surface: string | null;
  frame: string | null;
  corners: string | null;
  magnetic: boolean;
  double_sided: boolean;
  board_type: BoardType;
  surface_kind: SurfaceKind;
  blurb: string | null;
  description: string | null;
  specs: ProductSpec[] | null;
  video_id: string | null;
  tags?: string[] | null;
  price_mode: "fixed" | "on_request";
  gst_rate: number | string;
  hsn_code: string | null;
  bulk_suggestion_quantity: number;
  enquiry_only: boolean;
  needs_data: boolean;
  featured: boolean;
  amazon_url?: string | null;
  amazon_price_inr?: number | string | null;
  flipkart_url?: string | null;
  flipkart_price_inr?: number | string | null;
  created_at: string;
  product_media: { public_id: string; alt: string | null; width: number | null; height: number | null; source: string; sort_order: number }[];
  product_options?: {
    kind: string;
    name: string;
    sort_order: number;
    product_option_values: { value: string; swatch_hex: string | null; sort_order: number }[];
  }[];
  product_variants: {
    sku: string;
    external_ref: string | null;
    title: string;
    options: Record<string, string>;
    price_mode: "fixed" | "on_request";
    price_inr: number | string | null;
    compare_at_inr: number | string | null;
    stock: number;
    track_inventory: boolean;
    allow_backorder: boolean;
    available: boolean;
    lead_time_days: number | null;
    pack_qty: number;
    weight_g?: number | null;
    sort_order: number;
    id: string;
  }[];
}

export interface LiveCategoryRow {
  id: string;
  parent_id: string | null;
  name: string;
  description: string | null;
  subject: string | null;
  image: string | null;
  sort_order: number;
  active: boolean;
}

export interface LiveSeriesRow {
  id: string;
  name: string;
  rank: number;
  surface?: string | null;
  frame?: string | null;
  corners?: string | null;
  sizes?: string[] | null;
  kind?: CollectionGroupKind | null;
  blurb?: string | null;
  image?: string | null;
  active?: boolean | null;
}

export interface LiveProductOverride {
  variants: Record<
    string,
    Pick<Variant, "sku" | "priceInr" | "compareAtInr" | "available" | "stock" | "trackInventory" | "leadTimeDays" | "weightKg">
  >;
  added: Variant[];
  featured: boolean;
  name: string;
  categoryId?: string;
  seriesId?: string | null;
  subcategoryIds?: string[];
  surface: string | null;
  frame: string | null;
  corners: string | null;
  magnetic: boolean;
  doubleSided: boolean;
  boardType: BoardType;
  surfaceKind: SurfaceKind;
  blurb?: string | null;
  description?: string | null;
  specs?: ProductSpec[] | null;
  videoId?: string | null;
  tags?: string[] | null;
  colours?: string[];
  gstRatePercent: number;
  hsnCode: string | null;
  bulkSuggestionQuantity: number;
  enquiryOnly: boolean;
  needsData: boolean;
  media?: MediaAsset[];
  aPlusMedia?: MediaAsset[];
  amazonUrl?: string | null;
  amazonPriceInr?: number | null;
  flipkartUrl?: string | null;
  flipkartPriceInr?: number | null;
}

export interface LiveCatalog {
  publishedSlugs: string[];
  /** Live database state for built-in products, keyed by slug. */
  overrides: Record<string, LiveProductOverride>;
  /** Products that exist only in the database. */
  extra: Product[];
  /** Live active categories and subcategories from Supabase. */
  categories?: LiveCategoryRow[];
  /** Live active collections & series from Supabase. */
  series?: LiveSeriesRow[];
  /** Live comparison attributes curated by Admin or AI Copilot. */
  compareCuration?: CompareCurationMap;
  /** Per-product review visibility flags curated by Admin. */
  reviewSettings?: ProductReviewSettings;
  /** Checkout B2B GSTIN settings curated by Admin. */
  checkoutGstConfig?: StorefrontCheckoutGstConfig;
  /** Prepaid cancellation fee & free time window configured by Admin. */
  prepaidCancelPolicy?: PrepaidCancellationPolicy;
  /** Per-product SEO title/description/keywords & Google Merchant category overrides. */
  seoOverrides?: ProductSeoMap;
  /** Storewide SEO settings (GSC verification, default keywords). */
  siteSeoConfig?: SiteSeoConfig;
}

const BASE_SLUGS = new Set(allProducts.map((p) => p.slug));
const BASE_VARIANT_IDS = new Map(allProducts.map((p) => [p.slug, new Set(p.variants.map((v) => v.id))]));
const liveExtraSlugs = new Set<string>();
/** Variants that were added to built-in products by an earlier overlay, so a refresh can remove them first. */
const liveAddedVariants = new Map<string, Set<string>>();

const asNumber = (value: number | string | null): number | null => (value === null || value === undefined ? null : Number(value));

function variantFromRow(row: LiveRow["product_variants"][number], slug: string): Variant {
  const label = row.options?.Size ?? row.title;
  return {
    id: row.external_ref ?? row.sku,
    productId: slug,
    sku: row.sku,
    size: buildSize(sizeId(label), label),
    priceMode: row.price_mode === "fixed" && row.price_inr !== null ? "fixed" : "on_request",
    priceInr: row.price_mode === "fixed" ? asNumber(row.price_inr) : null,
    compareAtInr: asNumber(row.compare_at_inr),
    stock: row.track_inventory ? row.stock : null,
    trackInventory: row.track_inventory,
    available: row.available && (!row.track_inventory || row.stock > 0 || row.allow_backorder),
    leadTimeDays: row.lead_time_days,
    packQty: row.pack_qty > 1 ? row.pack_qty : undefined,
    ...(row.weight_g ? { weightKg: Math.round((row.weight_g / 1000) * 1000) / 1000 } : {})
  };
}

function splitRowMedia(row: LiveRow, subject: string): { media: MediaAsset[]; aPlusMedia: MediaAsset[] } {
  const sorted = [...row.product_media]
    .filter((m) => m.public_id && !isDeadSeedMediaId(m.public_id))
    .sort((a, b) => a.sort_order - b.sort_order)
    .map((m) => ({
      publicId: m.public_id,
      alt: m.alt ?? `${row.name} - ${subject} by Plusmark`,
      width: m.width ?? 1400,
      height: m.height ?? 1400,
      source: ((m.source as MediaAsset["source"]) ?? "product")
    }));
  return {
    media: sorted.filter((m) => m.source !== "a_plus"),
    aPlusMedia: sorted.filter((m) => m.source === "a_plus")
  };
}

function productFromRow(row: LiveRow): Product {
  const variants = [...row.product_variants].sort((a, b) => a.sort_order - b.sort_order).map((v) => variantFromRow(v, row.slug));
  const subject = categoryById.get(row.category_id)?.subject ?? "product";
  const { media, aPlusMedia } = splitRowMedia(row, subject);
  const colours = extractColoursFromLiveRow(row);
  const frameLinks = parseFrameLinksTag(row.tags);
  const frameLinkTiers = parseFrameLinkTierMap(row.tags);
  const frameLabel = parseFrameLabelTag(row.tags);
  const frameGroupKey = deriveFrameGroupKey({
    slug: row.slug,
    name: row.name,
    categoryId: row.category_id,
    seriesId: row.series_id,
    boardType: row.board_type,
    surfaceKind: row.surface_kind,
    doubleSided: row.double_sided,
    tags: row.tags
  });
  return {
    id: row.slug,
    slug: row.slug,
    name: row.name,
    categoryId: row.category_id,
    seriesId: row.series_id,
    frameGroupKey,
    frameSeries: canonicalFrameSeries(row.series_id, row.slug, row.frame),
    ...(frameLinks.length > 0 ? { frameLinks } : {}),
    ...(Object.keys(frameLinkTiers).length > 0 ? { frameLinkTiers } : {}),
    ...(frameLabel ? { frameLabel } : {}),
    subcategoryIds: row.subcategory_ids ?? [],
    surface: row.surface,
    frame: row.frame,
    corners: row.corners,
    magnetic: row.magnetic,
    doubleSided: row.double_sided,
    boardType: row.board_type,
    surfaceKind: row.surface_kind,
    blurb: row.blurb ?? row.name,
    description: row.description ?? row.blurb ?? row.name,
    specs: row.specs ?? [],
    ...(colours ? { colours } : {}),
    ...(row.tags ? { tags: row.tags, keywords: row.tags.filter((t) => !isInternalFrameTag(t)) } : {}),
    media,
    aPlusMedia,
    videoId: row.video_id,
    variants,
    priceMode: variants.every((v) => v.priceMode === "on_request") ? "on_request" : "fixed",
    gstRatePercent: Number(row.gst_rate),
    hsnCode: row.hsn_code,
    minimumOrderQuantity: 1,
    bulkSuggestionQuantity: row.bulk_suggestion_quantity,
    enquiryOnly: row.enquiry_only,
    needsData: row.needs_data,
    published: true,
    featured: row.featured,
    amazonUrl: row.amazon_url ?? null,
    amazonPriceInr: asNumber(row.amazon_price_inr ?? null),
    flipkartUrl: row.flipkart_url ?? null,
    flipkartPriceInr: asNumber(row.flipkart_price_inr ?? null),
    createdAt: row.created_at
  };
}

function applyLiveCategories(rows: LiveCategoryRow[] | undefined): void {
  if (!rows || rows.length === 0) return;
  const activeRows = rows.filter((row) => row.active !== false).sort((a, b) => a.sort_order - b.sort_order);
  const topRows = activeRows.filter((row) => !row.parent_id);
  if (topRows.length === 0) return;

  const subsByParent = new Map<string, Subcategory[]>();
  for (const row of activeRows) {
    if (!row.parent_id) continue;
    const baseParent = baseCategoryById.get(row.parent_id);
    const baseSub = baseParent?.subcategories.find((s) => s.id === row.id);
    const list = subsByParent.get(row.parent_id) ?? [];
    list.push({
      id: row.id,
      name: row.name,
      image: row.image ?? baseSub?.image ?? null
    });
    subsByParent.set(row.parent_id, list);
  }

  const nextCategories: Category[] = topRows.map((row) => {
    const baseCat = baseCategoryById.get(row.id);
    return {
      id: row.id,
      slug: row.id,
      name: row.name,
      description: row.description ?? baseCat?.description ?? "",
      subject: row.subject ?? baseCat?.subject ?? row.name,
      image: (/^https?:|^gdrive:/i.test(row.image ?? "") ? row.image : null) ?? localCategoryImage(row.id) ?? row.image ?? baseCat?.image ?? null,
      subcategories: subsByParent.get(row.id) ?? []
    };
  });

  categories.splice(0, categories.length, ...nextCategories);
  categoryById.clear();
  for (const c of categories) {
    categoryById.set(c.id, c);
    CATEGORY_SUBJECT[c.id] = c.subject;
  }
}

function applyLiveSeries(rows: LiveSeriesRow[] | undefined): void {
  if (!rows || rows.length === 0) return;
  const activeRows = rows
    .filter((row) => row.active !== false)
    .sort((a, b) => (a.rank ?? 0) - (b.rank ?? 0) || a.name.localeCompare(b.name));
  const nextSeries: Series[] = activeRows.map((row) => {
    const base = baseSeriesById.get(row.id);
    return {
      id: row.id,
      name: row.name,
      kind: row.kind === "collection" || row.kind === "series" ? row.kind : base?.kind ?? "series",
      blurb: row.blurb ?? base?.blurb ?? null,
      image: row.image ?? base?.image ?? null,
      active: row.active !== false,
      rank: Number(row.rank ?? base?.rank ?? 0),
      surface: row.surface ?? base?.surface ?? "",
      frame: row.frame ?? base?.frame ?? "",
      corners: row.corners ?? base?.corners ?? "",
      sizes: Array.isArray(row.sizes) ? row.sizes : base?.sizes ?? []
    };
  });
  if (nextSeries.length === 0) return;
  seriesList.splice(0, seriesList.length, ...nextSeries);
  seriesById.clear();
  for (const s of seriesList) {
    seriesById.set(s.id, s);
  }
}

/** Turns the rows into a small snapshot: only what differs from the built-in catalogue. */
export function buildLiveCatalog(
  rows: LiveRow[],
  liveCategories?: LiveCategoryRow[],
  liveSeries?: LiveSeriesRow[],
  liveMarketplace?: Record<
    string,
    { amazonUrl?: string | null; amazonPriceInr?: number | null; flipkartUrl?: string | null; flipkartPriceInr?: number | null }
  >,
  liveCompareCuration?: CompareCurationMap
): LiveCatalog {
  const overrides: LiveCatalog["overrides"] = {};
  const extra: Product[] = [];
  if (liveSeries && liveSeries.length > 0) {
    applyLiveSeries(liveSeries);
  }
  if (liveCategories && liveCategories.length > 0) {
    applyLiveCategories(liveCategories);
  }
  for (const row of rows) {
    const mp = liveMarketplace?.[row.slug];
    if (!BASE_SLUGS.has(row.slug)) {
      const p = productFromRow(row);
      p.amazonUrl = row.amazon_url ?? mp?.amazonUrl ?? null;
      p.amazonPriceInr = asNumber(row.amazon_price_inr ?? null) ?? mp?.amazonPriceInr ?? null;
      p.flipkartUrl = row.flipkart_url ?? mp?.flipkartUrl ?? null;
      p.flipkartPriceInr = asNumber(row.flipkart_price_inr ?? null) ?? mp?.flipkartPriceInr ?? null;
      extra.push(p);
      continue;
    }
    const known = BASE_VARIANT_IDS.get(row.slug) ?? new Set<string>();
    const subject = categoryById.get(row.category_id)?.subject ?? "product";
    const { media, aPlusMedia } = splitRowMedia(row, subject);
    const hasCustomMedia =
      media.some((m) => extractGoogleDriveId(m.publicId) !== null || /^https?:|^\//.test(m.publicId)) ||
      (!localProductImages(row.slug) && media.length > 0);
    const entry: LiveProductOverride = {
      variants: {},
      added: [],
      featured: row.featured,
      name: row.name,
      categoryId: row.category_id,
      seriesId: row.series_id,
      subcategoryIds: row.subcategory_ids ?? [],
      surface: row.surface,
      frame: row.frame,
      corners: row.corners,
      magnetic: row.magnetic,
      doubleSided: row.double_sided,
      boardType: row.board_type,
      surfaceKind: row.surface_kind,
      blurb: row.blurb,
      description: row.description,
      specs: row.specs,
      videoId: row.video_id,
      tags: row.tags ?? null,
      colours: extractColoursFromLiveRow(row),
      gstRatePercent: Number(row.gst_rate),
      hsnCode: row.hsn_code,
      bulkSuggestionQuantity: row.bulk_suggestion_quantity,
      enquiryOnly: row.enquiry_only,
      needsData: row.needs_data,
      amazonUrl: row.amazon_url ?? mp?.amazonUrl ?? null,
      amazonPriceInr: asNumber(row.amazon_price_inr ?? null) ?? mp?.amazonPriceInr ?? null,
      flipkartUrl: row.flipkart_url ?? mp?.flipkartUrl ?? null,
      flipkartPriceInr: asNumber(row.flipkart_price_inr ?? null) ?? mp?.flipkartPriceInr ?? null,
      ...(hasCustomMedia ? { media } : {}),
      aPlusMedia
    };
    for (const v of row.product_variants) {
      const mapped = variantFromRow(v, row.slug);
      if (known.has(mapped.id)) {
        entry.variants[mapped.id] = {
          sku: mapped.sku,
          priceInr: mapped.priceInr,
          compareAtInr: mapped.compareAtInr,
          available: mapped.available,
          stock: mapped.stock,
          trackInventory: mapped.trackInventory,
          leadTimeDays: mapped.leadTimeDays,
          ...(mapped.weightKg !== undefined ? { weightKg: mapped.weightKg } : {})
        };
      } else {
        entry.added.push(mapped);
      }
    }
    overrides[row.slug] = entry;
  }
  return {
    publishedSlugs: rows.map((r) => r.slug),
    overrides,
    extra,
    ...(liveCategories && liveCategories.length > 0 ? { categories: liveCategories } : {}),
    ...(liveSeries && liveSeries.length > 0 ? { series: liveSeries } : {}),
    ...(liveCompareCuration && Object.keys(liveCompareCuration).length > 0 ? { compareCuration: liveCompareCuration } : {})
  };
}

const compactCatalogCache = new WeakMap<LiveCatalog, LiveCatalog>();
let appliedLiveSnapshot: LiveCatalog | null = null;
let catalogRevision = 0;
const catalogListeners = new Set<() => void>();

export function getCatalogRevision(): number {
  return catalogRevision;
}

export function subscribeCatalog(listener: () => void): () => void {
  catalogListeners.add(listener);
  return () => {
    catalogListeners.delete(listener);
  };
}

/**
 * Strips heavy PDP-only copy (descriptions, specs, A+ galleries) from the layout
 * hydration payload so route transitions only carry fields client UI components need.
 */
export function compactLiveCatalog(live: LiveCatalog | null): LiveCatalog | null {
  if (!live) return null;
  const cached = compactCatalogCache.get(live);
  if (cached) return cached;
  const overrides: LiveCatalog["overrides"] = {};
  for (const [slug, entry] of Object.entries(live.overrides)) {
    overrides[slug] = {
      variants: entry.variants,
      added: entry.added,
      featured: entry.featured,
      name: entry.name,
      categoryId: entry.categoryId,
      seriesId: entry.seriesId,
      subcategoryIds: entry.subcategoryIds,
      surface: entry.surface,
      frame: entry.frame,
      corners: entry.corners,
      magnetic: entry.magnetic,
      doubleSided: entry.doubleSided,
      boardType: entry.boardType,
      surfaceKind: entry.surfaceKind,
      tags: entry.tags ?? null,
      ...(entry.colours ? { colours: entry.colours } : {}),
      gstRatePercent: entry.gstRatePercent,
      hsnCode: entry.hsnCode,
      bulkSuggestionQuantity: entry.bulkSuggestionQuantity,
      enquiryOnly: entry.enquiryOnly,
      needsData: entry.needsData,
      amazonUrl: entry.amazonUrl ?? null,
      amazonPriceInr: entry.amazonPriceInr ?? null,
      flipkartUrl: entry.flipkartUrl ?? null,
      flipkartPriceInr: entry.flipkartPriceInr ?? null,
      ...(entry.media && entry.media.length > 0 ? { media: entry.media.slice(0, 1) } : {})
    };
  }
  const extra = live.extra.map((p) => ({
    ...p,
    blurb: p.blurb,
    description: "",
    specs: [],
    media: p.media.slice(0, 1),
    aPlusMedia: [],
    videoId: null
  }));
  const compact: LiveCatalog = {
    publishedSlugs: live.publishedSlugs,
    overrides,
    extra,
    ...(live.categories ? { categories: live.categories } : {}),
    ...(live.series ? { series: live.series } : {}),
    ...(live.compareCuration ? { compareCuration: live.compareCuration } : {}),
    ...(live.reviewSettings ? { reviewSettings: live.reviewSettings } : {}),
    ...(live.checkoutGstConfig ? { checkoutGstConfig: live.checkoutGstConfig } : {}),
    ...(live.seoOverrides ? { seoOverrides: live.seoOverrides } : {}),
    ...(live.siteSeoConfig ? { siteSeoConfig: live.siteSeoConfig } : {})
  };
  compactCatalogCache.set(live, compact);
  return compact;
}

/** Applies a snapshot to the in-memory catalogue. Safe to call repeatedly; the newest snapshot wins. */
export function applyLiveCatalog(live: LiveCatalog | null): void {
  if (!live || live === appliedLiveSnapshot) return;
  appliedLiveSnapshot = live;
  if (live.compareCuration) {
    setLiveCompareCuration(live.compareCuration);
  }
  if (live.reviewSettings) {
    setLiveProductReviewSettings(live.reviewSettings);
  }
  if (live.checkoutGstConfig) {
    setLiveCheckoutGstConfig(live.checkoutGstConfig);
  }
  if (live.prepaidCancelPolicy) {
    setLivePrepaidCancelPolicy(live.prepaidCancelPolicy);
  }
  if (live.seoOverrides) {
    setLiveProductSeoMap(live.seoOverrides);
  }
  if (live.siteSeoConfig) {
    setLiveSiteSeoConfig(live.siteSeoConfig);
  }
  applyLiveSeries(live.series);
  applyLiveCategories(live.categories);
  if (live.publishedSlugs.length === 0) return;
  const published = new Set(live.publishedSlugs);

  // take back anything an earlier snapshot added
  for (const slug of liveExtraSlugs) {
    const index = allProducts.findIndex((p) => p.slug === slug);
    if (index >= 0) allProducts.splice(index, 1);
  }
  liveExtraSlugs.clear();
  for (const [slug, ids] of liveAddedVariants) {
    const product = allProducts.find((p) => p.slug === slug);
    if (product) product.variants = product.variants.filter((v) => !ids.has(v.id));
  }
  liveAddedVariants.clear();

  for (const product of allProducts) {
    if (!BASE_SLUGS.has(product.slug)) continue;
    const entry = live.overrides[product.slug];
    product.published = published.has(product.slug);
    if (!entry) continue;
    product.featured = entry.featured;
    product.name = entry.name;
    if (entry.categoryId !== undefined) product.categoryId = entry.categoryId;
    if (entry.seriesId !== undefined) product.seriesId = entry.seriesId;
    if (entry.subcategoryIds !== undefined) product.subcategoryIds = entry.subcategoryIds;
    product.surface = entry.surface;
    product.frame = entry.frame;
    product.corners = entry.corners;
    product.magnetic = entry.magnetic;
    product.doubleSided = entry.doubleSided;
    product.boardType = entry.boardType;
    product.surfaceKind = entry.surfaceKind;
    if (entry.blurb !== undefined && entry.blurb !== null) product.blurb = entry.blurb;
    if (entry.description !== undefined && entry.description !== null) product.description = entry.description;
    if (entry.specs !== undefined && entry.specs !== null) product.specs = entry.specs;
    if (entry.tags !== undefined && entry.tags !== null) {
      product.tags = entry.tags;
      product.keywords = entry.tags.filter((t) => !isInternalFrameTag(t));
      const links = parseFrameLinksTag(entry.tags);
      const linkTiers = parseFrameLinkTierMap(entry.tags);
      product.frameLinks = links.length > 0 ? links : undefined;
      product.frameLinkTiers = Object.keys(linkTiers).length > 0 ? linkTiers : undefined;
      product.frameLabel = parseFrameLabelTag(entry.tags);
    }
    if (entry.colours && entry.colours.length > 0) product.colours = entry.colours;
    product.frameGroupKey = deriveFrameGroupKey({
      slug: product.slug,
      name: product.name,
      categoryId: product.categoryId,
      seriesId: product.seriesId,
      boardType: product.boardType,
      surfaceKind: product.surfaceKind,
      doubleSided: product.doubleSided,
      tags: product.tags
    });
    product.frameSeries = canonicalFrameSeries(product.seriesId, product.slug, product.frame) ?? product.frameSeries;
    if (entry.videoId !== undefined) product.videoId = entry.videoId;
    if (entry.media && entry.media.length > 0) product.media = entry.media;
    if (entry.aPlusMedia && entry.aPlusMedia.length > 0) product.aPlusMedia = entry.aPlusMedia;
    if (Number.isFinite(entry.gstRatePercent) && entry.gstRatePercent >= 0) product.gstRatePercent = entry.gstRatePercent;
    if (entry.hsnCode) product.hsnCode = entry.hsnCode;
    product.bulkSuggestionQuantity = entry.bulkSuggestionQuantity;
    product.enquiryOnly = entry.enquiryOnly;
    product.needsData = entry.needsData;
    if (entry.amazonUrl !== undefined) product.amazonUrl = entry.amazonUrl;
    if (entry.amazonPriceInr !== undefined) product.amazonPriceInr = entry.amazonPriceInr;
    if (entry.flipkartUrl !== undefined) product.flipkartUrl = entry.flipkartUrl;
    if (entry.flipkartPriceInr !== undefined) product.flipkartPriceInr = entry.flipkartPriceInr;
    for (const variant of product.variants) {
      const o = entry.variants[variant.id];
      if (!o) {
        variant.available = false;
        continue;
      }
      if (o.sku) variant.sku = o.sku;
      variant.priceInr = o.priceInr;
      variant.priceMode = o.priceInr === null ? "on_request" : "fixed";
      variant.compareAtInr = o.compareAtInr;
      variant.available = o.available;
      variant.stock = o.stock;
      variant.trackInventory = o.trackInventory;
      variant.leadTimeDays = o.leadTimeDays;
      if (o.weightKg !== undefined) variant.weightKg = o.weightKg;
    }
    if (entry.added.length) {
      product.variants.push(...entry.added);
      liveAddedVariants.set(product.slug, new Set(entry.added.map((v) => v.id)));
    }
    product.priceMode = product.variants.every((v) => v.priceMode === "on_request") ? "on_request" : "fixed";
  }

  for (const product of live.extra) {
    allProducts.push(product);
    liveExtraSlugs.add(product.slug);
  }
  if (live.seoOverrides) {
    for (const product of allProducts) {
      const seo = live.seoOverrides[product.slug.toLowerCase()];
      if (!seo) continue;
      if (seo.seoTitle) product.seoTitle = seo.seoTitle;
      if (seo.seoDescription) product.seoDescription = seo.seoDescription;
      if (seo.keywords && seo.keywords.length > 0) {
        product.keywords = Array.from(new Set([...seo.keywords, ...(product.keywords ?? [])]));
      }
      if (seo.googleProductCategory) product.googleProductCategory = seo.googleProductCategory;
      if (seo.gtin) product.gtin = seo.gtin;
    }
  }
  products.splice(0, products.length, ...allProducts.filter((p) => p.published));
  catalogRevision += 1;
  for (const listener of catalogListeners) {
    try {
      listener();
    } catch {
      /* ignore subscriber error */
    }
  }
}
