/**
 * Prototype switches. Everything gated here is demonstration-only, so nothing
 * pretends to be production logic.
 */

/** Plusmark publishes no list prices unless supplied on confirmed SKUs. Flip this off to hide all online checkout prices. */
export const DEMO_PRICING_ENABLED = process.env.NEXT_PUBLIC_DEMO_PRICING !== "off";

/** All SKU prices imported from Plusmark spreadsheets are GST-inclusive. */
export const PRICES_INCLUDE_GST = true;

export const GST_INCLUSIVE_LABEL = "incl. GST";

/** Fallback label only shown for internal prototype estimates when live pricing is absent. */
export const DEMO_PRICING_LABEL = "Indicative price — confirmed on Plusmark invoice";

export const DEMO_SESSION_ENABLED = true;

/** Enquiries and orders written by the prototype live in localStorage only. */
export const STORAGE_KEYS = {
  cart: "plusmark.cart.v1",
  wishlist: "plusmark.wishlist.v1",
  recentlyViewed: "plusmark.recently-viewed.v1",
  session: "plusmark.session.v1",
  admin: "plusmark.admin.v1",
  draftEnquiry: "plusmark.enquiry.draft.v1",
  recentSearches: "plusmark.search.recent.v1",
  savedCheckout: "plusmark.checkout.v1",
  pincode: "plusmark.pincode.v1"
} as const;

/** Link to the separate sales site for schools, offices and dealers. */
export const B2B_SITE_URL = process.env.NEXT_PUBLIC_B2B_SITE_URL ?? "https://plusmarkboards.com";

export const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? "https://plusmarkretail.com";

export const ADMIN_SITE_URL = process.env.NEXT_PUBLIC_ADMIN_APP_URL ?? "";

/** Resolves storefront destination cleanly on both single-host dev and split Admin/Storefront workers. */
export function storefrontHref(path: string): string {
  const normalized = path.startsWith("/") ? path : `/${path}`;
  if (typeof window !== "undefined") {
    const host = window.location.hostname;
    if (host === "localhost" || host === "127.0.0.1") return normalized;
    if (SITE_URL) {
      try {
        if (window.location.origin === new URL(SITE_URL).origin) return normalized;
      } catch {
        /* ignore invalid URL */
      }
    }
  }
  return SITE_URL ? `${SITE_URL.replace(/\/$/, "")}${normalized}` : normalized;
}

export const META_TITLE_SUFFIX = "Plusmark — Writing & Display Systems";

/** True when prices and orders come from the Plusmark backend, so no "demo" wording should appear. */
export const PRICES_ARE_LIVE = Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && (process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY));
