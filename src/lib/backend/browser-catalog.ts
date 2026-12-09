import {
  applyLiveCatalog,
  buildLiveCatalog,
  type LiveCatalog,
  type LiveCategoryRow,
  type LiveRow,
  type LiveSeriesRow
} from "@/lib/catalog";
import {
  PRODUCT_SEO_KEY,
  SITE_SEO_CONFIG_KEY,
  normalizeProductSeoMap,
  normalizeSiteSeoConfig
} from "@/lib/seo-meta";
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
import { SUPABASE_ANON_KEY, SUPABASE_URL, isSupabaseConfigured } from "@/lib/supabase/config";

const CACHE_KEY = "pm_live_catalog_v1";
const CACHE_TTL_MS = 10_000;

const PRODUCT_COLUMNS =
  "slug,name,category_id,series_id,subcategory_ids,surface,frame,corners,magnetic,double_sided,board_type,surface_kind,blurb,description,specs,video_id,tags,price_mode,gst_rate,hsn_code,bulk_suggestion_quantity,enquiry_only,needs_data,featured,created_at,product_media(public_id,alt,width,height,source,sort_order),product_options(kind,name,sort_order,product_option_values(value,swatch_hex,sort_order)),product_variants(sku,external_ref,title,options,price_mode,price_inr,compare_at_inr,stock,track_inventory,allow_backorder,available,lead_time_days,pack_qty,weight_g,sort_order,id)";

const PRODUCT_COLUMNS_WITH_MP = `slug,name,category_id,series_id,subcategory_ids,surface,frame,corners,magnetic,double_sided,board_type,surface_kind,blurb,description,specs,video_id,tags,price_mode,gst_rate,hsn_code,bulk_suggestion_quantity,enquiry_only,needs_data,featured,amazon_url,amazon_price_inr,flipkart_url,flipkart_price_inr,created_at,product_media(public_id,alt,width,height,source,sort_order),product_options(kind,name,sort_order,product_option_values(value,swatch_hex,sort_order)),product_variants(sku,external_ref,title,options,price_mode,price_inr,compare_at_inr,stock,track_inventory,allow_backorder,available,lead_time_days,pack_qty,weight_g,sort_order,id)`;

let inflight: Promise<LiveCatalog | null> | null = null;
let memoryFetchedAt = 0;

function headers(): Record<string, string> {
  return {
    apikey: SUPABASE_ANON_KEY,
    Authorization: `Bearer ${SUPABASE_ANON_KEY}`
  };
}

async function fetchJson<T>(url: string): Promise<T | null> {
  const res = await fetch(url, { headers: headers() }).catch(() => null);
  if (!res || !res.ok) return null;
  return (await res.json().catch(() => null)) as T | null;
}

function readCachedCatalog(): LiveCatalog | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.sessionStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { savedAt?: number; data?: LiveCatalog };
    if (!parsed.savedAt || !parsed.data) return null;
    if (Date.now() - parsed.savedAt > CACHE_TTL_MS) return null;
    return parsed.data;
  } catch {
    return null;
  }
}

function writeCachedCatalog(data: LiveCatalog): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(CACHE_KEY, JSON.stringify({ savedAt: Date.now(), data }));
  } catch {
    /* ignore quota errors */
  }
}

/**
 * Fetches live products, pricing, stock, categories, series and comparison data
 * directly from Supabase anon REST in the browser so static CDN deployments stay
 * up to date immediately after admin edits without hitting a Node/Edge SSR worker.
 */
export async function fetchLiveCatalogBrowser(force = false): Promise<LiveCatalog | null> {
  if (typeof window === "undefined" || !isSupabaseConfigured || !SUPABASE_URL || !SUPABASE_ANON_KEY) {
    return null;
  }

  const navEntry = window.performance?.getEntriesByType?.("navigation")?.[0] as PerformanceNavigationTiming | undefined;
  const isHardReload = navEntry?.type === "reload";

  if (!force && !isHardReload) {
    const cached = readCachedCatalog();
    if (cached) {
      applyLiveCatalog(cached);
      return cached;
    }
    if (Date.now() - memoryFetchedAt < CACHE_TTL_MS) {
      return null;
    }
  }

  if (inflight) return inflight;

  inflight = (async () => {
    try {
      const base = SUPABASE_URL.replace(/\/$/, "");
      const [productsWithMp, categoriesRaw, seriesFullRaw, contentRaw] = await Promise.all([
        fetchJson<LiveRow[]>(`${base}/rest/v1/products?select=${PRODUCT_COLUMNS_WITH_MP}&published=eq.true&deleted_at=is.null&limit=1000`),
        fetchJson<LiveCategoryRow[]>(`${base}/rest/v1/categories?select=id,parent_id,name,description,subject,image,sort_order,active&active=eq.true&limit=200`),
        fetchJson<LiveSeriesRow[]>(`${base}/rest/v1/series?select=id,name,rank,kind,blurb,image,active,surface,frame,corners,sizes&limit=200`),
        fetchJson<{ key: string; value: unknown }[]>(
          `${base}/rest/v1/site_content?select=key,value&key=in.(${COLLECTION_META_KEY},${MARKETPLACE_PRICES_KEY},${COMPARE_CURATION_KEY},${PRODUCT_REVIEW_SETTINGS_KEY},${STOREFRONT_CHECKOUT_GST_KEY},${PREPAID_CANCEL_POLICY_KEY},${PRODUCT_SEO_KEY},${SITE_SEO_CONFIG_KEY})`
        )
      ]);
      const seriesRaw =
        seriesFullRaw ??
        (await fetchJson<LiveSeriesRow[]>(`${base}/rest/v1/series?select=id,name,rank,surface,frame,corners,sizes&limit=200`));

      const rows =
        productsWithMp ??
        (await fetchJson<LiveRow[]>(`${base}/rest/v1/products?select=${PRODUCT_COLUMNS}&published=eq.true&deleted_at=is.null&limit=1000`));

      if (!rows || rows.length === 0) return null;

      const contentMap = new Map<string, unknown>();
      for (const item of contentRaw ?? []) {
        contentMap.set(item.key, item.value);
      }

      const collectionMeta = normalizeCollectionSeriesMeta(contentMap.get(COLLECTION_META_KEY));
      const marketplaceMap = normalizeMarketplacePricesMap(contentMap.get(MARKETPLACE_PRICES_KEY));
      const compareCurationMap = normalizeCompareCurationMap(contentMap.get(COMPARE_CURATION_KEY));
      const reviewSettings = normalizeProductReviewSettings(contentMap.get(PRODUCT_REVIEW_SETTINGS_KEY));
      const checkoutGstConfig = normalizeCheckoutGstConfig(contentMap.get(STOREFRONT_CHECKOUT_GST_KEY));
      const prepaidCancelPolicy = normalizePrepaidCancellationPolicy(contentMap.get(PREPAID_CANCEL_POLICY_KEY));
      const seoOverrides = normalizeProductSeoMap(contentMap.get(PRODUCT_SEO_KEY));
      const siteSeoConfig = normalizeSiteSeoConfig(contentMap.get(SITE_SEO_CONFIG_KEY));

      const mergedSeries: LiveSeriesRow[] = (seriesRaw ?? []).map((s) => {
        const meta = collectionMeta[s.id];
        return meta
          ? {
              ...s,
              kind: meta.kind ?? s.kind ?? "series",
              blurb: meta.blurb ?? s.blurb ?? null,
              image: meta.image ?? s.image ?? null,
              active: meta.active ?? s.active ?? true
            }
          : s;
      });

      const live = {
        ...buildLiveCatalog(
          rows,
          categoriesRaw ?? undefined,
          mergedSeries.length > 0 ? mergedSeries : undefined,
          marketplaceMap,
          compareCurationMap
        ),
        reviewSettings,
        checkoutGstConfig,
        prepaidCancelPolicy,
        seoOverrides,
        siteSeoConfig
      };
      memoryFetchedAt = Date.now();
      applyLiveCatalog(live);
      writeCachedCatalog(live);
      return live;
    } finally {
      inflight = null;
    }
  })();

  return inflight;
}

export interface BrowserProductRelations {
  compare: string[];
  alsoBought: string[];
  boughtTogether: string[];
}

const relationsBrowserCache = new Map<string, { at: number; data: BrowserProductRelations }>();
const relationsBrowserInflight = new Map<string, Promise<BrowserProductRelations | null>>();

/**
 * Fetches live product relations (`compare`, `alsoBought`, `boughtTogether`) directly
 * from Supabase RPC in the browser so static PDP builds stay synced with admin edits.
 */
export async function fetchRelationsBrowser(
  slug: string,
  limit = 6
): Promise<BrowserProductRelations | null> {
  if (typeof window === "undefined" || !isSupabaseConfigured || !SUPABASE_URL || !SUPABASE_ANON_KEY || !slug) {
    return null;
  }
  const cacheKey = `${slug}:${limit}`;
  const cached = relationsBrowserCache.get(cacheKey);
  if (cached && Date.now() - cached.at < CACHE_TTL_MS) {
    return cached.data;
  }
  const active = relationsBrowserInflight.get(cacheKey);
  if (active) return active;

  const task = (async () => {
    try {
      const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/get_product_relations`, {
        method: "POST",
        headers: {
          ...headers(),
          "Content-Type": "application/json"
        },
        body: JSON.stringify({ p_slug: slug, p_limit: limit })
      }).catch(() => null);
      if (!res || !res.ok) return cached?.data ?? null;
      const body = (await res.json().catch(() => null)) as {
        compare?: string[];
        also_bought?: string[];
        bought_together?: string[];
      } | null;
      if (!body) return cached?.data ?? null;
      const data: BrowserProductRelations = {
        compare: Array.isArray(body.compare) ? body.compare : [],
        alsoBought: Array.isArray(body.also_bought) ? body.also_bought : [],
        boughtTogether: Array.isArray(body.bought_together) ? body.bought_together : []
      };
      relationsBrowserCache.set(cacheKey, { at: Date.now(), data });
      return data;
    } finally {
      relationsBrowserInflight.delete(cacheKey);
    }
  })();

  relationsBrowserInflight.set(cacheKey, task);
  return task;
}
