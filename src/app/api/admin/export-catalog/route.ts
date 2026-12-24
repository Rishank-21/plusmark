import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { verifyCallerAdmin } from "@/lib/server/admin-auth";
import { buildBlankCatalogTemplateBuffer, buildCatalogWorkbookBuffer } from "@/lib/server/catalog-excel";
import { fetchCatalogExcelDataset } from "@/lib/server/catalog-excel-db";
import { SUPABASE_ANON_KEY, SUPABASE_URL } from "@/lib/supabase/config";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(request: Request) {
  const auth = await verifyCallerAdmin(request);
  if (!auth.ok) return auth.response;
  if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
    return NextResponse.json({ error: "Supabase is not configured." }, { status: 503 });
  }

  const header = request.headers.get("authorization") ?? "";
  const token = header.toLowerCase().startsWith("bearer ") ? header.slice(7).trim() : "";

  try {
    const url = new URL(request.url);
    const categoryId = url.searchParams.get("category") || null;
    const seriesId = url.searchParams.get("series") || null;
    const statusRaw = url.searchParams.get("status");
    const status =
      statusRaw === "published" || statusRaw === "draft" || statusRaw === "active"
        ? statusRaw
        : null;
    const search = url.searchParams.get("q") || null;

    const client = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: { persistSession: false, autoRefreshToken: false },
      global: { headers: { Authorization: `Bearer ${token}` } }
    });

    const template = url.searchParams.get("template");
    const dataset = await fetchCatalogExcelDataset(client, {
      categoryId,
      seriesId,
      status,
      search
    });
    const buffer =
      template === "blank"
        ? buildBlankCatalogTemplateBuffer(dataset.series, dataset.categories)
        : buildCatalogWorkbookBuffer(dataset);
    const stamp = new Date().toISOString().slice(0, 10);
    const suffix = template === "blank" ? "-template" : categoryId || seriesId ? "-filtered" : "";

    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="plusmark-catalog${suffix}-${stamp}.xlsx"`,
        "Cache-Control": "no-store"
      }
    });
  } catch (err) {
    return NextResponse.json(
      { error: (err as Error)?.message || "Could not export catalog workbook." },
      { status: 500, headers: { "Cache-Control": "no-store" } }
    );
  }
}
