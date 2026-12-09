import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { revalidatePath, revalidateTag } from "next/cache";
import { invalidateServerCaches } from "@/lib/backend/server";
import { COLLECTION_META_KEY, normalizeCollectionSeriesMeta } from "@/lib/collection-meta";
import { COMPARE_CURATION_KEY, normalizeCompareCurationMap, type ProductCompareMeta } from "@/lib/compare-meta";
import { calculateDiscountedPrice } from "@/lib/discount";
import { buildStripItemFromCategory, makeNavId, normalizeHeaderNav, sanitizeNavHref } from "@/lib/header-nav";
import { buildDefaultHeroConfig, normalizeHeroConfig } from "@/lib/hero-content";
import { MARKETPLACE_PRICES_KEY, normalizeMarketplacePricesMap } from "@/lib/marketplace-meta";
import {
  PRODUCT_SEO_KEY,
  auditProductSeo,
  buildRuleBasedSeoSuggestion,
  isFrameMetaTag,
  normalizeProductSeoMap
} from "@/lib/seo-meta";
import { fetchMarketplacePrice } from "@/lib/server/marketplace-price";
import { findThemePreset, normalizeStorefrontTheme } from "@/lib/storefront-theme";
import { SUPABASE_ANON_KEY, SUPABASE_URL } from "@/lib/supabase/config";
import type { UsageLevel } from "@/types";

export interface AgentToolLink {
  label: string;
  href: string;
}

export interface PendingConfirmation {
  toolName: string;
  args: Record<string, unknown>;
  summary: string;
}

export interface AgentToolOutcome {
  ok: boolean;
  summary: string;
  data?: unknown;
  mutated?: boolean;
  mutatedSlug?: string;
  mutatedSlugs?: string[];
  links?: AgentToolLink[];
  tableTitle?: string;
  tableRows?: Record<string, unknown>[];
  requiresConfirmation?: PendingConfirmation;
}

export interface AgentCallerContext {
  token: string;
  userId: string;
  email: string | null;
  prompt: string;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AdminClient = SupabaseClient<any, "public", any>;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const slugify = (s: string) =>
  s
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

function createTokenClient(token: string): AdminClient {
  return createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } }
  });
}

function revalidateCatalogAndSite(slug?: string): void {
  try {
    invalidateServerCaches("all");
    revalidateTag("catalog");
    revalidateTag("site-content");
    revalidatePath("/", "layout");
    if (slug) {
      revalidateTag(`product-${slug}`);
      revalidatePath(`/product/${slug}`);
    }
  } catch {
    // Next cache tags may be unavailable in standalone test contexts
  }
}

async function resolveProduct(
  client: AdminClient,
  ref: string
): Promise<{ id: string; slug: string; name: string } | null> {
  const clean = ref.trim();
  if (!clean) return null;
  if (UUID_RE.test(clean)) {
    const { data } = await client.from("products").select("id,slug,name").eq("id", clean).maybeSingle();
    if (data) return data;
  }
  const bySlug = await client.from("products").select("id,slug,name").eq("slug", clean.toLowerCase()).is("deleted_at", null).maybeSingle();
  if (bySlug.data) return bySlug.data;

  const { data: rows } = await client
    .from("products")
    .select("id,slug,name")
    .is("deleted_at", null)
    .ilike("name", `%${clean}%`)
    .order("name")
    .limit(10);
  if (rows && rows.length > 0) {
    const exact = rows.find((r) => r.name.toLowerCase() === clean.toLowerCase());
    return exact ?? rows[0];
  }

  const bySlugLike = await client
    .from("products")
    .select("id,slug,name")
    .is("deleted_at", null)
    .ilike("slug", `%${slugify(clean)}%`)
    .limit(5);
  return bySlugLike.data?.[0] ?? null;
}

async function resolveProductList(
  client: AdminClient,
  refs: string[]
): Promise<{ resolved: { id: string; slug: string; name: string }[]; unresolved: string[] }> {
  const { data: all } = await client
    .from("products")
    .select("id,slug,name")
    .is("deleted_at", null)
    .limit(1000);
  const pool = (all ?? []) as { id: string; slug: string; name: string }[];
  const resolved: { id: string; slug: string; name: string }[] = [];
  const unresolved: string[] = [];
  const seen = new Set<string>();

  for (const raw of refs) {
    const clean = String(raw ?? "").trim();
    if (!clean) continue;
    const low = clean.toLowerCase();
    const s = slugify(clean);
    const match =
      pool.find((p) => p.id === clean) ??
      pool.find((p) => p.slug.toLowerCase() === low) ??
      pool.find((p) => p.name.toLowerCase() === low) ??
      pool.find((p) => p.slug.toLowerCase() === s) ??
      pool.find((p) => p.name.toLowerCase().includes(low)) ??
      pool.find((p) => p.slug.toLowerCase().includes(s));
    if (!match) {
      unresolved.push(clean);
    } else if (!seen.has(match.id)) {
      seen.add(match.id);
      resolved.push(match);
    }
  }
  return { resolved, unresolved };
}

async function resolveOrder(
  client: AdminClient,
  ref: string
): Promise<{ id: string; order_number: string; status: string } | null> {
  const clean = ref.trim();
  if (!clean) return null;
  if (UUID_RE.test(clean)) {
    const { data } = await client.from("orders").select("id,order_number,status").eq("id", clean).maybeSingle();
    if (data) return data;
  }
  const { data } = await client.from("orders").select("id,order_number,status").ilike("order_number", clean).maybeSingle();
  return data ?? null;
}

async function upsertMarketplaceMeta(
  client: AdminClient,
  slug: string,
  patch: { amazonUrl?: string | null; amazonPriceInr?: number | null; flipkartUrl?: string | null; flipkartPriceInr?: number | null }
): Promise<void> {
  const { data: existing } = await client.from("site_content").select("value").eq("key", MARKETPLACE_PRICES_KEY).maybeSingle();
  const map = normalizeMarketplacePricesMap(existing?.value);
  const prev = map[slug] ?? {};
  const next = {
    amazonUrl: patch.amazonUrl !== undefined ? patch.amazonUrl : prev.amazonUrl ?? null,
    amazonPriceInr: patch.amazonPriceInr !== undefined ? patch.amazonPriceInr : prev.amazonPriceInr ?? null,
    flipkartUrl: patch.flipkartUrl !== undefined ? patch.flipkartUrl : prev.flipkartUrl ?? null,
    flipkartPriceInr: patch.flipkartPriceInr !== undefined ? patch.flipkartPriceInr : prev.flipkartPriceInr ?? null,
    updatedAt: new Date().toISOString()
  };
  if (next.amazonUrl || next.amazonPriceInr !== null || next.flipkartUrl || next.flipkartPriceInr !== null) {
    map[slug] = next;
  } else {
    delete map[slug];
  }
  await client
    .from("site_content")
    .upsert({ key: MARKETPLACE_PRICES_KEY, value: map, updated_at: new Date().toISOString() }, { onConflict: "key" });
}

async function writeAuditLog(
  client: AdminClient,
  ctx: AgentCallerContext,
  toolName: string,
  args: Record<string, unknown>,
  status: "ok" | "blocked" | "error" | "pending_confirmation",
  summary: string
): Promise<void> {
  try {
    await client.from("admin_ai_audit_logs").insert({
      actor_id: ctx.userId,
      actor_email: ctx.email,
      prompt: ctx.prompt.slice(0, 1000),
      tool_name: toolName,
      tool_args: args,
      status,
      summary: summary.slice(0, 500)
    });
  } catch {
    // Table may not be migrated yet; non-blocking audit log
  }
}

function asTableRows(data: unknown): Record<string, unknown>[] | undefined {
  const isObjArray = (v: unknown): v is Record<string, unknown>[] =>
    Array.isArray(v) && v.length > 0 && v.every((row) => row && typeof row === "object" && !Array.isArray(row));
  if (isObjArray(data)) return data.slice(0, 200);
  if (data && typeof data === "object" && !Array.isArray(data)) {
    for (const val of Object.values(data as Record<string, unknown>)) {
      if (isObjArray(val)) return val.slice(0, 200);
    }
  }
  return undefined;
}

export async function executeAdminTool(
  toolName: string,
  rawArgs: Record<string, unknown>,
  ctx: AgentCallerContext
): Promise<AgentToolOutcome> {
  const client = createTokenClient(ctx.token);
  const args = rawArgs ?? {};

  const finalize = async (outcome: AgentToolOutcome): Promise<AgentToolOutcome> => {
    const status = outcome.requiresConfirmation
      ? "pending_confirmation"
      : outcome.ok
        ? "ok"
        : "error";
    await writeAuditLog(client, ctx, toolName, args, status, outcome.summary);
    return outcome;
  };

  try {
    switch (toolName) {
      case "list_products": {
        const limit = Math.min(150, Math.max(1, Number(args.limit) || 40));
        let query = client
          .from("products")
          .select("id,slug,name,category_id,series_id,published,featured,needs_data,enquiry_only,surface,frame,corners,magnetic,double_sided,hsn_code,gst_rate")
          .is("deleted_at", null)
          .order("sort_order")
          .order("name")
          .limit(limit);
        if (typeof args.categoryId === "string" && args.categoryId.trim()) {
          query = query.eq("category_id", args.categoryId.trim());
        }
        if (typeof args.seriesId === "string" && args.seriesId.trim()) {
          query = query.eq("series_id", args.seriesId.trim());
        }
        if (typeof args.publishedOnly === "boolean") {
          query = query.eq("published", args.publishedOnly);
        }
        if (args.needsDataOnly === true) {
          query = query.eq("needs_data", true);
        }
        if (typeof args.query === "string" && args.query.trim()) {
          const q = args.query.trim();
          query = query.or(`name.ilike.%${q}%,slug.ilike.%${q}%`);
        }
        const { data, error } = await query;
        if (error) return finalize({ ok: false, summary: error.message });
        return finalize({
          ok: true,
          summary: `Found ${(data ?? []).length} matching products.`,
          data,
          tableTitle: "Products",
          tableRows: (data ?? []) as Record<string, unknown>[]
        });
      }

      case "get_product": {
        const match = await resolveProduct(client, String(args.productRef ?? ""));
        if (!match) return finalize({ ok: false, summary: "Product not found." });
        const [{ data: p, error }, { data: rel }, { data: cmpRow }, { data: mpRow }] = await Promise.all([
          client
            .from("products")
            .select("*, product_variants(id,sku,title,price_mode,price_inr,compare_at_inr,stock,available), product_options(name,kind,product_option_values(value))")
            .eq("id", match.id)
            .single(),
          client.from("product_relations").select("kind,sort_order,related_product_id").eq("product_id", match.id).order("sort_order"),
          client.from("site_content").select("value").eq("key", COMPARE_CURATION_KEY).maybeSingle(),
          client.from("site_content").select("value").eq("key", MARKETPLACE_PRICES_KEY).maybeSingle()
        ]);
        if (error || !p) return finalize({ ok: false, summary: error?.message ?? "Failed to read product." });
        const peerIds = (rel ?? []).map((r: { related_product_id: string }) => r.related_product_id);
        let peerNames = new Map<string, { slug: string; name: string }>();
        if (peerIds.length > 0) {
          const { data: peers } = await client.from("products").select("id,slug,name").in("id", peerIds);
          peerNames = new Map((peers ?? []).map((x: { id: string; slug: string; name: string }) => [x.id, { slug: x.slug, name: x.name }]));
        }
        const cmpMap = normalizeCompareCurationMap(cmpRow?.value);
        const mpMap = normalizeMarketplacePricesMap(mpRow?.value);
        const relations = {
          compare: (rel ?? [])
            .filter((r: { kind: string }) => r.kind === "compare")
            .map((r: { related_product_id: string }) => ({ id: r.related_product_id, ...(peerNames.get(r.related_product_id) ?? {}) })),
          moreLikeThis: (rel ?? [])
            .filter((r: { kind: string }) => r.kind === "also_bought")
            .map((r: { related_product_id: string }) => ({ id: r.related_product_id, ...(peerNames.get(r.related_product_id) ?? {}) })),
          boughtTogether: (rel ?? [])
            .filter((r: { kind: string }) => r.kind === "bought_together")
            .map((r: { related_product_id: string }) => ({ id: r.related_product_id, ...(peerNames.get(r.related_product_id) ?? {}) }))
        };
        return finalize({
          ok: true,
          summary: `Loaded ${p.name} (${p.slug}).`,
          data: {
            product: p,
            relations,
            comparisonCuration: cmpMap[p.slug] ?? null,
            marketplaceMeta: mpMap[p.slug] ?? null
          },
          links: [{ label: `Edit ${p.name}`, href: `/admin/products/${p.slug}/edit` }]
        });
      }

      case "upsert_product_details": {
        const ref = typeof args.productRef === "string" ? args.productRef.trim() : "";
        let existing: { id: string; slug: string; name: string } | null = null;
        if (ref) {
          existing = await resolveProduct(client, ref);
          if (!existing) return finalize({ ok: false, summary: `Could not find product "${ref}".` });
        }

        const payload: Record<string, unknown> = {};
        if (existing) {
          payload.id = existing.id;
        } else {
          const name = String(args.name ?? "").trim();
          const categoryId = String(args.category_id ?? "").trim();
          const slug = slugify(String(args.slug ?? name));
          if (!name || !categoryId || !slug) {
            return finalize({ ok: false, summary: "Creating a new product requires name and category_id." });
          }
          payload.name = name;
          payload.slug = slug;
          payload.category_id = categoryId;
        }

        const scalarFields = [
          "name",
          "slug",
          "category_id",
          "series_id",
          "subcategory_ids",
          "surface",
          "frame",
          "corners",
          "magnetic",
          "double_sided",
          "board_type",
          "surface_kind",
          "blurb",
          "description",
          "specs",
          "tags",
          "gst_rate",
          "hsn_code",
          "minimum_order_quantity",
          "bulk_suggestion_quantity",
          "enquiry_only",
          "needs_data",
          "published",
          "featured"
        ];
        for (const field of scalarFields) {
          if (args[field] !== undefined) {
            payload[field] = field === "series_id" && args[field] === "" ? null : args[field];
          }
        }

        // Handle optional variant updates or bulk discount percentage
        let currentSlug = String(payload.slug ?? existing?.slug ?? "");
        if (existing && (args.discount_percent_all !== undefined || Array.isArray(args.variant_updates))) {
          const { data: existingVars } = await client
            .from("product_variants")
            .select("*")
            .eq("product_id", existing.id)
            .order("sort_order");
          let nextVariants = (existingVars ?? []).map((v: Record<string, unknown>) => ({ ...v }));

          if (typeof args.discount_percent_all === "number") {
            const pct = Number(args.discount_percent_all);
            nextVariants = nextVariants.map((v) => {
              const res = calculateDiscountedPrice(
                v.price_inr === null ? null : Number(v.price_inr),
                v.compare_at_inr === null ? null : Number(v.compare_at_inr),
                pct
              );
              return res ? { ...v, price_inr: res.priceInr, compare_at_inr: res.compareAtInr } : v;
            });
          }

          if (Array.isArray(args.variant_updates)) {
            const { data: existingOpts } = await client
              .from("product_options")
              .select("name")
              .eq("product_id", existing.id);
            const hasDefinedOptions = (existingOpts ?? []).length > 0;
            const normLabel = (v: unknown) =>
              String(v ?? "")
                .toLowerCase()
                .replace(/×/g, "x")
                .replace(/\s+/g, " ")
                .trim();

            for (const updRaw of args.variant_updates) {
              const upd = updRaw as Record<string, unknown>;
              const sku = String(upd.sku ?? "").trim();
              const titleNorm = normLabel(upd.title);
              if (!sku && !titleNorm) continue;

              const idx = nextVariants.findIndex((v) => {
                if (sku && String(v.sku).toLowerCase() === sku.toLowerCase()) return true;
                if (titleNorm && normLabel(v.title) === titleNorm) return true;
                return false;
              });
              if (idx >= 0) {
                nextVariants[idx] = {
                  ...nextVariants[idx],
                  ...(upd.title !== undefined ? { title: String(upd.title) } : {}),
                  ...(upd.price_inr !== undefined ? { price_inr: Number(upd.price_inr), price_mode: "fixed" } : {}),
                  ...(upd.compare_at_inr !== undefined ? { compare_at_inr: upd.compare_at_inr === null ? null : Number(upd.compare_at_inr) } : {}),
                  ...(upd.stock !== undefined ? { stock: Math.max(0, Math.round(Number(upd.stock))) } : {}),
                  ...(upd.available !== undefined ? { available: Boolean(upd.available) } : {})
                };
              } else if (hasDefinedOptions) {
                const optName = String(existingOpts![0].name);
                const newVal = String(upd.title ?? sku).trim();
                const optionMap: Record<string, string> = existingOpts!.length === 1 ? { [optName]: newVal } : {};
                if (existingOpts!.length !== 1) {
                  return finalize({
                    ok: false,
                    summary: `Variant "${sku || upd.title}" does not exist yet on a multi-option product. Add new option combinations in Product Editor first.`
                  });
                }
                const { data: optRow } = await client
                  .from("product_options")
                  .select("id")
                  .eq("product_id", existing.id)
                  .eq("name", optName)
                  .maybeSingle();
                if (optRow?.id) {
                  const { data: optVals } = await client
                    .from("product_option_values")
                    .select("value")
                    .eq("option_id", optRow.id);
                  const hasVal = (optVals ?? []).some((ov: { value: string }) => normLabel(ov.value) === normLabel(newVal));
                  if (!hasVal) {
                    return finalize({
                      ok: false,
                      summary: `Size/option value "${newVal}" is not in "${optName}" options yet. Pass exact existing variant SKU/title, or add "${newVal}" in Product Editor first.`
                    });
                  }
                }
                nextVariants.push({
                  sku: sku || `${existing.slug.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 10)}-${nextVariants.length + 1}`,
                  title: newVal,
                  options: optionMap,
                  price_mode: upd.price_inr !== undefined ? "fixed" : "on_request",
                  price_inr: upd.price_inr !== undefined ? Number(upd.price_inr) : null,
                  compare_at_inr: upd.compare_at_inr !== undefined ? Number(upd.compare_at_inr) : null,
                  stock: upd.stock !== undefined ? Math.max(0, Math.round(Number(upd.stock))) : 0,
                  track_inventory: false,
                  allow_backorder: true,
                  available: upd.available !== undefined ? Boolean(upd.available) : true,
                  pack_qty: 1
                });
              } else {
                const title = String(upd.title ?? sku);
                nextVariants.push({
                  sku: sku || `${existing.slug.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 10)}-${nextVariants.length + 1}`,
                  title,
                  options: {},
                  price_mode: upd.price_inr !== undefined ? "fixed" : "on_request",
                  price_inr: upd.price_inr !== undefined ? Number(upd.price_inr) : null,
                  compare_at_inr: upd.compare_at_inr !== undefined ? Number(upd.compare_at_inr) : null,
                  stock: upd.stock !== undefined ? Math.max(0, Math.round(Number(upd.stock))) : 0,
                  track_inventory: false,
                  allow_backorder: true,
                  available: upd.available !== undefined ? Boolean(upd.available) : true,
                  pack_qty: 1
                });
              }
            }
          }
          payload.variants = nextVariants;
        }

        const hasMpUpdate =
          args.amazon_url !== undefined ||
          args.amazon_price_inr !== undefined ||
          args.flipkart_url !== undefined ||
          args.flipkart_price_inr !== undefined;

        const mpFields: Record<string, unknown> = hasMpUpdate
          ? {
              ...(args.amazon_url !== undefined ? { amazon_url: args.amazon_url || null } : {}),
              ...(args.amazon_price_inr !== undefined ? { amazon_price_inr: args.amazon_price_inr } : {}),
              ...(args.flipkart_url !== undefined ? { flipkart_url: args.flipkart_url || null } : {}),
              ...(args.flipkart_price_inr !== undefined ? { flipkart_price_inr: args.flipkart_price_inr } : {}),
              marketplace_updated_at: new Date().toISOString()
            }
          : {};

        let upsertRes = await client.rpc("admin_upsert_product", { p: { ...payload, ...mpFields } });
        if (upsertRes.error && hasMpUpdate && /amazon_|flipkart_|column|does not exist/i.test(upsertRes.error.message)) {
          upsertRes = await client.rpc("admin_upsert_product", { p: payload });
        }
        if (upsertRes.error) return finalize({ ok: false, summary: upsertRes.error.message });

        const savedId = String(upsertRes.data);
        if (!currentSlug) {
          const { data: row } = await client.from("products").select("slug,name").eq("id", savedId).maybeSingle();
          if (row?.slug) currentSlug = row.slug;
        }
        if (hasMpUpdate && currentSlug) {
          await upsertMarketplaceMeta(client, currentSlug, {
            ...(args.amazon_url !== undefined ? { amazonUrl: args.amazon_url ? String(args.amazon_url) : null } : {}),
            ...(args.amazon_price_inr !== undefined ? { amazonPriceInr: args.amazon_price_inr ? Number(args.amazon_price_inr) : null } : {}),
            ...(args.flipkart_url !== undefined ? { flipkartUrl: args.flipkart_url ? String(args.flipkart_url) : null } : {}),
            ...(args.flipkart_price_inr !== undefined ? { flipkartPriceInr: args.flipkart_price_inr ? Number(args.flipkart_price_inr) : null } : {})
          });
        }
        const hasSeoArgs =
          args.seo_title !== undefined ||
          args.seo_description !== undefined ||
          args.google_product_category !== undefined ||
          args.gtin !== undefined;
        if (hasSeoArgs && currentSlug) {
          const { data: seoRow } = await client.from("site_content").select("value").eq("key", PRODUCT_SEO_KEY).maybeSingle();
          const seoMap = normalizeProductSeoMap(seoRow?.value);
          const slugKey = currentSlug.toLowerCase();
          seoMap[slugKey] = {
            ...(seoMap[slugKey] ?? {}),
            ...(args.seo_title !== undefined ? { seoTitle: String(args.seo_title || "").trim() || null } : {}),
            ...(args.seo_description !== undefined ? { seoDescription: String(args.seo_description || "").trim() || null } : {}),
            ...(args.google_product_category !== undefined ? { googleProductCategory: String(args.google_product_category || "").trim() || null } : {}),
            ...(args.gtin !== undefined ? { gtin: String(args.gtin || "").trim() || null } : {}),
            ...(Array.isArray(args.tags) ? { keywords: args.tags.map((t) => String(t).trim()).filter((t) => t && !isFrameMetaTag(t)) } : {}),
            updatedAt: new Date().toISOString()
          };
          await client
            .from("site_content")
            .upsert({ key: PRODUCT_SEO_KEY, value: seoMap, updated_at: new Date().toISOString() }, { onConflict: "key" });
        }
        revalidateCatalogAndSite(currentSlug || undefined);

        const changedKeys = [
          ...scalarFields.filter((f) => args[f] !== undefined),
          ...(hasMpUpdate ? ["marketplace"] : []),
          ...(hasSeoArgs ? ["seo"] : []),
          ...(args.discount_percent_all !== undefined || Array.isArray(args.variant_updates) ? ["variants"] : [])
        ];
        const displayName = String(payload.name ?? existing?.name ?? currentSlug);
        return finalize({
          ok: true,
          summary: `${existing ? "Updated" : "Created"} "${displayName}"${changedKeys.length > 0 ? ` (${changedKeys.join(", ")})` : ""}.`,
          data: { id: savedId, slug: currentSlug, name: displayName, updatedFields: changedKeys },
          mutated: true,
          mutatedSlug: currentSlug || undefined,
          links: currentSlug ? [{ label: `Open ${displayName}`, href: `/admin/products/${currentSlug}/edit` }] : undefined
        });
      }

      case "set_product_relations": {
        const target = await resolveProduct(client, String(args.productRef ?? ""));
        if (!target) return finalize({ ok: false, summary: "Target product not found." });

        const mode = args.mode === "add" || args.mode === "remove" ? args.mode : "replace";
        const { data: currentRel } = await client
          .from("product_relations")
          .select("kind,related_product_id,sort_order")
          .eq("product_id", target.id)
          .order("sort_order");

        const existingCompare = (currentRel ?? [])
          .filter((r: { kind: string }) => r.kind === "compare")
          .map((r: { related_product_id: string }) => r.related_product_id);
        const existingMore = (currentRel ?? [])
          .filter((r: { kind: string }) => r.kind === "also_bought")
          .map((r: { related_product_id: string }) => r.related_product_id);
        const existingBoughtTogether = (currentRel ?? [])
          .filter((r: { kind: string }) => r.kind === "bought_together")
          .map((r: { related_product_id: string }) => r.related_product_id);

        const applyMode = (cur: string[], incomingIds: string[], cap: number): string[] => {
          const clean = incomingIds.filter((id) => id !== target.id);
          if (mode === "remove") return cur.filter((id) => !clean.includes(id));
          if (mode === "add") {
            const merged = [...cur];
            for (const id of clean) if (!merged.includes(id)) merged.push(id);
            return merged.slice(0, cap);
          }
          return clean.slice(0, cap);
        };

        const unresolvedAll: string[] = [];
        const summaryParts: string[] = [];

        if (Array.isArray(args.compareRefs)) {
          const { resolved, unresolved } = await resolveProductList(client, args.compareRefs.map(String));
          unresolvedAll.push(...unresolved);
          const nextIds = applyMode(existingCompare, resolved.map((r) => r.id), 3);
          const { error } = await client.rpc("admin_set_relations", {
            p_product_id: target.id,
            p_kind: "compare",
            p_related: nextIds
          });
          if (error) return finalize({ ok: false, summary: error.message });
          summaryParts.push(`Similar comparison products (${nextIds.length}): ${resolved.map((r) => r.name).join(", ") || "cleared"}`);
        }

        if (Array.isArray(args.moreLikeThisRefs)) {
          const { resolved, unresolved } = await resolveProductList(client, args.moreLikeThisRefs.map(String));
          unresolvedAll.push(...unresolved);
          const nextIds = applyMode(existingMore, resolved.map((r) => r.id), 12);
          const { error } = await client.rpc("admin_set_relations", {
            p_product_id: target.id,
            p_kind: "also_bought",
            p_related: nextIds
          });
          if (error) return finalize({ ok: false, summary: error.message });
          summaryParts.push(`More Like This (${nextIds.length}): ${resolved.map((r) => r.name).join(", ") || "cleared"}`);
        }

        if (Array.isArray(args.boughtTogetherRefs)) {
          const { resolved, unresolved } = await resolveProductList(client, args.boughtTogetherRefs.map(String));
          unresolvedAll.push(...unresolved);
          const nextIds = applyMode(existingBoughtTogether, resolved.map((r) => r.id), 12);
          const { error } = await client.rpc("admin_set_relations", {
            p_product_id: target.id,
            p_kind: "bought_together",
            p_related: nextIds
          });
          if (error) return finalize({ ok: false, summary: error.message });
          summaryParts.push(`Frequently Bought Together (${nextIds.length}): ${resolved.map((r) => r.name).join(", ") || "cleared"}`);
        }

        if (summaryParts.length === 0) {
          return finalize({ ok: false, summary: "Provide compareRefs, moreLikeThisRefs, and/or boughtTogetherRefs." });
        }

        revalidateCatalogAndSite(target.slug);
        const warning = unresolvedAll.length > 0 ? ` (Unmatched: ${unresolvedAll.join(", ")})` : "";
        return finalize({
          ok: true,
          summary: `Updated relations for ${target.name} — ${summaryParts.join("; ")}${warning}.`,
          data: { product: target, unresolved: unresolvedAll },
          mutated: true,
          mutatedSlug: target.slug,
          links: [{ label: `Edit ${target.name}`, href: `/admin/products/${target.slug}/edit` }]
        });
      }

      case "set_comparison_attributes": {
        const target = await resolveProduct(client, String(args.productRef ?? ""));
        if (!target) return finalize({ ok: false, summary: "Target product not found." });

        // 1. Update compare_curation in site_content
        const { data: cmpRow } = await client
          .from("site_content")
          .select("value")
          .eq("key", COMPARE_CURATION_KEY)
          .maybeSingle();
        const cmpMap = normalizeCompareCurationMap(cmpRow?.value);
        const currentMeta: ProductCompareMeta = { ...(cmpMap[target.slug] ?? {}) };

        if (args.bestFor !== undefined) {
          currentMeta.bestFor = String(args.bestFor).trim() || null;
        }
        if (args.usageLevel !== undefined) {
          currentMeta.usageLevel = args.usageLevel === "auto" ? null : (String(args.usageLevel) as UsageLevel);
        }
        if (args.lockable !== undefined) {
          currentMeta.lockable = args.lockable === "yes" ? true : args.lockable === "no" ? false : null;
        }
        if (Array.isArray(args.customAttributes)) {
          const merge = args.mergeCustomAttributes !== false;
          const nextAttrs: Record<string, string> = merge ? { ...(currentMeta.attributes ?? {}) } : {};
          for (const item of args.customAttributes) {
            const pair = item as { label?: string; value?: string };
            const k = String(pair.label ?? "").trim();
            const v = String(pair.value ?? "").trim();
            if (!k) continue;
            if (!v) delete nextAttrs[k];
            else nextAttrs[k] = v;
          }
          currentMeta.attributes = Object.keys(nextAttrs).length > 0 ? nextAttrs : null;
        }
        if (Array.isArray(args.hiddenRows) || Array.isArray(args.showRows)) {
          const curHidden = new Set<string>(currentMeta.hiddenRows ?? []);
          if (Array.isArray(args.hiddenRows)) {
            for (const rk of args.hiddenRows) {
              const clean = String(rk ?? "").trim();
              if (clean) curHidden.add(clean);
            }
          }
          if (Array.isArray(args.showRows)) {
            for (const rk of args.showRows) {
              curHidden.delete(String(rk ?? "").trim());
            }
          }
          currentMeta.hiddenRows = curHidden.size > 0 ? [...curHidden] : null;
        }
        if (Array.isArray(args.rowOverrides)) {
          const nextLabels = { ...(currentMeta.rowLabels ?? {}) };
          const nextValues = { ...(currentMeta.rowValues ?? {}) };
          for (const item of args.rowOverrides) {
            const o = item as { key?: string; label?: string; value?: string };
            const k = String(o.key ?? "").trim();
            if (!k) continue;
            if (o.label !== undefined) {
              const cleanL = String(o.label).trim();
              if (!cleanL) delete nextLabels[k];
              else nextLabels[k] = cleanL;
            }
            if (o.value !== undefined) {
              const cleanV = String(o.value).trim();
              if (!cleanV) delete nextValues[k];
              else nextValues[k] = cleanV;
            }
          }
          currentMeta.rowLabels = Object.keys(nextLabels).length > 0 ? nextLabels : null;
          currentMeta.rowValues = Object.keys(nextValues).length > 0 ? nextValues : null;
        }

        const normalizedEntry = normalizeCompareCurationMap({ [target.slug]: currentMeta })[target.slug];
        if (normalizedEntry) cmpMap[target.slug] = normalizedEntry;
        else delete cmpMap[target.slug];

        const { error: siteErr } = await client
          .from("site_content")
          .upsert({ key: COMPARE_CURATION_KEY, value: cmpMap, updated_at: new Date().toISOString() }, { onConflict: "key" });
        if (siteErr) return finalize({ ok: false, summary: siteErr.message });

        // 2. Also update core product attributes if included
        const corePatch: Record<string, unknown> = { id: target.id };
        let hasCorePatch = false;
        for (const f of ["surface", "frame", "corners", "magnetic", "double_sided"] as const) {
          if (args[f] !== undefined) {
            corePatch[f] = args[f];
            hasCorePatch = true;
          }
        }
        if (hasCorePatch) {
          const { error: prodErr } = await client.rpc("admin_upsert_product", { p: corePatch });
          if (prodErr) return finalize({ ok: false, summary: prodErr.message });
        }

        revalidateCatalogAndSite(target.slug);
        return finalize({
          ok: true,
          summary: `Updated comparison attributes for ${target.name}.`,
          data: { slug: target.slug, compareMeta: normalizedEntry ?? null },
          mutated: true,
          mutatedSlug: target.slug,
          links: [{ label: `Edit ${target.name}`, href: `/admin/products/${target.slug}/edit` }]
        });
      }

      case "fetch_marketplace_price": {
        const target =
          typeof args.productRef === "string" && args.productRef.trim()
            ? await resolveProduct(client, args.productRef.trim())
            : null;
        const persist = args.persist !== false && Boolean(target);
        const amazonUrl = typeof args.amazonUrl === "string" ? args.amazonUrl.trim() : "";
        const flipkartUrl = typeof args.flipkartUrl === "string" ? args.flipkartUrl.trim() : "";
        if (!amazonUrl && !flipkartUrl) {
          return finalize({ ok: false, summary: "Provide amazonUrl and/or flipkartUrl." });
        }
        const [amz, flp] = await Promise.all([
          amazonUrl ? fetchMarketplacePrice(amazonUrl) : Promise.resolve(null),
          flipkartUrl ? fetchMarketplacePrice(flipkartUrl) : Promise.resolve(null)
        ]);
        if (persist && target) {
          await upsertMarketplaceMeta(client, target.slug, {
            ...(amz?.ok && amz.priceInr !== null ? { amazonUrl: amz.finalUrl ?? amazonUrl, amazonPriceInr: amz.priceInr } : {}),
            ...(flp?.ok && flp.priceInr !== null ? { flipkartUrl: flp.finalUrl ?? flipkartUrl, flipkartPriceInr: flp.priceInr } : {})
          });
          revalidateCatalogAndSite(target.slug);
        }
        const notes: string[] = [];
        if (amz) notes.push(amz.ok ? `Amazon ₹${amz.priceInr}` : `Amazon failed (${amz.error})`);
        if (flp) notes.push(flp.ok ? `Flipkart ₹${flp.priceInr}` : `Flipkart failed (${flp.error})`);
        return finalize({
          ok: Boolean(amz?.ok || flp?.ok),
          summary: notes.join(" · "),
          data: { amazon: amz, flipkart: flp, persistedTo: persist ? target?.slug : null },
          mutated: Boolean(persist && target && (amz?.ok || flp?.ok)),
          mutatedSlug: target?.slug
        });
      }

      case "bulk_product_action": {
        const action = String(args.action ?? "");
        const refs = Array.isArray(args.productRefs) ? args.productRefs.map(String) : [];
        if (refs.length === 0) return finalize({ ok: false, summary: "No product references provided." });

        if (action === "delete" && args.confirmDestructive !== true) {
          return finalize({
            ok: false,
            summary: `Confirmation required to archive/delete ${refs.length} product(s).`,
            requiresConfirmation: {
              toolName,
              args: { ...args, confirmDestructive: true },
              summary: `Archive/delete products: ${refs.join(", ")}`
            }
          });
        }

        const { resolved, unresolved } = await resolveProductList(client, refs);
        if (resolved.length === 0) {
          return finalize({ ok: false, summary: `No products matched (${unresolved.join(", ")}).` });
        }

        for (const p of resolved) {
          if (action === "delete") {
            const { error } = await client.rpc("admin_delete_product", { p_product_id: p.id });
            if (error) return finalize({ ok: false, summary: error.message });
          } else if (action === "restore") {
            const { error } = await client.rpc("admin_restore_product", { p_product_id: p.id, p_publish: false });
            if (error) return finalize({ ok: false, summary: error.message });
          } else {
            const patch: Record<string, unknown> = { id: p.id };
            if (action === "publish") patch.published = true;
            else if (action === "unpublish") patch.published = false;
            else if (action === "feature") patch.featured = true;
            else if (action === "unfeature") patch.featured = false;
            else if (action === "clear_needs_data") patch.needs_data = false;
            const { error } = await client.rpc("admin_upsert_product", { p: patch });
            if (error) return finalize({ ok: false, summary: error.message });
          }
        }

        revalidateCatalogAndSite();
        return finalize({
          ok: true,
          summary: `Completed '${action}' on ${resolved.length} product(s): ${resolved.map((p) => p.name).join(", ")}.`,
          data: { affected: resolved, unresolved },
          mutated: true,
          mutatedSlug: resolved.length === 1 ? resolved[0].slug : undefined,
          mutatedSlugs: resolved.map((p) => p.slug)
        });
      }

      case "list_store_setup": {
        const section = String(args.section ?? "all");
        const out: Record<string, unknown> = {};
        if (section === "all" || section === "categories") {
          const { data } = await client.from("categories").select("*").order("sort_order");
          out.categories = data ?? [];
        }
        if (section === "all" || section === "collections") {
          const [{ data: ser }, { data: metaRow }] = await Promise.all([
            client.from("series").select("*").order("rank"),
            client.from("site_content").select("value").eq("key", COLLECTION_META_KEY).maybeSingle()
          ]);
          const metaMap = normalizeCollectionSeriesMeta(metaRow?.value);
          out.collectionsAndSeries = (ser ?? []).map((s: Record<string, unknown>) => ({
            ...s,
            kind: s.kind ?? metaMap[String(s.id)]?.kind ?? "series",
            blurb: s.blurb ?? metaMap[String(s.id)]?.blurb ?? null
          }));
        }
        if (section === "all" || section === "navigation") {
          const { data } = await client.from("site_content").select("value").eq("key", "header_nav").maybeSingle();
          out.headerNav = normalizeHeaderNav(data?.value);
        }
        if (section === "all" || section === "coupons") {
          const { data } = await client.from("coupons").select("id,code,kind,value,audience,active,starts_at,ends_at,times_used").order("created_at", { ascending: false }).limit(50);
          out.coupons = data ?? [];
        }
        if (section === "all" || section === "settings") {
          const [{ data: st }, { data: zones }, { data: carriers }] = await Promise.all([
            client.from("store_settings").select("*").single(),
            client.from("shipping_zones").select("*").order("state"),
            client.from("carriers").select("*").order("name")
          ]);
          out.storeSettings = st ?? null;
          out.shippingZones = zones ?? [];
          out.carriers = carriers ?? [];
        }
        if (section === "all" || section === "hero_and_theme") {
          const { data } = await client.from("site_content").select("key,value").in("key", ["hero_config", "mid_banner_config", "storefront_theme"]);
          for (const row of data ?? []) {
            out[String(row.key)] = row.value;
          }
        }
        return finalize({
          ok: true,
          summary: `Loaded store setup (${section}).`,
          data: out
        });
      }

      case "manage_category": {
        const action = String(args.action ?? "upsert");
        const id = slugify(String(args.id ?? args.name ?? ""));
        if (!id) return finalize({ ok: false, summary: "Category id is required." });

        if (action === "delete") {
          if (args.confirmDestructive !== true) {
            return finalize({
              ok: false,
              summary: `Confirm deletion of category "${id}".`,
              requiresConfirmation: { toolName, args: { ...args, confirmDestructive: true }, summary: `Delete category ${id}` }
            });
          }
          const { error } = await client.from("categories").delete().eq("id", id);
          if (error) return finalize({ ok: false, summary: error.message });
          revalidateCatalogAndSite();
          return finalize({ ok: true, summary: `Deleted category "${id}".`, mutated: true });
        }

        const { data: existing } = await client.from("categories").select("*").eq("id", id).maybeSingle();
        const row = {
          id,
          parent_id: args.parent_id !== undefined ? (args.parent_id ? String(args.parent_id) : null) : existing?.parent_id ?? null,
          name: args.name !== undefined ? String(args.name).trim() : existing?.name ?? id,
          description: args.description !== undefined ? (args.description ? String(args.description) : null) : existing?.description ?? null,
          subject: args.subject !== undefined ? (args.subject ? String(args.subject) : null) : existing?.subject ?? null,
          image: args.image !== undefined ? (args.image ? String(args.image) : null) : existing?.image ?? null,
          sort_order: args.sort_order !== undefined ? Number(args.sort_order) : existing?.sort_order ?? 0,
          default_gst_rate: args.default_gst_rate !== undefined ? Number(args.default_gst_rate) : existing?.default_gst_rate ?? null,
          active: args.active !== undefined ? Boolean(args.active) : existing?.active ?? true
        };
        const { error } = await client.from("categories").upsert(row, { onConflict: "id" });
        if (error) return finalize({ ok: false, summary: error.message });
        revalidateCatalogAndSite();
        return finalize({
          ok: true,
          summary: `Saved category "${row.name}" (${row.id}).`,
          data: row,
          mutated: true,
          links: [{ label: "Open Categories", href: "/admin/categories" }]
        });
      }

      case "manage_collection_series": {
        const name = String(args.name ?? "").trim();
        const id = slugify(String(args.id ?? name));
        if (!id || !name) return finalize({ ok: false, summary: "Collection/series name is required." });

        const { data: existing } = await client.from("series").select("*").eq("id", id).maybeSingle();
        const kind = args.kind === "collection" || args.kind === "series" ? args.kind : existing?.kind ?? "collection";
        const row = {
          id,
          name,
          kind,
          rank: args.rank !== undefined ? Number(args.rank) : existing?.rank ?? 10,
          blurb: args.blurb !== undefined ? String(args.blurb) : existing?.blurb ?? "",
          image: args.image !== undefined ? (args.image ? String(args.image) : null) : existing?.image ?? null,
          surface: args.surface !== undefined ? String(args.surface) : existing?.surface ?? "",
          frame: args.frame !== undefined ? String(args.frame) : existing?.frame ?? "",
          corners: args.corners !== undefined ? String(args.corners) : existing?.corners ?? "",
          active: args.active !== undefined ? Boolean(args.active) : existing?.active ?? true
        };

        let { error } = await client.from("series").upsert(row, { onConflict: "id" });
        if (error && /kind|blurb|image|active|column/i.test(error.message)) {
          ({ error } = await client
            .from("series")
            .upsert({ id, name, rank: row.rank, surface: row.surface, frame: row.frame, corners: row.corners }, { onConflict: "id" }));
        }
        if (error) return finalize({ ok: false, summary: error.message });

        const { data: metaRow } = await client.from("site_content").select("value").eq("key", COLLECTION_META_KEY).maybeSingle();
        const metaMap = normalizeCollectionSeriesMeta(metaRow?.value);
        metaMap[id] = { kind, blurb: row.blurb || null, image: row.image, active: row.active };
        await client
          .from("site_content")
          .upsert({ key: COLLECTION_META_KEY, value: metaMap, updated_at: new Date().toISOString() }, { onConflict: "key" });

        if (Array.isArray(args.assignProductRefs)) {
          const { resolved } = await resolveProductList(client, args.assignProductRefs.map(String));
          const ids = resolved.map((r) => r.id);
          const rpcRes = await client.rpc("admin_set_series_products", { p_series_id: id, p_product_ids: ids });
          if (rpcRes.error) {
            await client.from("products").update({ series_id: null }).eq("series_id", id);
            if (ids.length > 0) await client.from("products").update({ series_id: id }).in("id", ids);
          }
        }

        revalidateCatalogAndSite();
        return finalize({
          ok: true,
          summary: `Saved ${kind} "${name}" (${id}).`,
          data: row,
          mutated: true,
          links: [{ label: "Open Collections & Series", href: "/admin/collections" }]
        });
      }

      case "manage_header_navigation": {
        const itemsRaw = Array.isArray(args.items) ? args.items : [];
        if (itemsRaw.length === 0) return finalize({ ok: false, summary: "Provide at least one header item." });
        const { data: navRow } = await client.from("site_content").select("value").eq("key", "header_nav").maybeSingle();
        const cur = normalizeHeaderNav(navRow?.value);
        const mapped = itemsRaw.map((raw) => {
          const item = raw as {
            id?: string;
            label: string;
            kind: "shop" | "category" | "collection" | "product" | "link";
            targetId?: string;
            href?: string;
            featuredSlugs?: string[];
            visible?: boolean;
          };
          const targetId = (item.targetId ?? "").trim();
          const defaultHref =
            item.kind === "shop"
              ? "/shop"
              : item.kind === "category" && targetId
                ? `/shop/${targetId}`
                : item.kind === "collection" && targetId
                  ? `/collections/${targetId}`
                  : item.kind === "product" && targetId
                    ? `/product/${targetId}`
                    : "/shop";
          const href = sanitizeNavHref(item.href, defaultHref);
          const base = buildStripItemFromCategory({
            id: item.id?.trim() || makeNavId(item.label),
            label: item.label.trim(),
            href,
            categoryId: item.kind === "category" ? targetId || null : null
          });
          return {
            ...base,
            visible: item.visible !== false,
            featuredSlugs: Array.isArray(item.featuredSlugs) ? item.featuredSlugs : []
          };
        });
        const nextNav = normalizeHeaderNav({ ...cur, items: mapped });
        const { error } = await client
          .from("site_content")
          .upsert({ key: "header_nav", value: nextNav, updated_at: new Date().toISOString() }, { onConflict: "key" });
        if (error) return finalize({ ok: false, summary: error.message });
        revalidateCatalogAndSite();
        return finalize({
          ok: true,
          summary: `Updated header navigation (${nextNav.items.length} items).`,
          data: nextNav.items.map((i) => ({ label: i.label, href: i.href, visible: i.visible })),
          mutated: true,
          links: [{ label: "Open Header Strip", href: "/admin/navigation" }]
        });
      }

      case "list_orders": {
        const filters: Record<string, unknown> = { limit: Math.min(100, Math.max(1, Number(args.limit) || 25)) };
        if (typeof args.query === "string" && args.query.trim()) filters.q = args.query.trim();
        if (typeof args.status === "string" && args.status.trim()) filters.status = args.status.trim();
        if (args.attentionOnly === true) filters.attention = true;
        const { data, error } = await client.rpc("admin_list_orders", { p_filters: filters });
        if (error) return finalize({ ok: false, summary: error.message });
        const rows = (Array.isArray(data) ? data : []) as Record<string, unknown>[];
        return finalize({
          ok: true,
          summary: `Loaded ${rows.length} order(s).`,
          data: rows,
          tableTitle: "Orders",
          tableRows: rows
        });
      }

      case "get_order": {
        const ord = await resolveOrder(client, String(args.orderRef ?? ""));
        if (!ord) return finalize({ ok: false, summary: "Order not found." });
        const { data, error } = await client.rpc("admin_get_order", { p_order_id: ord.id });
        if (error) return finalize({ ok: false, summary: error.message });
        return finalize({
          ok: true,
          summary: `Loaded order ${ord.order_number} (${ord.status}).`,
          data,
          links: [{ label: `Open Order ${ord.order_number}`, href: `/admin/orders/${ord.id}` }]
        });
      }

      case "manage_order": {
        const ord = await resolveOrder(client, String(args.orderRef ?? ""));
        if (!ord) return finalize({ ok: false, summary: "Order not found." });
        const action = String(args.action ?? "");
        const needsConfirm =
          (action === "update_status" && args.status === "cancelled") ||
          action === "create_refund" ||
          action === "mark_refund_done" ||
          action === "delete_shipment" ||
          (action === "decide_return" && args.return_action === "refund");

        if (needsConfirm && args.confirmDestructive !== true) {
          return finalize({
            ok: false,
            summary: `Confirmation required for ${action} on order ${ord.order_number}.`,
            requiresConfirmation: {
              toolName,
              args: { ...args, confirmDestructive: true },
              summary: `${action} on Order ${ord.order_number}`
            }
          });
        }

        let rpcName = "";
        let rpcArgs: Record<string, unknown> = {};
        if (action === "update_status") {
          rpcName = "admin_update_order_status";
          rpcArgs = { p_order_id: ord.id, p_status: args.status, p_note: args.note ?? null, p_notify: args.notify !== false };
        } else if (action === "set_notes") {
          rpcName = "admin_set_order_notes";
          rpcArgs = { p_order_id: ord.id, p_admin_notes: String(args.admin_notes ?? "") };
        } else if (action === "resolve_attention") {
          rpcName = "admin_resolve_attention";
          rpcArgs = { p_order_id: ord.id };
        } else if (action === "set_shipment") {
          rpcName = "admin_set_shipment";
          rpcArgs = {
            p_order_id: ord.id,
            ...(args.shipment_id ? { p_shipment_id: args.shipment_id } : {}),
            ...(args.carrier_id ? { p_carrier_id: args.carrier_id } : {}),
            ...(args.tracking_number ? { p_tracking_number: args.tracking_number } : {}),
            ...(args.tracking_url ? { p_tracking_url: args.tracking_url } : {}),
            ...(args.note ? { p_note: args.note } : {})
          };
        } else if (action === "delete_shipment") {
          rpcName = "admin_delete_shipment";
          rpcArgs = { p_shipment_id: args.shipment_id };
        } else if (action === "record_payment") {
          rpcName = "admin_record_payment";
          rpcArgs = {
            p_order_id: ord.id,
            p_amount_inr: Number(args.amount_inr),
            p_method: args.method ?? "upi",
            p_reference: args.reference ?? null
          };
        } else if (action === "create_refund") {
          rpcName = "admin_create_refund";
          rpcArgs = {
            p_order_id: ord.id,
            p_amount_inr: Number(args.amount_inr),
            p_reason: args.reason ?? "Admin refund"
          };
        } else if (action === "mark_refund_done") {
          rpcName = "admin_mark_refund_done";
          rpcArgs = { p_refund_id: args.refund_id, p_reference: args.reference ?? "manual" };
        } else if (action === "decide_return") {
          rpcName = "admin_decide_return";
          rpcArgs = {
            p_return_id: args.return_id,
            p_action: args.return_action ?? "approve",
            p_note: args.note ?? null
          };
        } else {
          return finalize({ ok: false, summary: `Unsupported order action: ${action}` });
        }

        const { data, error } = await client.rpc(rpcName, rpcArgs);
        if (error) return finalize({ ok: false, summary: error.message });
        return finalize({
          ok: true,
          summary: `Completed '${action}' on order ${ord.order_number}.`,
          data,
          mutated: true,
          links: [{ label: `Open Order ${ord.order_number}`, href: `/admin/orders/${ord.id}` }]
        });
      }

      case "list_customers": {
        const { data, error } = await client.rpc("admin_list_customers", {
          p_search: typeof args.query === "string" && args.query.trim() ? args.query.trim() : null,
          p_limit: Math.min(100, Math.max(1, Number(args.limit) || 30))
        });
        if (error) return finalize({ ok: false, summary: error.message });
        const rows = (Array.isArray(data) ? data : []) as Record<string, unknown>[];
        return finalize({
          ok: true,
          summary: `Found ${rows.length} customer(s).`,
          data: rows,
          tableTitle: "Customers",
          tableRows: rows
        });
      }

      case "manage_customer": {
        const ref = String(args.userRef ?? "").trim();
        let uid = UUID_RE.test(ref) ? ref : null;
        if (!uid && ref) {
          const { data } = await client.from("profiles").select("id,email").ilike("email", ref).maybeSingle();
          uid = data?.id ?? null;
        }
        if (!uid) return finalize({ ok: false, summary: "Customer not found." });
        if (args.confirmDestructive !== true) {
          return finalize({
            ok: false,
            summary: `Confirm ${args.blocked ? "blocking" : "unblocking"} customer ${ref}.`,
            requiresConfirmation: {
              toolName,
              args: { ...args, confirmDestructive: true },
              summary: `${args.blocked ? "Block" : "Unblock"} customer ${ref}`
            }
          });
        }
        const { error } = await client.rpc("admin_set_customer_blocked", {
          p_user_id: uid,
          p_blocked: Boolean(args.blocked)
        });
        if (error) return finalize({ ok: false, summary: error.message });
        return finalize({
          ok: true,
          summary: `Customer ${ref} ${args.blocked ? "blocked" : "unblocked"}.`,
          mutated: true,
          links: [{ label: "View Customer", href: `/admin/customers/${uid}` }]
        });
      }

      case "list_inventory": {
        const limit = Math.min(200, Math.max(1, Number(args.limit) || 50));
        const { data: settings } = await client.from("store_settings").select("low_stock_default").single();
        const fallbackThreshold = settings?.low_stock_default ?? 5;
        const { data, error } = await client
          .from("product_variants")
          .select("id,sku,title,stock,low_stock_threshold,track_inventory,available,price_inr,products!inner(name,slug,deleted_at)")
          .is("products.deleted_at", null)
          .order("sku")
          .limit(500);
        if (error) return finalize({ ok: false, summary: error.message });
        const q = typeof args.query === "string" ? args.query.trim().toLowerCase() : "";
        const rows = ((data ?? []) as Record<string, unknown>[])
          .map((v) => {
            const p = v.products as { name?: string; slug?: string } | null;
            const threshold = Number(v.low_stock_threshold ?? fallbackThreshold);
            return {
              variant_id: v.id,
              sku: v.sku,
              product_name: p?.name ?? "",
              product_slug: p?.slug ?? "",
              variant: v.title,
              stock: v.stock,
              low_threshold: threshold,
              track_inventory: v.track_inventory,
              price_inr: v.price_inr,
              available: v.available
            };
          })
          .filter((r) => {
            if (args.lowOnly === true && !(r.track_inventory && Number(r.stock) <= r.low_threshold)) return false;
            return (
              !q ||
              String(r.sku).toLowerCase().includes(q) ||
              String(r.product_name).toLowerCase().includes(q) ||
              String(r.variant).toLowerCase().includes(q)
            );
          })
          .slice(0, limit);
        return finalize({
          ok: true,
          summary: `Loaded ${rows.length} inventory SKU(s).`,
          data: rows,
          tableTitle: args.lowOnly ? "Low Stock Inventory" : "Inventory",
          tableRows: rows
        });
      }

      case "adjust_inventory": {
        const ref = String(args.variantSkuOrId ?? "").trim();
        let vid = UUID_RE.test(ref) ? ref : null;
        if (!vid && ref) {
          const { data } = await client.from("product_variants").select("id,sku").ilike("sku", ref).maybeSingle();
          vid = data?.id ?? null;
        }
        if (!vid) return finalize({ ok: false, summary: `Variant SKU "${ref}" not found.` });
        const mode = args.mode === "delta" ? "delta" : "set";
        const qty = Math.round(Number(args.quantity) || 0);
        const { error } = await client.rpc(
          "admin_adjust_stock",
          mode === "set"
            ? { p_variant_id: vid, p_set_to: qty, p_reason: String(args.reason ?? "correction") }
            : { p_variant_id: vid, p_delta: qty, p_reason: String(args.reason ?? "purchase") }
        );
        if (error) return finalize({ ok: false, summary: error.message });
        revalidateCatalogAndSite();
        return finalize({
          ok: true,
          summary: `Inventory ${mode === "set" ? `set to ${qty}` : `adjusted by ${qty}`} for ${ref}.`,
          mutated: true,
          links: [{ label: "Open Inventory", href: "/admin/inventory" }]
        });
      }

      case "manage_coupons": {
        const action = String(args.action ?? "list");
        if (action === "list") {
          const { data, error } = await client.from("coupons").select("*").order("created_at", { ascending: false }).limit(50);
          if (error) return finalize({ ok: false, summary: error.message });
          return finalize({ ok: true, summary: `Loaded ${(data ?? []).length} coupon(s).`, data, tableTitle: "Coupons", tableRows: (data ?? []) as Record<string, unknown>[] });
        }
        if (action === "toggle") {
          const id = String(args.id ?? "");
          const { data: existing } = await client.from("coupons").select("id,code,active").eq(id ? "id" : "code", id || String(args.code ?? "").toUpperCase()).maybeSingle();
          if (!existing) return finalize({ ok: false, summary: "Coupon not found." });
          const nextActive = args.active !== undefined ? Boolean(args.active) : !existing.active;
          const { error } = await client.from("coupons").update({ active: nextActive }).eq("id", existing.id);
          if (error) return finalize({ ok: false, summary: error.message });
          return finalize({ ok: true, summary: `Coupon ${existing.code} is now ${nextActive ? "active" : "paused"}.`, mutated: true });
        }
        const code = String(args.code ?? "").trim().toUpperCase();
        if (!/^[A-Z0-9_-]{3,24}$/.test(code)) {
          return finalize({ ok: false, summary: "Coupon code must be 3–24 uppercase letters, numbers, - or _." });
        }
        const { data: existing } = await client.from("coupons").select("id").eq("code", code).maybeSingle();
        const row = {
          code,
          description: args.description !== undefined ? String(args.description) : null,
          kind: args.kind ?? "percent",
          value: args.kind === "free_shipping" ? 0 : Number(args.value ?? 10),
          max_discount_inr: args.max_discount_inr !== undefined ? Number(args.max_discount_inr) : null,
          min_order_inr: Number(args.min_order_inr ?? 0),
          starts_at: args.starts_at ? String(args.starts_at) : new Date().toISOString(),
          ends_at: args.ends_at ? String(args.ends_at) : null,
          usage_limit: args.usage_limit !== undefined ? Number(args.usage_limit) : null,
          per_user_limit: args.per_user_limit !== undefined ? Number(args.per_user_limit) : 1,
          audience: args.audience ?? "all",
          category_ids: Array.isArray(args.category_ids) ? args.category_ids : [],
          active: args.active !== false
        };
        let cid = existing?.id;
        if (cid) {
          const { error } = await client.from("coupons").update(row).eq("id", cid);
          if (error) return finalize({ ok: false, summary: error.message });
        } else {
          const { data: ins, error } = await client.from("coupons").insert(row).select("id").single();
          if (error) return finalize({ ok: false, summary: error.message });
          cid = ins.id;
        }
        if (row.audience === "specific" && Array.isArray(args.emails) && args.emails.length > 0 && cid) {
          await client.rpc("admin_set_coupon_recipients", { p_coupon_id: cid, p_emails: args.emails, p_user_ids: [] });
        }
        return finalize({
          ok: true,
          summary: `Saved coupon "${code}".`,
          data: { id: cid, ...row },
          mutated: true,
          links: [{ label: "Open Coupons", href: "/admin/coupons" }]
        });
      }

      case "manage_reviews": {
        const action = String(args.action ?? "list");
        if (action === "list") {
          const status = args.statusFilter && args.statusFilter !== "all" ? String(args.statusFilter) : null;
          const { data, error } = await client.rpc("admin_list_reviews", {
            p_status: status,
            p_limit: Math.min(200, Math.max(1, Number(args.limit) || 50))
          });
          if (error) return finalize({ ok: false, summary: error.message });
          const rows = (Array.isArray(data) ? data : []) as Record<string, unknown>[];
          return finalize({ ok: true, summary: `Loaded ${rows.length} review(s).`, data: rows, tableTitle: "Product Reviews", tableRows: rows });
        }
        const decision = args.decision === "rejected" ? "rejected" : "published";
        const { error } = await client.rpc("admin_moderate_review", {
          p_review_id: args.reviewId,
          p_status: decision,
          p_note: args.note ?? null
        });
        if (error) return finalize({ ok: false, summary: error.message });
        return finalize({ ok: true, summary: `Review ${decision}.`, mutated: true, links: [{ label: "Open Reviews", href: "/admin/reviews" }] });
      }

      case "manage_storefront_and_settings": {
        const notes: string[] = [];
        if (typeof args.themePresetId === "string" && args.themePresetId.trim()) {
          const preset = findThemePreset(args.themePresetId.trim());
          if (!preset) return finalize({ ok: false, summary: `Unknown theme preset "${args.themePresetId}".` });
          const { data: themeRow } = await client.from("site_content").select("value").eq("key", "storefront_theme").maybeSingle();
          const cur = normalizeStorefrontTheme(themeRow?.value);
          const next = normalizeStorefrontTheme({ ...cur, presetId: preset.id, light: preset.light, dark: preset.dark });
          await client.from("site_content").upsert({ key: "storefront_theme", value: next, updated_at: new Date().toISOString() }, { onConflict: "key" });
          notes.push(`Theme switched to ${preset.name}`);
        }
        if (args.heroHeadline !== undefined || args.heroSubheadline !== undefined) {
          const { data: heroRow } = await client.from("site_content").select("value").eq("key", "hero_config").maybeSingle();
          const curHero = heroRow?.value ? normalizeHeroConfig(heroRow.value) : buildDefaultHeroConfig();
          if (curHero.slides[0]) {
            if (args.heroHeadline !== undefined) curHero.slides[0].headline = String(args.heroHeadline);
            if (args.heroSubheadline !== undefined) curHero.slides[0].subtitle = String(args.heroSubheadline);
          }
          await client.from("site_content").upsert({ key: "hero_config", value: curHero, updated_at: new Date().toISOString() }, { onConflict: "key" });
          notes.push("Updated primary hero banner copy");
        }

        const settingsFields = [
          "seller_name",
          "seller_gstin",
          "seller_phone",
          "seller_email",
          "shipping_flat_inr",
          "free_shipping_over_inr",
          "cod_enabled",
          "cod_fee_inr",
          "return_window_days",
          "low_stock_default"
        ];
        const settingsPatch: Record<string, unknown> = {};
        for (const f of settingsFields) {
          if (args[f] !== undefined) settingsPatch[f] = args[f];
        }
        if (Object.keys(settingsPatch).length > 0) {
          const { error } = await client.from("store_settings").update(settingsPatch).eq("id", true);
          if (error) return finalize({ ok: false, summary: error.message });
          notes.push("Updated store settings");
        }
        if (typeof args.shippingZoneState === "string" && args.shippingZoneState.trim()) {
          await client.from("shipping_zones").upsert({
            state: args.shippingZoneState.trim(),
            fee_inr: Number(args.shippingZoneFeeInr ?? 0),
            eta_min_days: args.shippingZoneMinDays !== undefined ? Number(args.shippingZoneMinDays) : null,
            eta_max_days: args.shippingZoneMaxDays !== undefined ? Number(args.shippingZoneMaxDays) : null
          });
          notes.push(`Updated delivery zone ${args.shippingZoneState}`);
        }
        if (typeof args.deleteShippingZoneState === "string" && args.deleteShippingZoneState.trim()) {
          await client.from("shipping_zones").delete().eq("state", args.deleteShippingZoneState.trim());
          notes.push(`Removed delivery zone ${args.deleteShippingZoneState}`);
        }
        if (typeof args.carrierId === "string" && args.carrierId.trim()) {
          await client.from("carriers").upsert({
            id: args.carrierId.trim().toLowerCase(),
            name: String(args.carrierName ?? args.carrierId).trim(),
            tracking_url_template: args.carrierTrackingTemplate ? String(args.carrierTrackingTemplate) : null,
            active: args.carrierActive !== false
          });
          notes.push(`Saved carrier ${args.carrierId}`);
        }
        if (typeof args.retryEmailId === "string" && args.retryEmailId.trim()) {
          const { error } = await client.rpc("admin_retry_email", { p_id: args.retryEmailId.trim() });
          if (error) return finalize({ ok: false, summary: error.message });
          notes.push("Queued email retry");
        }
        if (notes.length === 0) return finalize({ ok: false, summary: "No settings fields specified to update." });
        revalidateCatalogAndSite();
        return finalize({ ok: true, summary: notes.join(" · "), mutated: true });
      }

      case "run_report": {
        const reportId = String(args.report ?? "dashboard");
        if (reportId === "dashboard") {
          const { data, error } = await client.rpc("admin_dashboard");
          if (error) return finalize({ ok: false, summary: error.message });
          return finalize({
            ok: true,
            summary: "Loaded Admin Dashboard KPIs.",
            data,
            links: [{ label: "Open Reports", href: "/admin/reports" }]
          });
        }

        const toDate = typeof args.toDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(args.toDate)
          ? args.toDate
          : new Date().toISOString().slice(0, 10);
        const fromDate = typeof args.fromDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(args.fromDate)
          ? args.fromDate
          : new Date(Date.now() - 29 * 86_400_000).toISOString().slice(0, 10);
        const pFrom = new Date(`${fromDate}T00:00:00+05:30`).toISOString();
        const pTo = new Date(new Date(`${toDate}T00:00:00+05:30`).getTime() + 86_400_000).toISOString();

        const reportMap: Record<string, { fn: string; dates: boolean; extra?: Record<string, unknown>; title: string }> = {
          sales_day: { fn: "report_sales", dates: true, extra: { p_group: "day" }, title: "Sales by Day" },
          sales_week: { fn: "report_sales", dates: true, extra: { p_group: "week" }, title: "Sales by Week" },
          sales_month: { fn: "report_sales", dates: true, extra: { p_group: "month" }, title: "Sales by Month" },
          gst: { fn: "report_gst", dates: true, title: "GST Report" },
          top: { fn: "report_top_products", dates: true, extra: { p_limit: Number(args.limit) || 50 }, title: "Top Products" },
          category: { fn: "report_category_sales", dates: true, title: "Sales by Category" },
          options: { fn: "report_variant_options", dates: true, title: "Options & Sizes Sold" },
          payments: { fn: "report_payments", dates: true, title: "Payments" },
          inventory: { fn: "report_inventory", dates: false, title: "Stock & Cover" },
          inventory_low: { fn: "report_inventory", dates: false, extra: { p_only_low: true }, title: "Low Stock Report" },
          customers: { fn: "report_customers", dates: true, title: "Customers Report" },
          coupons: { fn: "report_coupons", dates: true, title: "Coupons Report" },
          returns: { fn: "report_returns", dates: true, title: "Returns Report" },
          geo: { fn: "report_geo", dates: true, title: "Sales by Geography" },
          fulfilment: { fn: "report_fulfilment", dates: true, title: "Fulfilment Funnel" },
          time: { fn: "report_time_patterns", dates: true, title: "Busy Days & Hours" },
          cohorts: { fn: "report_cohorts", dates: false, extra: { p_months: Number(args.months) || 12 }, title: "Customer Cohorts" }
        };

        const spec = reportMap[reportId];
        if (!spec) return finalize({ ok: false, summary: `Unknown report: ${reportId}` });
        const rpcArgs: Record<string, unknown> = { ...(spec.extra ?? {}) };
        if (spec.dates) {
          rpcArgs.p_from = pFrom;
          rpcArgs.p_to = pTo;
        }
        const { data, error } = await client.rpc(spec.fn, rpcArgs);
        if (error) return finalize({ ok: false, summary: error.message });
        const rows = asTableRows(data);
        return finalize({
          ok: true,
          summary: `Generated ${spec.title}${spec.dates ? ` (${fromDate} to ${toDate})` : ""}.`,
          data,
          tableTitle: spec.title,
          tableRows: rows,
          links: [{ label: "Open Reports", href: "/admin/reports" }]
        });
      }

      case "optimize_product_seo": {
        const target = await resolveProduct(client, String(args.productRef ?? ""));
        if (!target) return finalize({ ok: false, summary: "Target product not found." });

        const [{ data: pRow }, { data: seoRow }] = await Promise.all([
          client
            .from("products")
            .select("*, product_variants(title,price_mode,price_inr), product_media(public_id,alt)")
            .eq("id", target.id)
            .single(),
          client.from("site_content").select("value").eq("key", PRODUCT_SEO_KEY).maybeSingle()
        ]);
        if (!pRow) return finalize({ ok: false, summary: "Could not load full product data." });

        const prices = ((pRow.product_variants ?? []) as { price_mode?: string; price_inr?: number | null }[])
          .filter((v) => v.price_mode === "fixed" && v.price_inr !== null)
          .map((v) => Number(v.price_inr));
        const generated = buildRuleBasedSeoSuggestion({
          name: pRow.name,
          categoryId: pRow.category_id,
          surface: pRow.surface,
          frame: pRow.frame,
          magnetic: Boolean(pRow.magnetic),
          doubleSided: Boolean(pRow.double_sided),
          sizes: ((pRow.product_variants ?? []) as { title?: string }[]).map((v) => String(v.title ?? "")).filter(Boolean),
          minPriceInr: prices.length > 0 ? Math.min(...prices) : null
        });

        const autoFill = args.autoFillIfMissing !== false;
        const seoMap = normalizeProductSeoMap(seoRow?.value);
        const slugKey = pRow.slug.toLowerCase();
        const prevEntry = seoMap[slugKey] ?? {};

        const nextTitle =
          typeof args.seoTitle === "string" && args.seoTitle.trim()
            ? args.seoTitle.trim()
            : prevEntry.seoTitle || (autoFill ? generated.seoTitle : null);
        const nextDesc =
          typeof args.seoDescription === "string" && args.seoDescription.trim()
            ? args.seoDescription.trim()
            : prevEntry.seoDescription || (autoFill ? generated.seoDescription : null);
        const nextGpc =
          typeof args.googleProductCategory === "string" && args.googleProductCategory.trim()
            ? args.googleProductCategory.trim()
            : prevEntry.googleProductCategory || (autoFill ? generated.googleProductCategory : null);
        const incomingKeywords = Array.isArray(args.keywords)
          ? args.keywords.map((k) => String(k).trim()).filter(Boolean)
          : autoFill
            ? generated.keywords
            : [];

        const existingTags = Array.isArray(pRow.tags) ? (pRow.tags as string[]) : [];
        const frameTags = existingTags.filter((t) => isFrameMetaTag(t));
        const mergedCleanKeywords = Array.from(
          new Set([...incomingKeywords, ...existingTags.filter((t) => !isFrameMetaTag(t))])
        );
        const nextTags = Array.from(new Set([...mergedCleanKeywords, ...frameTags]));

        seoMap[slugKey] = {
          ...(nextTitle ? { seoTitle: nextTitle } : {}),
          ...(nextDesc ? { seoDescription: nextDesc } : {}),
          ...(mergedCleanKeywords.length > 0 ? { keywords: mergedCleanKeywords } : {}),
          ...(nextGpc ? { googleProductCategory: nextGpc } : {}),
          ...(typeof args.gtin === "string" && args.gtin.trim() ? { gtin: args.gtin.trim() } : prevEntry.gtin ? { gtin: prevEntry.gtin } : {}),
          updatedAt: new Date().toISOString()
        };

        await client
          .from("site_content")
          .upsert({ key: PRODUCT_SEO_KEY, value: seoMap, updated_at: new Date().toISOString() }, { onConflict: "key" });
        await client.rpc("admin_upsert_product", {
          p: {
            id: pRow.id,
            tags: nextTags,
            ...(!pRow.blurb ? { blurb: generated.blurb } : {})
          }
        });
        revalidateCatalogAndSite(pRow.slug);

        return finalize({
          ok: true,
          summary: `Updated SEO Title, Meta Description, Google Merchant category & ${mergedCleanKeywords.length} search keywords for "${pRow.name}".`,
          data: seoMap[slugKey],
          mutated: true,
          mutatedSlug: pRow.slug,
          links: [
            { label: "Open in Product Studio", href: `/admin/products/${pRow.slug}/edit` },
            { label: "Open SEO Hub", href: "/admin/seo" }
          ]
        });
      }

      case "audit_catalog_seo": {
        const [{ data: prodRows }, { data: seoRow }] = await Promise.all([
          client
            .from("products")
            .select("id,slug,name,category_id,blurb,description,specs,tags,hsn_code,price_mode,published,product_variants(price_inr,price_mode),product_media(public_id,alt)")
            .is("deleted_at", null)
            .order("name")
            .limit(300),
          client.from("site_content").select("value").eq("key", PRODUCT_SEO_KEY).maybeSingle()
        ]);
        const seoMap = normalizeProductSeoMap(seoRow?.value);
        const onlyLow = Boolean(args.onlyLowScore);
        const limit = Math.min(200, Math.max(1, Number(args.limit) || 50));

        const audited = (prodRows ?? [])
          .map((p: Record<string, unknown>) => {
            const slug = String(p.slug ?? "");
            const override = seoMap[slug.toLowerCase()];
            const mediaList = (p.product_media as { public_id?: string; alt?: string }[] | undefined) ?? [];
            const varsList = (p.product_variants as { price_mode?: string; price_inr?: number | null }[] | undefined) ?? [];
            const specsList = Array.isArray(p.specs) ? p.specs : [];
            const tagsList = Array.isArray(p.tags) ? (p.tags as string[]) : [];
            const audit = auditProductSeo({
              name: String(p.name ?? ""),
              slug,
              seoTitle: override?.seoTitle,
              seoDescription: override?.seoDescription,
              blurb: p.blurb ? String(p.blurb) : null,
              description: p.description ? String(p.description) : null,
              keywords: override?.keywords ?? tagsList,
              tags: tagsList,
              mediaCount: mediaList.length,
              hasAltText: mediaList.some((m) => Boolean(m.alt?.trim())),
              hasPrice: String(p.price_mode) !== "on_request" && varsList.some((v) => v.price_inr !== null),
              hsnCode: p.hsn_code ? String(p.hsn_code) : null,
              specsCount: specsList.length
            });
            const missing = audit.checks.filter((c) => !c.passed).map((c) => c.label);
            return {
              slug,
              name: String(p.name ?? ""),
              published: Boolean(p.published),
              seo_score: audit.score,
              grade: audit.grade,
              missing: missing.join("; ") || "All clear"
            };
          })
          .filter((r) => (!onlyLow || r.seo_score < 80))
          .sort((a, b) => a.seo_score - b.seo_score)
          .slice(0, limit);

        return finalize({
          ok: true,
          summary: `Audited ${audited.length} product(s) for SEO & Google Merchant readiness.`,
          tableTitle: "Catalog SEO & Google Merchant Audit",
          tableRows: audited,
          links: [{ label: "Open SEO Hub", href: "/admin/seo" }]
        });
      }

      default:
        return finalize({ ok: false, summary: `Unknown tool: ${toolName}` });
    }
  } catch (err) {
    return finalize({ ok: false, summary: err instanceof Error ? err.message : "Tool execution failed." });
  }
}
