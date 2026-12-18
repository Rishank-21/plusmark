import { NextResponse } from "next/server";
import { revalidatePath, revalidateTag } from "next/cache";
import { invalidateServerCaches } from "@/lib/backend/server";
import { productPath } from "@/lib/product-urls";
import { verifyCallerAdmin } from "@/lib/server/admin-auth";
import { consumeRateLimit, requestKey } from "@/lib/server/rate-limit";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

interface Body {
  scope?: "all" | "catalog" | "site-content";
  slug?: string;
}

function corsHeaders(request: Request): Record<string, string> {
  const origin = request.headers.get("origin") ?? "";
  const allowed = [process.env.NEXT_PUBLIC_ADMIN_APP_URL, process.env.NEXT_PUBLIC_SITE_URL]
    .filter((v): v is string => Boolean(v))
    .map((v) => v.replace(/\/$/, ""));
  const headers: Record<string, string> = {
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization",
    Vary: "Origin",
    "Cache-Control": "no-store"
  };
  if (origin && allowed.includes(origin)) {
    headers["Access-Control-Allow-Origin"] = origin;
  }
  return headers;
}

export function OPTIONS(request: Request) {
  return new NextResponse(null, { status: 204, headers: corsHeaders(request) });
}

export async function POST(request: Request) {
  const headers = corsHeaders(request);
  if (!consumeRateLimit(requestKey(request, "admin-revalidate"), 30, 60_000)) {
    return NextResponse.json(
      { error: "Too many cache refresh requests. Wait a moment and try again." },
      { status: 429, headers }
    );
  }

  const auth = await verifyCallerAdmin(request);
  if (!auth.ok) {
    Object.entries(headers).forEach(([k, v]) => auth.response.headers.set(k, v));
    return auth.response;
  }

  const body = (await request.json().catch(() => ({}))) as Body;
  const scope = body?.scope === "catalog" || body?.scope === "site-content" ? body.scope : "all";
  const slug = typeof body?.slug === "string" && /^[a-z0-9-]+$/i.test(body.slug) ? body.slug : null;

  invalidateServerCaches(scope);

  if (scope === "all" || scope === "catalog") {
    revalidateTag("catalog");
    if (slug) revalidateTag(`product-${slug}`);
  }
  if (scope === "all" || scope === "site-content") {
    revalidateTag("site-content");
  }

  revalidatePath("/", "layout");
  if (slug) {
    revalidatePath(`/product/${slug}`);
    const canonical = productPath(slug);
    if (canonical !== `/product/${slug}`) revalidatePath(canonical);
  }

  return NextResponse.json({ revalidated: true, scope, ...(slug ? { slug } : {}) }, { headers });
}
