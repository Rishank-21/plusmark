/**
 * Prototype switches. Everything gated here is demonstration-only, so nothing
 * pretends to be production logic.
 */

/** Plusmark publishes no list prices. Flip this off to render every variant
 *  as "Price on request" with the quotation path instead of a cart checkout. */
export const DEMO_PRICING_ENABLED = process.env.NEXT_PUBLIC_DEMO_PRICING !== "off";

/** Rate card used only to exercise cart → checkout → payment locally. */
export const DEMO_PRICING_LABEL = "Demo price — not a Plusmark quotation";

export const DEMO_SESSION_ENABLED = true;

/** Enquiries and orders written by the prototype live in localStorage only. */
export const STORAGE_KEYS = {
  cart: "plusmark.cart.v1",
  wishlist: "plusmark.wishlist.v1",
  session: "plusmark.session.v1",
  admin: "plusmark.admin.v1",
  draftEnquiry: "plusmark.enquiry.draft.v1",
  recentSearches: "plusmark.search.recent.v1",
  savedCheckout: "plusmark.checkout.v1",
  pincode: "plusmark.pincode.v1"
} as const;

/** Link to the separate sales site for schools, offices and dealers. */
export const B2B_SITE_URL = process.env.NEXT_PUBLIC_B2B_SITE_URL ?? "https://plusmarkboards.com";

export const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? "https://plusmark-storefront.palhariom698.workers.dev";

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
