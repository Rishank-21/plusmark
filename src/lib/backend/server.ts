/**
 * Server-side reads from the Plusmark backend (Supabase). Used by server components only.
 * Uses strictly the public anon key (safe RLS-public catalog & site_content reads; zero cookies/user tokens)
 * with Next.js Data Cache (`revalidate: 60`) + 60s isolate cache so storefront navigation stays fast.
 * Every function degrades cleanly to cached/built-in data if the backend is unreachable.
 */
import { SUPABASE_ANON_KEY, SUPABASE_URL, isSupabaseConfigured } from "@/lib/supabase/config";
import { applyLiveCatalog, buildLiveCatalog, type LiveCatalog, type LiveCategoryRow, type LiveRow, type LiveSeriesRow } from "@/lib/catalog";
import { COLLECTION_META_KEY, normalizeCollectionSeriesMeta } from "@/lib/collection-meta";
import { COMPARE_CURATION_KEY, normalizeCompareCurationMap } from "@/lib/compare-meta";
import {
  PREPAID_CANCEL_POLICY_KEY,
  PRODUCT_REVIEW_SETTINGS_KEY,
  STOREFRONT_CHECKOUT_GST_KEY,
  normalizeCheckoutGstConfig,
  normalizePrepaidCancellationPolicy,
  normalizeProductReviewSettings
} from "@/lib/storefront-flags";
import { MARKETPLACE_PRICES_KEY, normalizeMarketplacePricesMap } from "@/lib/marketplace-meta";
import { normalizeHeaderNav, type HeaderNavConfig } from "@/lib/header-nav";
import {
  normalizeHeroConfig,
  normalizeMidBannerConfig,
  type HeroSectionConfig,
  type MidBannerConfig
} from "@/lib/hero-content";
import {
  PRODUCT_SEO_KEY,
  SITE_SEO_CONFIG_KEY,
  normalizeProductSeoMap,
  normalizeSiteSeoConfig,
  type SiteSeoConfig
} from "@/lib/seo-meta";
import { normalizeStorefrontTheme, type StorefrontThemeConfig } from "@/lib/storefront-theme";
import { normalizeShippingConfig, type ShippingConfig } from "@/lib/shipping-sync";
import {
  STOREFRONT_POLICIES_KEY,
  buildDefaultPoliciesMap,
  normalizeStorefrontPolicies,
  type StorefrontPoliciesMap
} from "@/lib/storefront-policies";

const REVALIDATE_SECONDS = 60;
const ISOLATE_TTL_MS = 60_000;
const FETCH_TIMEOUT_MS = 8_000;

export interface ProductRelations {
  /** Slugs picked in the admin for the "Compare with similar products" table. */
  compare: string[];
  /** Slugs for "You may also like": admin picks first, then what other customers bought together. */
  alsoBought: string[];
  /** Slugs curated in admin for the "Frequently Bought Together" checklist bundle. */
  boughtTogether: string[];
}

const relationsCache = new Map<string, { at: number; data: ProductRelations | null }>();
const relationsInflight = new Map<string, Promise<ProductRelations | null>>();

export async function fetchRelations(slug: string, limit = 6): Promise<ProductRelations | null> {
  if (!isSupabaseConfigured) return null;
  const cacheKey = `${slug}:${limit}`;
  const cached = relationsCache.get(cacheKey);
  if (cached && Date.now() - cached.at < ISOLATE_TTL_MS) return cached.data;
  const inflight = relationsInflight.get(cacheKey);
  if (inflight) return inflight;

  const task = (async () => {
    try {
      const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/get_product_relations`, {
        method: "POST",
        headers: {
          apikey: SUPABASE_ANON_KEY,
          Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({ p_slug: slug, p_limit: limit }),
        next: { revalidate: REVALIDATE_SECONDS, tags: ["catalog", `product-${slug}`] },
        signal: AbortSignal.timeout(FETCH_TIMEOUT_MS)
      });
      if (!res.ok) return cached?.data ?? null;
      const body = (await res.json()) as {
        compare?: string[];
        also_bought?: string[];
        bought_together?: string[];
      };
      const data: ProductRelations = {
        compare: body.compare ?? [],
        alsoBought: body.also_bought ?? [],
        boughtTogether: body.bought_together ?? []
      };
      relationsCache.set(cacheKey, { at: Date.now(), data });
      return data;
    } catch {
      return cached?.data ?? null;
    } finally {
      relationsInflight.delete(cacheKey);
    }
  })();
  relationsInflight.set(cacheKey, task);
  return task;
}

/* ------------------------------ live catalogue ------------------------------ */

const PRODUCT_COLUMNS =
  "slug,name,category_id,series_id,subcategory_ids,surface,frame,corners,magnetic,double_sided,board_type,surface_kind,blurb,description,specs,tags,video_id,price_mode,gst_rate,hsn_code,bulk_suggestion_quantity,enquiry_only,needs_data,featured,created_at," +
  "product_media(public_id,alt,width,height,source,sort_order)," +
  "product_options(kind,name,sort_order,product_option_values(value,swatch_hex,sort_order))," +
  "product_variants(id,sku,external_ref,title,options,price_mode,price_inr,compare_at_inr,stock,track_inventory,allow_backorder,available,lead_time_days,pack_qty,weight_g,sort_order)";
const PRODUCT_COLUMNS_WITH_MP =
  "slug,name,category_id,series_id,subcategory_ids,surface,frame,corners,magnetic,double_sided,board_type,surface_kind,blurb,description,specs,tags,video_id,price_mode,gst_rate,hsn_code,bulk_suggestion_quantity,enquiry_only,needs_data,featured,amazon_url,amazon_price_inr,flipkart_url,flipkart_price_inr,created_at," +
  "product_media(public_id,alt,width,height,source,sort_order)," +
  "product_options(kind,name,sort_order,product_option_values(value,swatch_hex,sort_order))," +
  "product_variants(id,sku,external_ref,title,options,price_mode,price_inr,compare_at_inr,stock,track_inventory,allow_backorder,available,lead_time_days,pack_qty,weight_g,sort_order)";

let liveCache: { at: number; live: LiveCatalog | null } | null = null;
let liveInflight: Promise<LiveCatalog | null> | null = null;

/** Clears per-isolate cached catalog and site content after an authenticated admin update. */
export function invalidateServerCaches(scope: "all" | "catalog" | "site-content" = "all"): void {
  if (scope === "all" || scope === "catalog") {
    liveCache = null;
    relationsCache.clear();
  }
  if (scope === "all" || scope === "site-content") {
    siteContentCache = null;
  }
}

/**
 * Loads what the admin published (prices, visibility, categories, new products) and applies it to the in-memory catalogue.
 * Cached for 60s via Next.js Data Cache + per-isolate cache; leaves the built-in catalogue untouched if offline.
 */
export async function ensureLiveCatalog(): Promise<LiveCatalog | null> {
  if (!isSupabaseConfigured) return null;
  if (liveCache && Date.now() - liveCache.at < ISOLATE_TTL_MS) {
    applyLiveCatalog(liveCache.live);
    return liveCache.live;
  }
  if (liveInflight) return liveInflight;
  liveInflight = (async () => {
    try {
      const headers = { apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${SUPABASE_ANON_KEY}` };
      const [productsFullRes, categoriesRes, seriesFullRes, siteMap] = await Promise.all([
        fetch(
          `${SUPABASE_URL}/rest/v1/products?select=${PRODUCT_COLUMNS_WITH_MP}&published=eq.true&deleted_at=is.null&limit=1000`,
          { headers, next: { revalidate: REVALIDATE_SECONDS, tags: ["catalog"] }, signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) }
        ),
        fetch(
          `${SUPABASE_URL}/rest/v1/categories?select=id,parent_id,name,description,subject,image,sort_order,active&active=eq.true&order=sort_order.asc&limit=500`,
          { headers, next: { revalidate: REVALIDATE_SECONDS, tags: ["catalog"] }, signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) }
        ).catch(() => null),
        fetch(
          `${SUPABASE_URL}/rest/v1/series?select=id,name,rank,surface,frame,corners,sizes,kind,blurb,image,active&order=rank.asc&limit=200`,
          { headers, next: { revalidate: REVALIDATE_SECONDS, tags: ["catalog"] }, signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) }
        ).catch(() => null),
        fetchSiteContentMap()
      ]);
      let productsRes = productsFullRes;
      if (!productsRes.ok) {
        productsRes = await fetch(
          `${SUPABASE_URL}/rest/v1/products?select=${PRODUCT_COLUMNS}&published=eq.true&deleted_at=is.null&limit=1000`,
          { headers, next: { revalidate: REVALIDATE_SECONDS, tags: ["catalog"] }, signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) }
        );
      }
      if (!productsRes.ok) return liveCache?.live ?? null;
      let seriesRes = seriesFullRes;
      if (!seriesRes || !seriesRes.ok) {
        seriesRes = await fetch(
          `${SUPABASE_URL}/rest/v1/series?select=id,name,rank,surface,frame,corners,sizes&order=rank.asc&limit=200`,
          { headers, next: { revalidate: REVALIDATE_SECONDS, tags: ["catalog"] }, signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) }
        ).catch(() => null);
      }
      const productRows = (await productsRes.json()) as LiveRow[];
      const categoryRows = categoriesRes && categoriesRes.ok ? ((await categoriesRes.json()) as LiveCategoryRow[]) : undefined;
      const rawSeriesRows = seriesRes && seriesRes.ok ? ((await seriesRes.json()) as LiveSeriesRow[]) : undefined;
      const metaMap = normalizeCollectionSeriesMeta(siteMap?.get(COLLECTION_META_KEY));
      const marketplaceMap = normalizeMarketplacePricesMap(siteMap?.get(MARKETPLACE_PRICES_KEY));
      const compareCurationMap = normalizeCompareCurationMap(siteMap?.get(COMPARE_CURATION_KEY));
      const seriesRows = rawSeriesRows?.map((row) => {
        const meta = metaMap[row.id];
        return {
          ...row,
          kind: row.kind ?? meta?.kind ?? "series",
          blurb: row.blurb ?? meta?.blurb ?? null,
          image: row.image ?? meta?.image ?? null,
          active: row.active ?? meta?.active ?? true
        };
      });
      // Guard against stale pre-Excel Supabase snapshots overriding built-in Excel SKUs & Drive media
      // before `scripts/sync-catalog-to-supabase.mjs --apply` has been run against the database.
      const hasSyncedExcelCatalog = productRows.some(
        (r) =>
          r.slug === "eco-premium-chalk-board" &&
          r.product_variants?.some((v) => String(v.sku ?? "").startsWith("CB-11-P1"))
      );
      const effectiveRows = hasSyncedExcelCatalog ? productRows : [];
      const effectiveSeriesRows = hasSyncedExcelCatalog ? seriesRows : undefined;
      const reviewSettings = normalizeProductReviewSettings(siteMap?.get(PRODUCT_REVIEW_SETTINGS_KEY));
      const checkoutGstConfig = normalizeCheckoutGstConfig(siteMap?.get(STOREFRONT_CHECKOUT_GST_KEY));
      const prepaidCancelPolicy = normalizePrepaidCancellationPolicy(siteMap?.get(PREPAID_CANCEL_POLICY_KEY));
      const seoOverrides = normalizeProductSeoMap(siteMap?.get(PRODUCT_SEO_KEY));
      const siteSeoConfig = normalizeSiteSeoConfig(siteMap?.get(SITE_SEO_CONFIG_KEY));
      const live = {
        ...buildLiveCatalog(effectiveRows, categoryRows, effectiveSeriesRows, marketplaceMap, compareCurationMap),
        reviewSettings,
        checkoutGstConfig,
        prepaidCancelPolicy,
        seoOverrides,
        siteSeoConfig
      };
      applyLiveCatalog(live);
      liveCache = { at: Date.now(), live };
      return live;
    } catch {
      return liveCache?.live ?? null;
    } finally {
      liveInflight = null;
    }
  })();
  return liveInflight;
}

/* ------------------------------ batched site_content ------------------------ */

type SiteContentMap = Map<string, unknown>;
let siteContentCache: { at: number; map: SiteContentMap } | null = null;
let siteContentInflight: Promise<SiteContentMap | null> | null = null;

async function fetchSiteContentMap(): Promise<SiteContentMap | null> {
  if (!isSupabaseConfigured) return null;
  if (siteContentCache && Date.now() - siteContentCache.at < ISOLATE_TTL_MS) return siteContentCache.map;
  if (siteContentInflight) return siteContentInflight;
  siteContentInflight = (async () => {
    try {
      const res = await fetch(
        `${SUPABASE_URL}/rest/v1/site_content?select=key,value&key=in.(header_nav,storefront_theme,hero_config,mid_banner_config,${COLLECTION_META_KEY},${MARKETPLACE_PRICES_KEY},${COMPARE_CURATION_KEY},${PRODUCT_REVIEW_SETTINGS_KEY},${STOREFRONT_CHECKOUT_GST_KEY},${PREPAID_CANCEL_POLICY_KEY},${PRODUCT_SEO_KEY},${SITE_SEO_CONFIG_KEY},${STOREFRONT_POLICIES_KEY})`,
        {
          headers: { apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${SUPABASE_ANON_KEY}` },
          next: { revalidate: REVALIDATE_SECONDS, tags: ["site-content"] },
          signal: AbortSignal.timeout(FETCH_TIMEOUT_MS)
        }
      );
      if (!res.ok) return siteContentCache?.map ?? null;
      const rows = (await res.json()) as { key?: string; value?: unknown }[];
      const map: SiteContentMap = new Map();
      for (const row of rows ?? []) {
        if (row.key) map.set(row.key, row.value);
      }
      siteContentCache = { at: Date.now(), map };
      return map;
    } catch {
      return siteContentCache?.map ?? null;
    } finally {
      siteContentInflight = null;
    }
  })();
  return siteContentInflight;
}

async function readSiteContentValue<T>(key: string, normalize: (raw: unknown) => T): Promise<T | null> {
  const map = await fetchSiteContentMap();
  const value = map?.get(key);
  return value ? normalize(value) : null;
}

/** Reads `site_content.header_nav` saved by Admin, returning null cleanly when unset or offline. */
export async function ensureHeaderNav(): Promise<HeaderNavConfig | null> {
  return readSiteContentValue("header_nav", normalizeHeaderNav);
}

/** Reads `site_content.storefront_theme` saved by Admin, returning null cleanly when unset or offline. */
export async function ensureStorefrontTheme(): Promise<StorefrontThemeConfig | null> {
  return readSiteContentValue("storefront_theme", normalizeStorefrontTheme);
}

/** Reads `site_content.hero_config` saved by Admin, returning null cleanly when unset or offline. */
export async function ensureHeroConfig(): Promise<HeroSectionConfig | null> {
  return readSiteContentValue("hero_config", normalizeHeroConfig);
}

/** Reads `site_content.mid_banner_config` saved by Admin, returning null cleanly when unset or offline. */
export async function ensureMidBannerConfig(): Promise<MidBannerConfig | null> {
  return readSiteContentValue("mid_banner_config", normalizeMidBannerConfig);
}

/** Reads `site_content.site_seo_config` saved by Admin, returning null cleanly when unset or offline. */
export async function ensureSiteSeoConfig(): Promise<SiteSeoConfig | null> {
  return readSiteContentValue(SITE_SEO_CONFIG_KEY, normalizeSiteSeoConfig);
}

/** Reads `site_content.storefront_policies` saved by Admin, falling back cleanly to built-in policies. */
export async function ensureStorefrontPolicies(): Promise<StorefrontPoliciesMap> {
  return (await readSiteContentValue(STOREFRONT_POLICIES_KEY, normalizeStorefrontPolicies)) ?? buildDefaultPoliciesMap();
}

/** Reads public shipping rules from `get_public_settings` RPC for feeds/SSR (defaults to free delivery). */
export async function ensurePublicShippingConfig(): Promise<ShippingConfig> {
  if (!isSupabaseConfigured) return { shippingFlatInr: 0, freeShippingOverInr: 0 };
  try {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/get_public_settings`, {
      method: "POST",
      headers: {
        apikey: SUPABASE_ANON_KEY,
        Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
        "Content-Type": "application/json"
      },
      body: "{}",
      next: { revalidate: REVALIDATE_SECONDS, tags: ["site-content"] },
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS)
    });
    if (!res.ok) return { shippingFlatInr: 0, freeShippingOverInr: 0 };
    const data = (await res.json()) as { shipping_flat_inr?: number | null; free_shipping_over_inr?: number | null } | null;
    if (!data) return { shippingFlatInr: 0, freeShippingOverInr: 0 };
    return normalizeShippingConfig({
      shippingFlatInr: data.shipping_flat_inr,
      freeShippingOverInr: data.free_shipping_over_inr
    });
  } catch {
    return { shippingFlatInr: 0, freeShippingOverInr: 0 };
  }
}

export interface ServerProductReview {
  authorName: string;
  rating: number;
  title?: string;
  body?: string;
  createdAt?: string;
}

let reviewsMapCache: { at: number; map: Map<string, ServerProductReview[]> } | null = null;
let reviewsMapInflight: Promise<Map<string, ServerProductReview[]>> | null = null;

async function fetchPublishedReviewsMap(): Promise<Map<string, ServerProductReview[]>> {
  if (!isSupabaseConfigured) return new Map();
  if (reviewsMapCache && Date.now() - reviewsMapCache.at < ISOLATE_TTL_MS) return reviewsMapCache.map;
  if (reviewsMapInflight) return reviewsMapInflight;
  reviewsMapInflight = (async () => {
    try {
      const res = await fetch(
        `${SUPABASE_URL}/rest/v1/product_reviews?select=display_name,rating,title,body,created_at,products(slug)&order=created_at.desc&limit=500`,
        {
          headers: { apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${SUPABASE_ANON_KEY}` },
          next: { revalidate: REVALIDATE_SECONDS, tags: ["reviews"] },
          signal: AbortSignal.timeout(FETCH_TIMEOUT_MS)
        }
      );
      if (!res.ok) return reviewsMapCache?.map ?? new Map();
      const rows = (await res.json()) as {
        display_name?: string;
        rating?: number;
        title?: string;
        body?: string;
        created_at?: string;
        products?: { slug?: string } | { slug?: string }[] | null;
      }[];
      const map = new Map<string, ServerProductReview[]>();
      for (const r of rows ?? []) {
        const rel = Array.isArray(r.products) ? r.products[0] : r.products;
        const slug = rel?.slug?.trim();
        if (!slug || typeof r.rating !== "number") continue;
        const arr = map.get(slug) ?? [];
        arr.push({
          authorName: r.display_name || "Verified Buyer",
          rating: r.rating,
          title: r.title,
          body: r.body,
          createdAt: r.created_at
        });
        map.set(slug, arr);
      }
      reviewsMapCache = { at: Date.now(), map };
      return map;
    } catch {
      return reviewsMapCache?.map ?? new Map();
    } finally {
      reviewsMapInflight = null;
    }
  })();
  return reviewsMapInflight;
}

/** Public published reviews for a product slug (empty array cleanly if offline or none). */
export async function ensureProductReviewsForSlug(slug: string): Promise<ServerProductReview[]> {
  const map = await fetchPublishedReviewsMap();
  return map.get(slug) ?? [];
}
