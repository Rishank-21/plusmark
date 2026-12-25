import { PRICES_INCLUDE_GST, SITE_URL } from "@/lib/config";
import { describeShippingMode, type ShippingConfig } from "@/lib/shipping-sync";
import { imageUrl } from "@/lib/media";
import { buildBuyerFirstMerchantTitle, buildBuyerFirstSeoTitle, productPath } from "@/lib/product-urls";
import { buildProductKeywordPack } from "@/lib/seo-keywords";
import type { Product, Variant } from "@/types";

export const PRODUCT_SEO_KEY = "product_seo_overrides";
export const SITE_SEO_CONFIG_KEY = "site_seo_config";

export interface ProductSeoOverride {
  seoTitle?: string | null;
  seoDescription?: string | null;
  keywords?: string[] | null;
  googleProductCategory?: string | null;
  gtin?: string | null;
  updatedAt?: string | null;
}

export type ProductSeoMap = Record<string, ProductSeoOverride>;

export interface SiteSeoConfig {
  googleSiteVerification?: string | null;
  defaultKeywords?: string[] | null;
}

let liveProductSeoMap: ProductSeoMap = {};
let liveSiteSeoConfig: SiteSeoConfig = {};

export function setLiveProductSeoMap(next: ProductSeoMap | null | undefined): void {
  liveProductSeoMap = next ?? {};
}

export function getLiveProductSeoMap(): ProductSeoMap {
  return liveProductSeoMap;
}

export function setLiveSiteSeoConfig(next: SiteSeoConfig | null | undefined): void {
  liveSiteSeoConfig = next ?? {};
}

export function getLiveSiteSeoConfig(): SiteSeoConfig {
  return liveSiteSeoConfig;
}

function cleanStr(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  return trimmed || null;
}

export function normalizeProductSeoMap(raw: unknown): ProductSeoMap {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const out: ProductSeoMap = {};
  for (const [slug, val] of Object.entries(raw as Record<string, unknown>)) {
    const cleanSlug = slug.trim().toLowerCase();
    if (!cleanSlug || !val || typeof val !== "object" || Array.isArray(val)) continue;
    const obj = val as Record<string, unknown>;
    const seoTitle = cleanStr(obj.seoTitle);
    const seoDescription = cleanStr(obj.seoDescription);
    const googleProductCategory = cleanStr(obj.googleProductCategory);
    const gtin = cleanStr(obj.gtin);
    const keywords = Array.isArray(obj.keywords)
      ? Array.from(
          new Set(
            obj.keywords
              .map((k) => (typeof k === "string" ? k.trim() : ""))
              .filter(Boolean)
          )
        )
      : null;
    if (seoTitle || seoDescription || (keywords && keywords.length > 0) || googleProductCategory || gtin) {
      out[cleanSlug] = {
        ...(seoTitle ? { seoTitle } : {}),
        ...(seoDescription ? { seoDescription } : {}),
        ...(keywords && keywords.length > 0 ? { keywords } : {}),
        ...(googleProductCategory ? { googleProductCategory } : {}),
        ...(gtin ? { gtin } : {}),
        ...(cleanStr(obj.updatedAt) ? { updatedAt: cleanStr(obj.updatedAt) } : {})
      };
    }
  }
  return out;
}

export function normalizeSiteSeoConfig(raw: unknown): SiteSeoConfig {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const obj = raw as Record<string, unknown>;
  const googleSiteVerification = cleanStr(obj.googleSiteVerification);
  const defaultKeywords = Array.isArray(obj.defaultKeywords)
    ? Array.from(new Set(obj.defaultKeywords.map((k) => (typeof k === "string" ? k.trim() : "")).filter(Boolean)))
    : null;
  return {
    ...(googleSiteVerification ? { googleSiteVerification } : {}),
    ...(defaultKeywords && defaultKeywords.length > 0 ? { defaultKeywords } : {})
  };
}

export interface SeoCheckItem {
  id: string;
  label: string;
  passed: boolean;
  points: number;
  maxPoints: number;
  tip: string;
}

export interface ProductSeoAudit {
  score: number;
  grade: "Strong" | "Good" | "Needs work";
  checks: SeoCheckItem[];
  resolvedTitle: string;
  resolvedDescription: string;
  resolvedKeywords: string[];
}

export const isFrameMetaTag = (tag: string): boolean => /^frame(?:-links|-label)?:/i.test(String(tag).trim());

export function auditProductSeo(input: {
  name: string;
  slug: string;
  seoTitle?: string | null;
  seoDescription?: string | null;
  blurb?: string | null;
  description?: string | null;
  keywords?: string[] | null;
  tags?: string[] | null;
  mediaCount: number;
  hasAltText?: boolean;
  hasPrice: boolean;
  hsnCode?: string | null;
  specsCount?: number;
}): ProductSeoAudit {
  const titleText = (input.seoTitle?.trim() || `${input.name.trim()} | Plusmark`).trim();
  const descText = (input.seoDescription?.trim() || input.blurb?.trim() || input.description?.trim() || "").trim();
  const mergedKeywords = Array.from(
    new Set(
      [...(input.keywords ?? []), ...(input.tags ?? [])]
        .map((k) => k.trim())
        .filter((k) => k && !isFrameMetaTag(k))
    )
  );

  const titleLen = titleText.length;
  const descLen = descText.length;
  const slugOk = /^[a-z0-9]+(-[a-z0-9]+)*$/.test(input.slug.trim()) && input.slug.trim().length >= 5;
  const bodyLen = (input.description ?? "").trim().length;

  const checks: SeoCheckItem[] = [
    {
      id: "title",
      label: "Google SEO Title (35–65 chars)",
      passed: titleLen >= 35 && titleLen <= 68,
      points: titleLen >= 35 && titleLen <= 68 ? 20 : titleLen >= 18 ? 10 : 0,
      maxPoints: 20,
      tip: `Currently ${titleLen} chars. Aim for 45–62 chars including board size or frame grade.`
    },
    {
      id: "description",
      label: "Meta Description (110–165 chars)",
      passed: descLen >= 110 && descLen <= 168,
      points: descLen >= 110 && descLen <= 168 ? 20 : descLen >= 60 ? 10 : 0,
      maxPoints: 20,
      tip: `Currently ${descLen} chars. Highlight surface, frame, pan-India delivery & GST invoice.`
    },
    {
      id: "keywords",
      label: "Focus Search Keywords (5+)",
      passed: mergedKeywords.length >= 5,
      points: mergedKeywords.length >= 5 ? 15 : mergedKeywords.length >= 2 ? 8 : 0,
      maxPoints: 15,
      tip: `Currently ${mergedKeywords.length}. Include size, magnet type, school/office & city terms.`
    },
    {
      id: "slug",
      label: "Clean URL Slug",
      passed: slugOk,
      points: slugOk ? 10 : 0,
      maxPoints: 10,
      tip: "Use descriptive lowercase words separated by hyphens (e.g. magnetic-white-board)."
    },
    {
      id: "media",
      label: "Photos & Alt Tags (2+ photos)",
      passed: input.mediaCount >= 2 && input.hasAltText !== false,
      points: input.mediaCount >= 2 ? (input.hasAltText !== false ? 15 : 10) : input.mediaCount === 1 ? 7 : 0,
      maxPoints: 15,
      tip: "Add at least 2 clear product photos with descriptive alt captions."
    },
    {
      id: "merchant",
      label: "Merchant Rich Snippet (Price + HSN)",
      passed: input.hasPrice && Boolean(input.hsnCode?.trim()),
      points: input.hasPrice && input.hsnCode?.trim() ? 10 : input.hasPrice || input.hsnCode?.trim() ? 5 : 0,
      maxPoints: 10,
      tip: "Set at least one INR price and HSN code (e.g. 96100000) for Google Shopping eligibility."
    },
    {
      id: "content",
      label: "Detailed Overview & Specs",
      passed: bodyLen >= 120 && (input.specsCount ?? 0) >= 3,
      points: bodyLen >= 120 && (input.specsCount ?? 0) >= 3 ? 10 : bodyLen >= 50 ? 5 : 0,
      maxPoints: 10,
      tip: "Write a 120+ char description with 3+ structured specs for higher page relevance."
    }
  ];

  const score = checks.reduce((sum, c) => sum + c.points, 0);
  const grade = score >= 85 ? "Strong" : score >= 60 ? "Good" : "Needs work";
  return {
    score,
    grade,
    checks,
    resolvedTitle: titleText,
    resolvedDescription: descText,
    resolvedKeywords: mergedKeywords
  };
}

export function inferGoogleProductCategory(categoryId: string, name = ""): string {
  const hay = `${categoryId} ${name}`.toLowerCase();
  if (hay.includes("bench") || hay.includes("desk")) return "Furniture > Office Furniture > Desks";
  if (hay.includes("stand") || hay.includes("easel")) return "Office Supplies > Presentation Supplies > Easels";
  if (hay.includes("chalk")) return "Office Supplies > Presentation Supplies > Chalkboards";
  if (hay.includes("notice") || hay.includes("pin") || hay.includes("cork") || hay.includes("key") || hay.includes("letter")) {
    return "Office Supplies > Presentation Supplies > Bulletin Boards";
  }
  if (hay.includes("clipboard")) return "Office Supplies > Filing & Organization > Clipboards";
  return "Office Supplies > Presentation Supplies > Dry-Erase Boards";
}

export interface MerchantFeedRow {
  id: string;
  item_group_id: string;
  title: string;
  description: string;
  link: string;
  image_link: string;
  additional_image_link: string;
  availability: "in_stock" | "preorder" | "out_of_stock";
  price: string;
  sale_price: string;
  brand: string;
  mpn: string;
  gtin: string;
  identifier_exists: "yes" | "no";
  condition: "new";
  google_product_category: string;
  product_type: string;
  size: string;
  color: string;
  shipping_weight: string;
  /** Optional Google Merchant `<g:shipping>` price string (e.g. "0.00 INR" or "60.00 INR"). */
  shipping_price?: string;
}

export const MERCHANT_FEED_COLUMNS: (keyof MerchantFeedRow)[] = [
  "id",
  "item_group_id",
  "title",
  "description",
  "link",
  "image_link",
  "additional_image_link",
  "availability",
  "price",
  "sale_price",
  "brand",
  "mpn",
  "gtin",
  "identifier_exists",
  "condition",
  "google_product_category",
  "product_type",
  "size",
  "color",
  "shipping_weight"
];

function absMediaUrl(publicId: string, baseUrl: string): string {
  const url = imageUrl(publicId, { fit: "limit", width: 1200 });
  if (url.startsWith("http://") || url.startsWith("https://")) return url;
  const origin = baseUrl.replace(/\/$/, "");
  return `${origin}${url.startsWith("/") ? url : `/${url}`}`;
}

function cleanPlainText(input: string, maxLen = 5000): string {
  return input
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maxLen);
}

export function buildMerchantRowForVariant(params: {
  slug: string;
  name: string;
  description: string;
  categoryName: string;
  categoryId: string;
  seriesName?: string | null;
  frame?: string | null;
  surface?: string | null;
  googleProductCategory?: string | null;
  gtin?: string | null;
  colours?: string[] | null;
  mediaIds: string[];
  variant: Pick<Variant, "id" | "sku" | "priceInr" | "compareAtInr" | "available" | "priceMode" | "weightKg"> & {
    sizeLabel: string;
  };
  baseUrl?: string;
}): MerchantFeedRow | null {
  const base = (params.baseUrl || SITE_URL).replace(/\/$/, "");
  const v = params.variant;
  if (v.priceInr === null || v.priceMode === "on_request") return null;

  const hasSale = v.compareAtInr !== null && v.compareAtInr !== undefined && v.compareAtInr > v.priceInr;
  const regularPrice = hasSale && v.compareAtInr ? v.compareAtInr : v.priceInr;
  const salePrice = hasSale ? v.priceInr : null;

  const sku = (v.sku || `${params.slug}-${v.sizeLabel}`).replace(/[^A-Za-z0-9_-]/g, "").slice(0, 50) || params.slug.slice(0, 50);
  const fullTitle = buildBuyerFirstMerchantTitle({
    slug: params.slug,
    name: params.name,
    seriesName: params.seriesName,
    sizeLabel: v.sizeLabel
  });

  const linkQs = v.sizeLabel ? `?size=${encodeURIComponent(v.sizeLabel)}` : "";
  const primaryImg = params.mediaIds[0] ? absMediaUrl(params.mediaIds[0], base) : "";
  const extraImgs = params.mediaIds
    .slice(1, 10)
    .map((id) => absMediaUrl(id, base))
    .join(",");

  const descParts = [
    params.description,
    params.surface ? `Surface: ${params.surface}.` : "",
    params.frame ? `Frame: ${params.frame}.` : "",
    PRICES_INCLUDE_GST ? "GST included in price with valid GST tax invoice." : ""
  ]
    .filter(Boolean)
    .join(" ");

  const gtin = params.gtin?.trim() || "";
  const gpc = params.googleProductCategory?.trim() || inferGoogleProductCategory(params.categoryId, params.name);
  const productType = [params.categoryName, params.seriesName].filter(Boolean).join(" > ");

  return {
    id: sku,
    item_group_id: params.slug.slice(0, 50),
    title: fullTitle,
    description: cleanPlainText(descParts, 5000) || fullTitle,
    link: `${base}${productPath(params.slug)}${linkQs}`,
    image_link: primaryImg,
    additional_image_link: extraImgs,
    availability: v.available ? "in_stock" : "preorder",
    price: `${Number(regularPrice).toFixed(2)} INR`,
    sale_price: salePrice !== null ? `${Number(salePrice).toFixed(2)} INR` : "",
    brand: "Plusmark",
    mpn: v.sku || sku,
    gtin,
    identifier_exists: gtin || v.sku ? "yes" : "no",
    condition: "new",
    google_product_category: gpc,
    product_type: productType || "Writing Boards",
    size: v.sizeLabel || "",
    color: params.colours?.[0] ?? "",
    shipping_weight: v.weightKg ? `${Number(v.weightKg).toFixed(2)} kg` : ""
  };
}

export function buildMerchantRowsFromCatalog(
  products: Product[],
  categoryNameById: Map<string, string>,
  seriesNameById: Map<string, string>,
  baseUrl = SITE_URL,
  shippingConfig?: ShippingConfig | null
): MerchantFeedRow[] {
  const shippingDesc = shippingConfig ? describeShippingMode(shippingConfig) : null;
  const rows: MerchantFeedRow[] = [];
  for (const product of products) {
    if (!product.published || product.enquiryOnly || product.media.length === 0) continue;
    const catName = categoryNameById.get(product.categoryId) ?? product.categoryId;
    const serName = product.seriesId ? seriesNameById.get(product.seriesId) ?? null : null;
    const singlePack = product.variants.filter((v) => (v.packQty ?? 1) === 1);
    for (const v of singlePack) {
      const built = buildMerchantRowForVariant({
        slug: product.slug,
        name: product.name,
        description: product.seoDescription || product.description || product.blurb,
        categoryName: catName,
        categoryId: product.categoryId,
        seriesName: serName,
        frame: product.frame,
        surface: product.surface,
        googleProductCategory: product.googleProductCategory,
        gtin: product.gtin,
        colours: product.colours,
        mediaIds: product.media.map((m) => m.publicId),
        variant: {
          id: v.id,
          sku: v.sku,
          priceInr: v.priceInr,
          compareAtInr: v.compareAtInr,
          available: v.available,
          priceMode: v.priceMode,
          weightKg: v.weightKg,
          sizeLabel: v.size.label
        },
        baseUrl
      });
      if (built) {
        if (shippingDesc && v.priceInr !== null) {
          built.shipping_price = shippingDesc.merchantShippingPrice(v.priceInr);
        }
        rows.push(built);
      }
    }
  }
  return rows;
}

function escapeTsvCell(v: string): string {
  return String(v ?? "").replace(/[\t\r\n]+/g, " ").trim();
}

export function merchantRowsToTsv(rows: MerchantFeedRow[]): string {
  const header = MERCHANT_FEED_COLUMNS.join("\t");
  const lines = rows.map((row) => MERCHANT_FEED_COLUMNS.map((col) => escapeTsvCell(row[col] ?? "")).join("\t"));
  return [header, ...lines].join("\n");
}

function escXml(s: string): string {
  return String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

export function merchantRowsToXml(rows: MerchantFeedRow[], baseUrl = SITE_URL): string {
  const origin = baseUrl.replace(/\/$/, "");
  const itemsXml = rows
    .map((r) => {
      const extraImgs = r.additional_image_link
        ? r.additional_image_link
            .split(",")
            .filter(Boolean)
            .map((img) => `      <g:additional_image_link>${escXml(img)}</g:additional_image_link>`)
            .join("\n")
        : "";
      return `    <item>
      <g:id>${escXml(r.id)}</g:id>
      <g:item_group_id>${escXml(r.item_group_id)}</g:item_group_id>
      <title>${escXml(r.title)}</title>
      <description>${escXml(r.description)}</description>
      <link>${escXml(r.link)}</link>
      ${r.image_link ? `<g:image_link>${escXml(r.image_link)}</g:image_link>` : ""}
${extraImgs}
      <g:availability>${escXml(r.availability)}</g:availability>
      <g:price>${escXml(r.price)}</g:price>
      ${r.sale_price ? `<g:sale_price>${escXml(r.sale_price)}</g:sale_price>` : ""}
      <g:brand>${escXml(r.brand)}</g:brand>
      <g:mpn>${escXml(r.mpn)}</g:mpn>
      ${r.gtin ? `<g:gtin>${escXml(r.gtin)}</g:gtin>` : ""}
      <g:identifier_exists>${escXml(r.identifier_exists)}</g:identifier_exists>
      <g:condition>new</g:condition>
      <g:google_product_category>${escXml(r.google_product_category)}</g:google_product_category>
      <g:product_type>${escXml(r.product_type)}</g:product_type>
      ${r.size ? `<g:size>${escXml(r.size)}</g:size>` : ""}
      ${r.color ? `<g:color>${escXml(r.color)}</g:color>` : ""}
      ${r.shipping_weight ? `<g:shipping_weight>${escXml(r.shipping_weight)}</g:shipping_weight>` : ""}
      ${r.shipping_price ? `<g:shipping><g:country>IN</g:country><g:price>${escXml(r.shipping_price)}</g:price></g:shipping>` : ""}
    </item>`;
    })
    .join("\n");

  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:g="http://base.google.com/ns/1.0">
  <channel>
    <title>Plusmark Boards India Product Feed</title>
    <link>${escXml(origin)}</link>
    <description>Writing boards, chalkboards, notice boards, magnetic and ceramic steel boards crafted by Plusmark Ahmedabad.</description>
${itemsXml}
  </channel>
</rss>`;
}

/** Deterministic high-converting SEO generator used both as instant preview & AI fallback. */
export function buildRuleBasedSeoSuggestion(input: {
  name: string;
  slug?: string;
  categoryName?: string | null;
  categoryId: string;
  seriesName?: string | null;
  surface?: string | null;
  frame?: string | null;
  magnetic?: boolean;
  doubleSided?: boolean;
  sizes?: string[];
  hsnCode?: string | null;
  minPriceInr?: number | null;
}): {
  seoTitle: string;
  seoDescription: string;
  blurb: string;
  keywords: string[];
  googleProductCategory: string;
} {
  const cleanName = input.name.trim() || "Plusmark Display Board";
  const sizes = (input.sizes ?? []).filter(Boolean);
  const sizeSpan = sizes.length >= 2 ? `${sizes[0]} to ${sizes[sizes.length - 1]}` : sizes[0] || "";
  const seoTitle = buildBuyerFirstSeoTitle({
    slug: input.slug,
    name: cleanName,
    seriesName: input.seriesName,
    sizes
  });

  const surfaceText = input.surface?.trim() || (input.magnetic ? "magnetic writing surface" : "smooth writing surface");
  const frameText = input.frame?.trim() || input.seriesName?.trim() || "heavy-duty aluminium frame";
  const priceHook = input.minPriceInr ? ` Starting ₹${Math.round(input.minPriceInr).toLocaleString("en-IN")} incl. GST.` : " Request direct factory quote.";
  const seoDescription = `Buy ${cleanName} direct from Plusmark India. Built with ${surfaceText} and ${frameText}.${priceHook} Pan-India delivery & GST bill.`
    .replace(/\s+/g, " ")
    .slice(0, 162);

  const blurb = `${surfaceText} · ${frameText}${sizeSpan ? ` · ${sizeSpan}` : ""}`.slice(0, 140);

  const syntheticProduct = {
    id: input.slug ?? cleanName.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
    slug: input.slug ?? cleanName.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
    name: cleanName,
    categoryId: input.categoryId,
    subcategoryIds: [],
    seriesId: null,
    surface: input.surface ?? "",
    frame: input.frame ?? "",
    corners: "",
    magnetic: Boolean(input.magnetic),
    doubleSided: Boolean(input.doubleSided),
    boardType: input.categoryId === "chalk-boards" ? "chalkboard" : input.categoryId === "notice-boards" ? "notice" : "whiteboard",
    surfaceKind: "melamine",
    blurb,
    description: seoDescription,
    specs: [],
    tags: [],
    keywords: [],
    hsnCode: input.hsnCode ?? "96100000",
    gstRatePercent: 12,
    priceMode: "fixed",
    enquiryOnly: false,
    published: true,
    media: [],
    variants: sizes.map((label, idx) => ({
      id: `sz-${idx}`,
      sku: `SKU-${idx + 1}`,
      size: { id: `sz-${idx}`, label, widthCm: 0, heightCm: 0, custom: false },
      packQty: 1,
      priceMode: "fixed",
      priceInr: input.minPriceInr ?? null,
      compareAtInr: null,
      available: true
    })),
    createdAt: ""
  } as unknown as Product;

  const pack = buildProductKeywordPack(syntheticProduct, input.categoryName, input.seriesName);

  return {
    seoTitle,
    seoDescription,
    blurb,
    keywords: pack.keywords,
    googleProductCategory: inferGoogleProductCategory(input.categoryId, cleanName)
  };
}
