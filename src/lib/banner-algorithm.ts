import { isStorefrontListed } from "@/lib/catalog";
import type { HeroSlideConfig } from "@/lib/hero-content";
import type { PosterAssetPreset } from "@/lib/poster-library";
import { PRODUCT_OFFER_POSTERS } from "@/lib/product-offer-posters";
import { LEGACY_TO_CANONICAL_SLUG, productPath } from "@/lib/product-urls";
import type { Product } from "@/types";

export type BannerSlot = "hero" | "mid";

const DEFAULT_ACTIVE_COUPONS = new Set(["BOARD10", "FLAT100"]);

/** Standard non-mutating Fisher–Yates shuffle. */
export function shuffleSlides<T>(items: readonly T[], rng: () => number = Math.random): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const raw = rng();
    const j = Math.floor(Math.min(0.9999999, Math.max(0, raw)) * (i + 1));
    const tmp = copy[i];
    copy[i] = copy[j];
    copy[j] = tmp;
  }
  return copy;
}

/** Extracts a product slug from `/product/<slug>` poster links. */
export function productSlugFromPosterHref(href: string): string | null {
  const m = href.trim().match(/^\/product\/([^/?#]+)/i);
  return m?.[1] ? decodeURIComponent(m[1]).toLowerCase() : null;
}

/** Pre-indexed map of strictly the 25 verified product offer banners (legacy OR canonical slug lookup). */
const OFFER_BY_SLUG = new Map<string, { slug: string; poster: PosterAssetPreset }>();
for (const poster of PRODUCT_OFFER_POSTERS) {
  const slug = productSlugFromPosterHref(poster.href);
  if (!slug) continue;
  OFFER_BY_SLUG.set(slug, { slug, poster });
  const canonical = LEGACY_TO_CANONICAL_SLUG[slug];
  if (canonical) {
    OFFER_BY_SLUG.set(canonical.toLowerCase(), { slug, poster });
  }
}

export function offerPosterForProductSlug(slug: string | null | undefined): { slug: string; poster: PosterAssetPreset } | null {
  if (!slug) return null;
  return OFFER_BY_SLUG.get(slug.trim().toLowerCase()) ?? null;
}

export function offerPosterToSlide(poster: PosterAssetPreset, slug: string): HeroSlideConfig {
  return {
    id: `alg-${poster.id}`,
    active: true,
    href: productPath(slug),
    alt: poster.alt,
    overlayMode: "image-only",
    eyebrow: poster.eyebrow,
    headline: poster.headline,
    subtitle: poster.subtitle,
    ctaLabel: poster.ctaLabel,
    images: {
      desktop: poster.images.desktop,
      tablet: poster.images.tablet,
      mobile: poster.images.mobile
    }
  };
}

function couponAllowed(poster: PosterAssetPreset, activeCoupons: ReadonlySet<string> | null | undefined): boolean {
  const code = poster.requiresCoupon?.trim().toUpperCase();
  if (!code) return true;
  if (!activeCoupons) return DEFAULT_ACTIVE_COUPONS.has(code);
  return activeCoupons.has(code);
}

/** Orders `baseSlides` using a previously shuffled ID list (appending any newly added slides at the end). */
export function applySlideOrder(baseSlides: HeroSlideConfig[], orderIds: readonly string[]): HeroSlideConfig[] {
  if (orderIds.length === 0) return baseSlides;
  const byId = new Map(baseSlides.map((s) => [s.id, s]));
  const ordered: HeroSlideConfig[] = [];
  const used = new Set<string>();
  for (const id of orderIds) {
    const hit = byId.get(id);
    if (hit && !used.has(id)) {
      ordered.push(hit);
      used.add(id);
    }
  }
  for (const s of baseSlides) {
    if (!used.has(s.id)) ordered.push(s);
  }
  return ordered;
}

/**
 * Combines random startup shuffling of default brand banners with algorithm-based
 * per-product offer banners when the shopper has browsing/recommendation history.
 *
 * - No user history: returns the shuffled default banners as-is.
 * - With user history:
 *   - `slot === "hero"`: promotes top recently-viewed offer banner(s), then recommendations.
 *   - `slot === "mid"`: promotes distinct recommended / older-viewed offer banner(s) so
 *     Hero and Mid-Banner don't duplicate the same single product offer.
 * - Only verified offer banners whose required coupon is currently active and whose product
 *   is storefront-listed are eligible.
 */
export function selectBannerSlides({
  baseSlides,
  viewedProducts,
  recommendedProducts,
  activeCoupons = null,
  slot = "hero",
  maxPersonalized = slot === "hero" ? 3 : 4,
  baseOrderIds = null,
  rng = Math.random
}: {
  baseSlides: HeroSlideConfig[];
  viewedProducts: readonly Product[];
  recommendedProducts: readonly Product[];
  activeCoupons?: ReadonlySet<string> | null;
  slot?: BannerSlot;
  maxPersonalized?: number;
  baseOrderIds?: readonly string[] | null;
  rng?: () => number;
}): HeroSlideConfig[] {
  const orderedBase = baseOrderIds
    ? applySlideOrder(baseSlides, baseOrderIds)
    : shuffleSlides(baseSlides, rng);

  const hasUserData = viewedProducts.length > 0 || recommendedProducts.length > 0;
  if (!hasUserData || maxPersonalized <= 0) {
    return orderedBase;
  }

  // Hero prioritizes what the shopper just viewed; Mid-banner prioritizes fresh recommendations
  // plus older browsed items so the two carousels complement each other.
  const rankedProducts: Product[] =
    slot === "mid"
      ? [...recommendedProducts, ...viewedProducts.slice(2), ...viewedProducts.slice(0, 2)]
      : [...viewedProducts, ...recommendedProducts];

  const pickedOfferSlides: HeroSlideConfig[] = [];
  const usedSlugs = new Set<string>();
  const usedDesktops = new Set<string>();

  for (const product of rankedProducts) {
    if (pickedOfferSlides.length >= maxPersonalized) break;
    if (!isStorefrontListed(product)) continue;

    const match = offerPosterForProductSlug(product.slug);
    if (!match) continue;
    if (usedSlugs.has(match.slug)) continue;
    if (!couponAllowed(match.poster, activeCoupons)) continue;

    usedSlugs.add(match.slug);
    usedDesktops.add(match.poster.images.desktop);
    pickedOfferSlides.push(offerPosterToSlide(match.poster, match.slug));
  }

  if (pickedOfferSlides.length === 0) {
    return orderedBase;
  }

  // Avoid showing the exact same desktop offer asset twice if Admin already manually placed it in defaults.
  const remainingBase = orderedBase.filter((slide) => !usedDesktops.has(slide.images.desktop));
  return [...pickedOfferSlides, ...remainingBase];
}
