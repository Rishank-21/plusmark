import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";
import type { Database } from "@/lib/supabase/database.types";
import { SUPABASE_ANON_KEY, SUPABASE_URL, isSupabaseConfigured } from "@/lib/supabase/config";

const ACCOUNT_PREFIX = "/account";
const ADMIN_PREFIX = "/admin";

const STOREFRONT_ONLY_PREFIXES = [
  "/shop",
  "/product",
  "/collections",
  "/cart",
  "/checkout",
  "/wishlist",
  "/policies",
  "/search",
  "/contact",
  "/faq",
  "/account",
  "/login",
  "/register",
  "/forgot-password",
  "/reset-password",
  "/verify-email",
  "/track-order",
  "/order-confirmation"
];

function matchesPrefix(pathname: string, prefix: string): boolean {
  return pathname === prefix || pathname.startsWith(`${prefix}/`);
}

function redirectToOrigin(baseUrl: string, pathname: string, search: string): NextResponse | null {
  try {
    const target = new URL(`${pathname}${search}`, baseUrl);
    return NextResponse.redirect(target, 307);
  } catch {
    return null;
  }
}

export async function middleware(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const surface = (process.env.APP_SURFACE ?? "").trim().toLowerCase();

  if (surface === "storefront") {
    if (matchesPrefix(pathname, ADMIN_PREFIX)) {
      const adminBase = process.env.NEXT_PUBLIC_ADMIN_APP_URL?.trim();
      if (adminBase && new URL(adminBase).origin !== request.nextUrl.origin) {
        return redirectToOrigin(adminBase, pathname, search) ?? NextResponse.next({ request });
      }
      return new NextResponse("Not Found", { status: 404 });
    }
    if (
      pathname.startsWith("/api/media") ||
      pathname.startsWith("/api/admin/agent") ||
      pathname.startsWith("/api/admin/hero") ||
      pathname.startsWith("/api/admin/import-prices") ||
      pathname.startsWith("/api/admin/marketplace-price") ||
      pathname.startsWith("/api/admin/team") ||
      pathname.startsWith("/api/internal")
    ) {
      return NextResponse.json({ error: "Not available on storefront server." }, { status: 404 });
    }
  } else if (surface === "admin") {
    if (pathname === "/") {
      const url = request.nextUrl.clone();
      url.pathname = "/admin";
      return NextResponse.redirect(url, 307);
    }
    if (STOREFRONT_ONLY_PREFIXES.some((prefix) => matchesPrefix(pathname, prefix))) {
      const siteBase = process.env.NEXT_PUBLIC_SITE_URL?.trim();
      if (siteBase && new URL(siteBase).origin !== request.nextUrl.origin) {
        return redirectToOrigin(siteBase, pathname, search) ?? NextResponse.next({ request });
      }
    }
  }

  let response = NextResponse.next({ request });
  if (!isSupabaseConfigured) return response;

  const isAccount = matchesPrefix(pathname, ACCOUNT_PREFIX);
  const isAdmin = matchesPrefix(pathname, ADMIN_PREFIX);
  const onAdminLogin = pathname === `${ADMIN_PREFIX}/login`;

  /* Skip remote Supabase auth verification on public storefront pages & prefetches. */
  if (!isAccount && (!isAdmin || onAdminLogin)) {
    return response;
  }

  const supabase = createServerClient<Database>(SUPABASE_URL, SUPABASE_ANON_KEY, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(items) {
        items.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        items.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
      }
    }
  });

  /* Refreshes the token when needed and gives a server-side answer for routing. */
  const {
    data: { user }
  } = await supabase.auth.getUser();

  if (isAccount && !user) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.search = "";
    url.searchParams.set("next", `${pathname}${search}`);
    return NextResponse.redirect(url);
  }

  if (isAdmin && !onAdminLogin) {
    if (!user) {
      const url = request.nextUrl.clone();
      url.pathname = `${ADMIN_PREFIX}/login`;
      url.search = "";
      url.searchParams.set("next", `${pathname}${search}`);
      return NextResponse.redirect(url);
    }

    /* Role lives in Postgres, never in user metadata the customer can edit. */
    const { data: profile } = await supabase
      .from("profiles")
      .select("role")
      .eq("id", user.id)
      .maybeSingle();

    if (profile?.role !== "admin") {
      const url = request.nextUrl.clone();
      url.pathname = `${ADMIN_PREFIX}/login`;
      url.search = "";
      url.searchParams.set("denied", "1");
      return NextResponse.redirect(url);
    }
    /* Administrators must also have passed the authenticator (TOTP) check for this session. */
    const { data: assurance } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
    if (assurance?.currentLevel !== "aal2") {
      const url = request.nextUrl.clone();
      url.pathname = `${ADMIN_PREFIX}/login`;
      url.search = "";
      url.searchParams.set("next", `${pathname}${search}`);
      url.searchParams.set("mfa", "1");
      return NextResponse.redirect(url);
    }
  }

  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|robots.txt|sitemap.xml|.*\\.(?:svg|png|jpg|jpeg|gif|webp|avif|mp4|webm|woff2?)$).*)"]
};
