import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { revalidatePath, revalidateTag } from "next/cache";
import { invalidateServerCaches } from "@/lib/backend/server";
import { verifyCallerAdmin } from "@/lib/server/admin-auth";
import {
  matchPricingTable,
  type DbProductForImport,
  type DbVariantForImport
} from "@/lib/server/price-import-matcher";
import { parseSpreadsheetBuffer } from "@/lib/server/spreadsheet-parser";
import { consumeRateLimit, requestKey } from "@/lib/server/rate-limit";
import { SUPABASE_ANON_KEY, SUPABASE_URL } from "@/lib/supabase/config";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(request: Request) {
  if (!consumeRateLimit(requestKey(request, "admin-import-prices"), 12, 60_000)) {
    return NextResponse.json(
      { ok: false, error: "Too many import requests. Wait a minute and try again." },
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

  try {
    const formData = await request.formData();
    const file = formData.get("file");
    const mode = String(formData.get("mode") ?? "preview") === "apply" ? "apply" : "preview";
    if (!(file instanceof File)) {
      return NextResponse.json({ ok: false, error: "Attach a .xlsx, .xlsm, or .csv spreadsheet file." }, { status: 400 });
    }
    if (file.size > 10 * 1024 * 1024) {
      return NextResponse.json({ ok: false, error: "Spreadsheet exceeds 10 MB limit." }, { status: 400 });
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const tables = parseSpreadsheetBuffer(buffer, file.name);
    if (tables.length === 0) {
      return NextResponse.json({ ok: false, error: "No populated data rows found in that spreadsheet." }, { status: 400 });
    }

    const client = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: { persistSession: false, autoRefreshToken: false },
      global: { headers: { Authorization: `Bearer ${token}` } }
    });

    const [{ data: prodRows, error: prodErr }, { data: varRows, error: varErr }] = await Promise.all([
      client
        .from("products")
        .select("id,slug,name,category_id,series_id,board_type,surface_kind,double_sided,price_mode,enquiry_only")
        .is("deleted_at", null)
        .limit(2000),
      client
        .from("product_variants")
        .select("id,product_id,sku,title,options,price_mode,price_inr,compare_at_inr,weight_g,pack_qty,available")
        .limit(10000)
    ]);

    if (prodErr) throw new Error(prodErr.message);
    if (varErr) throw new Error(varErr.message);

    const products = (prodRows ?? []) as DbProductForImport[];
    const variants = (varRows ?? []) as DbVariantForImport[];

    if (products.length === 0 || variants.length === 0) {
      return NextResponse.json(
        {
          ok: false,
          error: "Database has no synced catalog rows yet. Run the catalog sync once to populate Supabase tables first."
        },
        { status: 409 }
      );
    }

    const report = matchPricingTable(tables, products, variants);

    if (mode === "apply" && report.matchedChanges.length > 0) {
      const BATCH_SIZE = 20;
      const touchedProducts = new Map<string, string>();
      const newlyPricedProductIds = new Set<string>();

      for (let i = 0; i < report.matchedChanges.length; i += BATCH_SIZE) {
        const batch = report.matchedChanges.slice(i, i + BATCH_SIZE);
        const results = await Promise.all(
          batch.map((ch) => {
            touchedProducts.set(ch.productId, ch.productSlug);
            if (ch.newPriceMode === "fixed" && ch.newPriceInr !== null) {
              newlyPricedProductIds.add(ch.productId);
            }
            return client
              .from("product_variants")
              .update({
                price_mode: ch.newPriceMode,
                price_inr: ch.newPriceInr,
                compare_at_inr: ch.newMrpInr,
                ...(ch.newWeightG !== null ? { weight_g: ch.newWeightG } : {})
              })
              .eq("id", ch.variantId);
          })
        );
        const failed = results.find((r) => r.error)?.error;
        if (failed) throw new Error(failed.message);
      }

      // Ensure parent products with live prices switch to fixed/buyable cleanly
      for (const pid of newlyPricedProductIds) {
        await client
          .from("products")
          .update({ price_mode: "fixed", enquiry_only: false })
          .eq("id", pid);
      }

      // Keep GST-inclusive tax setting enabled when GST-inclusive spreadsheet pricing is applied
      await client.from("store_settings").update({ price_includes_gst: true }).eq("id", true);

      invalidateServerCaches("catalog");
      revalidateTag("catalog");
      revalidatePath("/");
      revalidatePath("/shop");
      for (const slug of new Set(touchedProducts.values())) {
        revalidateTag(`product-${slug}`);
        revalidatePath(`/product/${slug}`);
      }
    }

    return NextResponse.json(
      {
        ok: true,
        mode,
        sheetName: report.sheetName,
        totalRows: report.totalRows,
        matchedCount: report.matchedChanges.length,
        unchangedCount: report.unchangedCount,
        skippedPackRows: report.skippedPackRows,
        unmatchedCount: report.unmatchedRows.length,
        unmatchedPreview: report.unmatchedRows.slice(0, 25),
        changes: report.matchedChanges.slice(0, 300)
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: (err as Error)?.message || "Could not process spreadsheet." },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }
}
