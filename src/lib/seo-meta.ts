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
  if (hay.includes("first-aid") || hay.includes("first aid")) {
    return "Health & Beauty > Health Care > First Aid";
  }
  if (hay.includes("key-hanger") || hay.includes("key hanger") || hay.includes("key board") || hay.includes("key holder")) {
    return "Home & Garden > Household Supplies > Storage & Organization";
  }
  if (hay.includes("letter-box") || hay.includes("letter box") || hay.includes("file-rack") || hay.includes("file rack") || hay.includes("magazine") || hay.includes("newspaper")) {
    return "Office Supplies > Filing & Organization";
  }
  if (hay.includes("bench") || hay.includes("desk") || hay.includes("study-table") || hay.includes("study table")) {
    return "Furniture > Office Furniture > Desks";
  }
  if (hay.includes("clipboard")) {
    return "Office Supplies > Filing & Organization > Clipboards";
  }
  if (hay.includes("double-sided") || hay.includes("both-side")) {
    return "Office Supplies > Presentation Supplies > Dry-Erase Boards";
  }
  if (hay.includes("chalk")) {
    return "Office Supplies > Presentation Supplies > Chalkboards";
  }
  if (hay.includes("notice") || hay.includes("pin-up") || hay.includes("pin board") || hay.includes("cork") || hay.includes("velvet") || hay.includes("adc")) {
    return "Office Supplies > Presentation Supplies > Bulletin Boards";
  }
  if (hay.includes("white-board") || hay.includes("whiteboard") || hay.includes("ceramic-board") || hay.includes("magnetic-board")) {
    return "Office Supplies > Presentation Supplies > Dry-Erase Boards";
  }
  if (hay.includes("stand") || hay.includes("easel") || hay.includes("pds-500")) {
    return "Office Supplies > Presentation Supplies > Easels";
  }
  return "Office Supplies > Presentation Supplies > Dry-Erase Boards";
}

export interface MerchantProductDetail {
  section_name: string;
  attribute_name: string;
  attribute_value: string;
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
  material?: string;
  shipping_weight: string;
  shipping_length?: string;
  shipping_width?: string;
  shipping_height?: string;
  /** Optional Google Merchant `<g:shipping>` price string (e.g. "0.00 INR" or "60.00 INR"). */
  shipping_price?: string;
  return_policy_label?: string;
  custom_label_0?: string;
  custom_label_1?: string;
  custom_label_2?: string;
  custom_label_3?: string;
  custom_label_4?: string;
  product_highlights?: string[];
  product_details?: MerchantProductDetail[];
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
  "material",
  "shipping_weight",
  "custom_label_0",
  "custom_label_1",
  "custom_label_2",
  "custom_label_3",
  "custom_label_4"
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

function inferMerchantColor(params: {
  colours?: string[] | null;
  categoryId: string;
  name: string;
  doubleSided?: boolean;
}): string {
  const first = params.colours?.[0]?.trim();
  if (first) return first;
  const hay = `${params.categoryId} ${params.name}`.toLowerCase();
  if (params.doubleSided || hay.includes("both-side") || hay.includes("double-sided")) return "White / Green";
  if (hay.includes("chalk")) return "Green";
  if (hay.includes("notice") || hay.includes("pin") || hay.includes("adc")) return "Blue / Green / Red";
  if (hay.includes("stand") || hay.includes("key")) return "Silver";
  return "White";
}

function inferMerchantMaterial(params: {
  surface?: string | null;
  frame?: string | null;
  categoryId: string;
  name: string;
  coreType?: string | null;
}): string {
  const hay = `${params.categoryId} ${params.name} ${params.surface ?? ""}`.toLowerCase();
  const parts: string[] = [];
  if (hay.includes("ceramic")) parts.push("Ceramic Steel");
  else if (hay.includes("magnetic")) parts.push("Magnetic Coated Steel");
  else if (hay.includes("cork")) parts.push("Natural Cork");
  else if (hay.includes("notice") || hay.includes("velvet") || hay.includes("pin")) parts.push("Velvet Softboard");
  else if (hay.includes("chalk")) parts.push("Chalkboard HPL Laminate");
  else if (hay.includes("white") || hay.includes("marker")) parts.push("Melamine HPL Laminate");
  if (params.coreType?.trim()) parts.push(params.coreType.trim());
  const frameLow = (params.frame ?? "").toLowerCase();
  if (frameLow.includes("steel") || frameLow.includes("metal")) parts.push("Steel Frame");
  else if (frameLow.includes("alumin") || frameLow.includes("anod")) parts.push("Anodized Aluminium");
  return Array.from(new Set(parts)).join(", ").slice(0, 200);
}

function inferSizeBucket(sizeLabel: string): string {
  const m = sizeLabel.toLowerCase().match(/(\d+(?:\.\d+)?)\s*x\s*(\d+(?:\.\d+)?)/);
  if (!m) return "Standard";
  const area = Number(m[1]) * Number(m[2]);
  if (area <= 6) return "Small (<=2x3 ft)";
  if (area <= 16) return "Medium (3x4-4x4 ft)";
  return "Large (5x4-8x4 ft)";
}

function inferPriceBand(priceInr: number): string {
  if (priceInr < 1000) return "Under 1000";
  if (priceInr < 3000) return "1000-3000";
  if (priceInr < 7000) return "3000-7000";
  return "Above 7000";
}

function inferFeatureTag(params: { categoryId: string; name: string; magnetic?: boolean; doubleSided?: boolean; boardType?: string }): string {
  const hay = `${params.categoryId} ${params.name}`.toLowerCase();
  if (hay.includes("adc") || hay.includes("lockable") || hay.includes("acrylic")) return "Lockable ADC";
  if (params.doubleSided || hay.includes("double-sided") || hay.includes("both-side")) return "Double-Sided";
  if (params.boardType === "ceramic" || hay.includes("ceramic")) return "Ceramic";
  if (params.magnetic || params.boardType === "magnetic" || hay.includes("magnetic")) return "Magnetic";
  return "Non-Magnetic";
}

function parsePackageDims(packageCm?: string | null): { length?: string; width?: string; height?: string } {
  if (!packageCm?.trim()) return {};
  const nums = packageCm.match(/\d+(?:\.\d+)?/g);
  if (!nums || nums.length < 3) return {};
  return {
    length: `${Number(nums[0]).toFixed(1)} cm`,
    width: `${Number(nums[1]).toFixed(1)} cm`,
    height: `${Number(nums[2]).toFixed(1)} cm`
  };
}

function trimCleanWords(input: string, maxLen: number): string {
  const clean = input.replace(/\s+/g, " ").trim();
  if (clean.length <= maxLen) return clean;
  const cut = clean.slice(0, maxLen + 1);
  const lastSpace = cut.lastIndexOf(" ");
  return (lastSpace > maxLen * 0.5 ? cut.slice(0, lastSpace) : clean.slice(0, maxLen)).replace(/[,;:\-\s]+$/, "").trim();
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
  corners?: string | null;
  magnetic?: boolean;
  doubleSided?: boolean;
  boardType?: string;
  highlights?: string[] | null;
  specs?: { label: string; value: string }[] | null;
  googleProductCategory?: string | null;
  gtin?: string | null;
  colours?: string[] | null;
  mediaIds: string[];
  variant: Pick<Variant, "id" | "sku" | "priceInr" | "compareAtInr" | "available" | "priceMode" | "weightKg" | "packageCm" | "coreType"> & {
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
  const baseTitle = buildBuyerFirstMerchantTitle({
    slug: params.slug,
    name: params.name,
    seriesName: params.seriesName,
    sizeLabel: v.sizeLabel
  });
  const hay = `${params.categoryId} ${params.name}`.toLowerCase();
  const useCaseSuffix = hay.includes("notice") || hay.includes("adc")
    ? "Office, School & Society — Plusmark"
    : hay.includes("chalk")
      ? "School & Coaching Classroom — Plusmark"
      : hay.includes("key")
        ? "Office & Facility Wall Mount — Plusmark"
        : "Office, School & Home — Plusmark";
  const fullTitle = baseTitle.length <= 105 ? `${baseTitle} | ${useCaseSuffix}`.slice(0, 150) : baseTitle;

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
    params.corners ? `Corners: ${params.corners}.` : "",
    v.coreType ? `Core backing: ${v.coreType}.` : "",
    "Free pan-India delivery with corner protection and 7-day replacement for transit damage or manufacturing defects.",
    PRICES_INCLUDE_GST ? "GST included in price with valid GST tax invoice." : ""
  ]
    .filter(Boolean)
    .join(" ");

  const gtin = params.gtin?.trim() || "";
  const gpc = params.googleProductCategory?.trim() || inferGoogleProductCategory(params.categoryId, params.name);
  const productType = [params.categoryName, params.seriesName].filter(Boolean).join(" > ");
  const color = inferMerchantColor(params);
  const material = inferMerchantMaterial({
    surface: params.surface,
    frame: params.frame,
    categoryId: params.categoryId,
    name: params.name,
    coreType: v.coreType
  });
  const dims = parsePackageDims(v.packageCm);

  const rawHighlights = [
    ...(params.highlights ?? []),
    params.surface ? `${params.surface} surface` : "",
    params.frame ? `${params.frame}` : "",
    v.coreType ? `${v.coreType} core backing` : "",
    params.corners ? `${params.corners}` : "",
    "Free pan-India delivery with corner protection",
    PRICES_INCLUDE_GST ? "GST included with HSN tax invoice" : "",
    "7-day replacement on transit damage or defects"
  ]
    .map((h) => cleanPlainText(h, 150))
    .filter(Boolean);
  const product_highlights = Array.from(new Set(rawHighlights)).slice(0, 6);

  const details: MerchantProductDetail[] = [];
  const pushDetail = (attr: string, val: string | null | undefined, section = "Specifications") => {
    const cleanAttr = attr.trim();
    const cleanVal = (val ?? "").trim();
    if (!cleanAttr || !cleanVal) return;
    if (details.some((d) => d.attribute_name.toLowerCase() === cleanAttr.toLowerCase())) return;
    details.push({ section_name: section, attribute_name: cleanAttr, attribute_value: cleanVal.slice(0, 140) });
  };
  pushDetail("Series", params.seriesName);
  pushDetail("Size", v.sizeLabel);
  pushDetail("Surface", params.surface);
  pushDetail("Frame", params.frame);
  pushDetail("Corners", params.corners);
  pushDetail("Core Material", v.coreType);
  pushDetail("Magnetic", params.magnetic ? "Yes" : hay.includes("notice") || hay.includes("key") ? undefined : "No");
  for (const spec of params.specs ?? []) {
    if (details.length >= 10) break;
    pushDetail(spec.label, spec.value);
  }

  return {
    id: sku,
    item_group_id: params.slug.slice(0, 50),
    title: fullTitle,
    description: cleanPlainText(descParts, 5000) || fullTitle,
    link: `${base}${productPath(params.slug)}${linkQs}`,
    image_link: primaryImg,
    additional_image_link: extraImgs,
    availability: v.available ? "in_stock" : "out_of_stock",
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
    color,
    material,
    shipping_weight: v.weightKg ? `${Number(v.weightKg).toFixed(2)} kg` : "",
    ...(dims.length ? { shipping_length: dims.length, shipping_width: dims.width, shipping_height: dims.height } : {}),
    return_policy_label: "7_day_replacement",
    custom_label_0: params.categoryName || "Writing Boards",
    custom_label_1: params.seriesName || "Standard",
    custom_label_2: inferSizeBucket(v.sizeLabel || ""),
    custom_label_3: inferPriceBand(v.priceInr),
    custom_label_4: inferFeatureTag({
      categoryId: params.categoryId,
      name: params.name,
      magnetic: params.magnetic,
      doubleSided: params.doubleSided,
      boardType: params.boardType
    }),
    product_highlights,
    product_details: details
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
        corners: product.corners,
        magnetic: product.magnetic,
        doubleSided: product.doubleSided,
        boardType: product.boardType,
        highlights: product.highlights,
        specs: product.specs,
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
          packageCm: v.packageCm,
          coreType: v.coreType,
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
  const lines = rows.map((row) =>
    MERCHANT_FEED_COLUMNS.map((col) => {
      const val = row[col];
      return escapeTsvCell(typeof val === "string" ? val : "");
    }).join("\t")
  );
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
      const highlightsXml = (r.product_highlights ?? [])
        .filter(Boolean)
        .map((h) => `      <g:product_highlight>${escXml(h)}</g:product_highlight>`)
        .join("\n");
      const detailsXml = (r.product_details ?? [])
        .map(
          (d) =>
            `      <g:product_detail><g:section_name>${escXml(d.section_name)}</g:section_name><g:attribute_name>${escXml(d.attribute_name)}</g:attribute_name><g:attribute_value>${escXml(d.attribute_value)}</g:attribute_value></g:product_detail>`
        )
        .join("\n");
      const labelsXml = [
        r.custom_label_0 ? `      <g:custom_label_0>${escXml(r.custom_label_0)}</g:custom_label_0>` : "",
        r.custom_label_1 ? `      <g:custom_label_1>${escXml(r.custom_label_1)}</g:custom_label_1>` : "",
        r.custom_label_2 ? `      <g:custom_label_2>${escXml(r.custom_label_2)}</g:custom_label_2>` : "",
        r.custom_label_3 ? `      <g:custom_label_3>${escXml(r.custom_label_3)}</g:custom_label_3>` : "",
        r.custom_label_4 ? `      <g:custom_label_4>${escXml(r.custom_label_4)}</g:custom_label_4>` : ""
      ]
        .filter(Boolean)
        .join("\n");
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
      ${r.material ? `<g:material>${escXml(r.material)}</g:material>` : ""}
${highlightsXml}
${detailsXml}
${labelsXml}
      ${r.shipping_weight ? `<g:shipping_weight>${escXml(r.shipping_weight)}</g:shipping_weight>` : ""}
      ${r.shipping_length ? `<g:shipping_length>${escXml(r.shipping_length)}</g:shipping_length>` : ""}
      ${r.shipping_width ? `<g:shipping_width>${escXml(r.shipping_width)}</g:shipping_width>` : ""}
      ${r.shipping_height ? `<g:shipping_height>${escXml(r.shipping_height)}</g:shipping_height>` : ""}
      ${r.shipping_price ? `<g:shipping><g:country>IN</g:country><g:price>${escXml(r.shipping_price)}</g:price></g:shipping>` : ""}
      ${r.return_policy_label ? `<g:return_policy_label>${escXml(r.return_policy_label)}</g:return_policy_label>` : ""}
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
  const seoDescription = trimCleanWords(
    `Buy ${cleanName} direct from Plusmark India. Built with ${surfaceText} and ${frameText}.${priceHook} Free pan-India delivery & GST bill.`,
    162
  );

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
    gstRatePercent: 18,
    priceMode: "fixed",
    enquiryOnly: false,
    published: true,
    media: [],
    variants: sizes.map((label, idx) => ({
      id: `sz-${idx}`,
      sku: "",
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
