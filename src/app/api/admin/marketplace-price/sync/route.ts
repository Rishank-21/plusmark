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
import { fetchMarketplacePrice } from "@/lib/server/marketplace-price";
import { consumeRateLimit, requestKey } from "@/lib/server/rate-limit";
import { SUPABASE_ANON_KEY, SUPABASE_URL } from "@/lib/supabase/config";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

interface SyncBody {
  force?: boolean;
  limit?: number;
}

const STALE_AFTER_MS = 6 * 60 * 60 * 1000;

export async function POST(request: Request) {
  if (!consumeRateLimit(requestKey(request, "admin-marketplace-sync"), 10, 60_000)) {
    return NextResponse.json(
      { ok: false, error: "Too many sync requests. Wait a minute and try again." },
      { status: 429, headers: { "Cache-Control": "no-store" } }
    );
  }

  const auth = await verifyCallerAdmin(request);
  if (!auth.ok) return auth.response;
  if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
    return NextResponse.json({ ok: false, error: "Supabase is not configured." }, { status: 503 });
  }

  const header = request.headers.get("authorization") ?? "";
  const token = header.toLowerCase().startsWith("bearer ") ? header.slice(7).trim() : "";
  const client = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } }
  });

  const body = (await request.json().catch(() => ({}))) as SyncBody;
  const force = Boolean(body.force);
  const maxItems = Math.min(20, Math.max(1, Number(body.limit) || 15));
  const now = Date.now();
  const nowIso = new Date(now).toISOString();

  const { data: metaRow } = await client
    .from("site_content")
    .select("value")
    .eq("key", MARKETPLACE_PRICES_KEY)
    .maybeSingle();
  const metaMap = normalizeMarketplacePricesMap(metaRow?.value);

  // Merge native product table columns if migration 16 is applied
  let nativeColsAvailable = true;
  const prodRes = await client
    .from("products")
    .select("id,slug,amazon_url,amazon_price_inr,flipkart_url,flipkart_price_inr,marketplace_updated_at")
    .is("deleted_at", null)
    .limit(500);

  if (prodRes.error) {
    nativeColsAvailable = false;
  } else {
    for (const row of prodRes.data ?? []) {
      const slug = String(row.slug);
      const prev = metaMap[slug] ?? {};
      if (row.amazon_url || row.flipkart_url) {
        metaMap[slug] = {
          amazonUrl: (row.amazon_url as string | null) ?? prev.amazonUrl ?? null,
          amazonPriceInr: (row.amazon_price_inr as number | null) ?? prev.amazonPriceInr ?? null,
          flipkartUrl: (row.flipkart_url as string | null) ?? prev.flipkartUrl ?? null,
          flipkartPriceInr: (row.flipkart_price_inr as number | null) ?? prev.flipkartPriceInr ?? null,
          updatedAt: (row.marketplace_updated_at as string | null) ?? prev.updatedAt ?? null
        };
      }
    }
  }

  const targets = Object.entries(metaMap)
    .filter(([, entry]) => {
      if (!entry.amazonUrl && !entry.flipkartUrl) return false;
      if (force) return true;
      const missingPrice =
        (entry.amazonUrl && entry.amazonPriceInr == null) ||
        (entry.flipkartUrl && entry.flipkartPriceInr == null);
      if (missingPrice) return true;
      const lastMs = entry.updatedAt ? Date.parse(entry.updatedAt) : 0;
      return !Number.isFinite(lastMs) || now - lastMs > STALE_AFTER_MS;
    })
    .slice(0, maxItems);

  let updated = 0;
  let blocked = 0;
  let failed = 0;

  for (const [slug, entry] of targets) {
    const nextEntry: ProductMarketplaceEntry = { ...entry };
    let changed = false;

    if (entry.amazonUrl) {
      const r = await fetchMarketplacePrice(entry.amazonUrl);
      if (r.ok && r.priceInr !== null) {
        nextEntry.amazonPriceInr = r.priceInr;
        nextEntry.updatedAt = nowIso;
        changed = true;
      } else if (r.blocked) {
        blocked += 1;
      } else {
        failed += 1;
      }
    }

    if (entry.flipkartUrl) {
      const r = await fetchMarketplacePrice(entry.flipkartUrl);
      if (r.ok && r.priceInr !== null) {
        nextEntry.flipkartPriceInr = r.priceInr;
        nextEntry.updatedAt = nowIso;
        changed = true;
      } else if (r.blocked) {
        blocked += 1;
      } else {
        failed += 1;
      }
    }

    if (changed) {
      updated += 1;
      metaMap[slug] = nextEntry;
      if (nativeColsAvailable) {
        await client
          .from("products")
          .update({
            amazon_url: nextEntry.amazonUrl ?? null,
            amazon_price_inr: nextEntry.amazonPriceInr ?? null,
            flipkart_url: nextEntry.flipkartUrl ?? null,
            flipkart_price_inr: nextEntry.flipkartPriceInr ?? null,
            marketplace_updated_at: nowIso
          })
          .eq("slug", slug);
      }
    }
  }

  if (updated > 0) {
    await client
      .from("site_content")
      .upsert({ key: MARKETPLACE_PRICES_KEY, value: metaMap, updated_at: nowIso }, { onConflict: "key" });

    invalidateServerCaches("catalog");
    invalidateServerCaches("site-content");
    revalidateTag("catalog");
    revalidateTag("site-content");
    revalidatePath("/", "layout");
  }

  return NextResponse.json(
    { ok: true, checked: targets.length, updated, blocked, failed },
    { headers: { "Cache-Control": "no-store" } }
  );
}
