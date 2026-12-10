import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { revalidatePath, revalidateTag } from "next/cache";
import { invalidateServerCaches } from "@/lib/backend/server";
import { verifyCallerAdmin } from "@/lib/server/admin-auth";
import { applyCatalogImportPlan, fetchCatalogExcelDataset } from "@/lib/server/catalog-excel-db";
import { planCatalogImport } from "@/lib/server/catalog-import-planner";
import { consumeRateLimit, requestKey } from "@/lib/server/rate-limit";
import { parseSpreadsheetBuffer } from "@/lib/server/spreadsheet-parser";
import { SUPABASE_ANON_KEY, SUPABASE_URL } from "@/lib/supabase/config";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(request: Request) {
  if (!consumeRateLimit(requestKey(request, "admin-import-catalog"), 12, 60_000)) {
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
      return NextResponse.json(
        { ok: false, error: "Attach a .xlsx, .xlsm, or .csv spreadsheet file." },
        { status: 400 }
      );
    }
    if (file.size > 10 * 1024 * 1024) {
      return NextResponse.json({ ok: false, error: "Spreadsheet exceeds 10 MB limit." }, { status: 400 });
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const tables = parseSpreadsheetBuffer(buffer, file.name);
    if (tables.length === 0) {
      return NextResponse.json(
        { ok: false, error: "No populated data rows found in that spreadsheet." },
        { status: 400 }
      );
    }

    const client = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: { persistSession: false, autoRefreshToken: false },
      global: { headers: { Authorization: `Bearer ${token}` } }
    });

    const dataset = await fetchCatalogExcelDataset(client);
    if (dataset.products.length === 0) {
      return NextResponse.json(
        {
          ok: false,
          error: "Database has no catalog rows yet. Seed or sync the catalog before importing."
        },
        { status: 409 }
      );
    }

    const plan = planCatalogImport(tables, dataset);
    const totalPendingChanges =
      plan.productUpdates.length +
      plan.variantUpdates.length +
      plan.newVariants.length +
      plan.newProducts.length;

    if (mode === "apply" && totalPendingChanges > 0) {
      const { touchedSlugs } = await applyCatalogImportPlan(client, plan);
      invalidateServerCaches("catalog");
      revalidateTag("catalog");
      revalidatePath("/");
      revalidatePath("/shop");
      for (const slug of touchedSlugs) {
        revalidateTag(`product-${slug}`);
        revalidatePath(`/product/${slug}`);
      }
    }

    return NextResponse.json(
      {
        ok: true,
        mode,
        format: plan.format,
        sheetName: plan.sheetName,
        totalRows: plan.totalRows,
        productUpdateCount: plan.productUpdates.length,
        variantUpdateCount: plan.variantUpdates.length,
        newVariantCount: plan.newVariants.length,
        newProductCount: plan.newProducts.length,
        unchangedCount: plan.unchangedCount,
        skippedPackRows: plan.skippedPackRows,
        warningCount: plan.warnings.length,
        warningsPreview: plan.warnings.slice(0, 30),
        productUpdates: plan.productUpdates.slice(0, 200).map((p) => ({
          productId: p.productId,
          productSlug: p.productSlug,
          productName: p.productName,
          changedFields: p.changedFields
        })),
        variantUpdates: plan.variantUpdates.slice(0, 300),
        newVariants: plan.newVariants.slice(0, 150),
        newProducts: plan.newProducts.slice(0, 100).map((np) => ({
          slug: np.slug,
          name: np.name,
          categoryId: np.categoryId,
          seriesId: np.seriesId,
          variantCount: np.variants.length
        }))
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: (err as Error)?.message || "Could not process catalog spreadsheet." },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }
}
