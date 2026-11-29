import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { revalidatePath, revalidateTag } from "next/cache";
import { invalidateServerCaches } from "@/lib/backend/server";
import {
  MARKETPLACE_PRICES_KEY,
  normalizeMarketplacePricesMap,
  type ProductMarketplaceEntry
} from "@/lib/marketplace-meta";
import { verifyCallerAdmin } from "@/lib/server/admin-auth";
import { fetchMarketplacePrice, type MarketplaceFetchResult } from "@/lib/server/marketplace-price";
import { consumeRateLimit, requestKey } from "@/lib/server/rate-limit";
import { SUPABASE_ANON_KEY, SUPABASE_URL } from "@/lib/supabase/config";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

interface FetchBody {
  url?: string;
  amazonUrl?: string;
  flipkartUrl?: string;
  productId?: string;
  slug?: string;
  persist?: boolean;
}

function bearerTokenFrom(request: Request): string {
  const header = request.headers.get("authorization") ?? "";
  return header.toLowerCase().startsWith("bearer ") ? header.slice(7).trim() : "";
}

async function persistProductMarketplace(
  token: string,
  opts: {
    productId?: string;
    slug?: string;
    amazonUrl?: string | null;
    amazonPriceInr?: number | null;
    flipkartUrl?: string | null;
    flipkartPriceInr?: number | null;
  }
) {
  if (!SUPABASE_URL || !SUPABASE_ANON_KEY) return;
  const client = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } }
  });
  const now = new Date().toISOString();

  // Resolve slug if only productId was supplied
  let resolvedSlug = opts.slug?.trim() || "";
  if (!resolvedSlug && opts.productId) {
    const { data } = await client.from("products").select("slug").eq("id", opts.productId).maybeSingle();
    if (data?.slug) resolvedSlug = String(data.slug);
  }

  // Try native product columns if migration 16 is applied
  if (opts.productId || resolvedSlug) {
    const patch: Record<string, unknown> = { marketplace_updated_at: now };
    if (opts.amazonUrl !== undefined) patch.amazon_url = opts.amazonUrl;
    if (opts.amazonPriceInr !== undefined) patch.amazon_price_inr = opts.amazonPriceInr;
    if (opts.flipkartUrl !== undefined) patch.flipkart_url = opts.flipkartUrl;
    if (opts.flipkartPriceInr !== undefined) patch.flipkart_price_inr = opts.flipkartPriceInr;

    const query = opts.productId
      ? client.from("products").update(patch).eq("id", opts.productId)
      : client.from("products").update(patch).eq("slug", resolvedSlug);
    await query;
  }

  // Mirror cleanly into site_content.marketplace_prices
  if (resolvedSlug) {
    const { data: existingRow } = await client
      .from("site_content")
      .select("value")
      .eq("key", MARKETPLACE_PRICES_KEY)
      .maybeSingle();
    const map = normalizeMarketplacePricesMap(existingRow?.value);
    const prev: ProductMarketplaceEntry = map[resolvedSlug] ?? {};
    map[resolvedSlug] = {
      amazonUrl: opts.amazonUrl !== undefined ? opts.amazonUrl : prev.amazonUrl ?? null,
      amazonPriceInr: opts.amazonPriceInr !== undefined ? opts.amazonPriceInr : prev.amazonPriceInr ?? null,
      flipkartUrl: opts.flipkartUrl !== undefined ? opts.flipkartUrl : prev.flipkartUrl ?? null,
      flipkartPriceInr: opts.flipkartPriceInr !== undefined ? opts.flipkartPriceInr : prev.flipkartPriceInr ?? null,
      updatedAt: now
    };
    await client
      .from("site_content")
      .upsert({ key: MARKETPLACE_PRICES_KEY, value: map, updated_at: now }, { onConflict: "key" });

    invalidateServerCaches("catalog");
    invalidateServerCaches("site-content");
    revalidateTag("catalog");
    revalidateTag("site-content");
    revalidateTag(`product-${resolvedSlug}`);
    revalidatePath(`/product/${resolvedSlug}`);
  }
}

export async function POST(request: Request) {
  if (!consumeRateLimit(requestKey(request, "admin-marketplace-fetch"), 40, 60_000)) {
    return NextResponse.json(
      { ok: false, error: "Too many price lookups. Wait a moment and try again." },
      { status: 429, headers: { "Cache-Control": "no-store" } }
    );
  }

  const auth = await verifyCallerAdmin(request);
  if (!auth.ok) return auth.response;

  const body = (await request.json().catch(() => ({}))) as FetchBody;
  const singleUrl = typeof body.url === "string" ? body.url.trim() : "";

  if (singleUrl) {
    const result = await fetchMarketplacePrice(singleUrl);
    if (result.ok && result.priceInr !== null && body.persist && (body.productId || body.slug) && result.marketplace) {
      const token = bearerTokenFrom(request);
      if (token) {
        await persistProductMarketplace(token, {
          productId: body.productId,
          slug: body.slug,
          ...(result.marketplace === "amazon"
            ? { amazonUrl: result.finalUrl ?? singleUrl, amazonPriceInr: result.priceInr }
            : { flipkartUrl: result.finalUrl ?? singleUrl, flipkartPriceInr: result.priceInr })
        }).catch(() => {});
      }
    }
    return NextResponse.json(result, {
      status: result.ok ? 200 : result.blocked ? 422 : 400,
      headers: { "Cache-Control": "no-store" }
    });
  }

  const results: { amazon?: MarketplaceFetchResult; flipkart?: MarketplaceFetchResult } = {};
  const amazonUrl = typeof body.amazonUrl === "string" ? body.amazonUrl.trim() : "";
  const flipkartUrl = typeof body.flipkartUrl === "string" ? body.flipkartUrl.trim() : "";

  if (!amazonUrl && !flipkartUrl) {
    return NextResponse.json({ ok: false, error: "Provide an Amazon or Flipkart URL." }, { status: 400 });
  }

  await Promise.all([
    amazonUrl ? fetchMarketplacePrice(amazonUrl).then((r) => { results.amazon = r; }) : Promise.resolve(),
    flipkartUrl ? fetchMarketplacePrice(flipkartUrl).then((r) => { results.flipkart = r; }) : Promise.resolve()
  ]);

  if (body.persist && (body.productId || body.slug)) {
    const token = bearerTokenFrom(request);
    if (token) {
      await persistProductMarketplace(token, {
        productId: body.productId,
        slug: body.slug,
        ...(results.amazon?.ok && results.amazon.priceInr !== null
          ? { amazonUrl: results.amazon.finalUrl ?? amazonUrl, amazonPriceInr: results.amazon.priceInr }
          : {}),
        ...(results.flipkart?.ok && results.flipkart.priceInr !== null
          ? { flipkartUrl: results.flipkart.finalUrl ?? flipkartUrl, flipkartPriceInr: results.flipkart.priceInr }
          : {})
      }).catch(() => {});
    }
  }

  return NextResponse.json({ ok: true, ...results }, { headers: { "Cache-Control": "no-store" } });
}
