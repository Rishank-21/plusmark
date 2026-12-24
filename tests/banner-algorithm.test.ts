import { describe, expect, it } from "vitest";
import {
  offerPosterForProductSlug,
  selectBannerSlides,
  shuffleSlides
} from "../src/lib/banner-algorithm";
import { getProduct } from "../src/lib/catalog";
import { buildDefaultHeroConfig, buildDefaultMidBannerConfig } from "../src/lib/hero-content";
import { PLUSMARK_POSTER_LIBRARY } from "../src/lib/poster-library";
import { PRODUCT_OFFER_POSTERS } from "../src/lib/product-offer-posters";
import { productPath } from "../src/lib/product-urls";
import type { Product } from "../src/types";

function seededRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

function mustProduct(slug: string): Product {
  const p = getProduct(slug);
  if (!p) throw new Error(`Missing test product: ${slug}`);
  return p;
}

describe("Banner Startup Shuffle & Personalized Product-Offer Algorithm", () => {
  it("registers all 25 verified product offer banners in poster library without unverified drafts", () => {
    expect(PRODUCT_OFFER_POSTERS).toHaveLength(25);
    expect(offerPosterForProductSlug("metallic-premium-white-board")).not.toBeNull();
    // Canonical SEO slug also resolves cleanly to the same verified artwork
    expect(offerPosterForProductSlug("white-board-2x3-to-8x4-ft-metallic-premium")?.slug).toBe(
      "metallic-premium-white-board"
    );
    // 3 excluded illustration-only drafts from zip README must stay absent
    expect(offerPosterForProductSlug("deluxe-standard-ceramic-board")).toBeNull();
    expect(offerPosterForProductSlug("deluxe-standard-ceramic-chalk-board")).toBeNull();
    expect(offerPosterForProductSlug("deluxe-standard-magnetic-chalk-board")).toBeNull();

    const libIds = new Set(PLUSMARK_POSTER_LIBRARY.map((p) => p.id));
    for (const poster of PRODUCT_OFFER_POSTERS) {
      expect(libIds.has(poster.id)).toBe(true);
    }
  });

  it("shuffles default banners without mutating input and varies startup slide across seeds", () => {
    const base = buildDefaultHeroConfig().slides;
    const origIds = base.map((s) => s.id);
    const shuffled = shuffleSlides(base, seededRng(42));

    expect(base.map((s) => s.id)).toEqual(origIds);
    expect(shuffled).toHaveLength(base.length);
    expect(new Set(shuffled.map((s) => s.id))).toEqual(new Set(origIds));

    const firstSlides = new Set(
      [1, 7, 13, 42, 99, 256, 777].map((seed) => selectBannerSlides({
        baseSlides: base,
        viewedProducts: [],
        recommendedProducts: [],
        slot: "hero",
        rng: seededRng(seed)
      })[0].id)
    );
    expect(firstSlides.size).toBeGreaterThan(2);
  });

  it("shows ONLY shuffled default banners when there is no user data", () => {
    const base = buildDefaultHeroConfig().slides;
    const out = selectBannerSlides({
      baseSlides: base,
      viewedProducts: [],
      recommendedProducts: [],
      slot: "hero",
      rng: seededRng(99)
    });
    expect(out.every((s) => !s.id.startsWith("alg-"))).toBe(true);
    expect(out).toHaveLength(base.length);
  });

  it("promotes exact viewed product-offer banners with canonical Board-Type-first URLs when user data exists", () => {
    const base = buildDefaultHeroConfig().slides;
    const viewed = [
      mustProduct("metallic-premium-white-board"),
      mustProduct("metallic-premium-chalk-board")
    ];
    const recs = [mustProduct("metallic-premium-notice-board")];

    const out = selectBannerSlides({
      baseSlides: base,
      viewedProducts: viewed,
      recommendedProducts: recs,
      activeCoupons: new Set(["BOARD10", "FLAT100"]),
      slot: "hero",
      maxPersonalized: 3,
      rng: seededRng(5)
    });

    expect(out[0].id).toBe("alg-product-offer-metallic-premium-white-board");
    expect(out[0].href).toBe(productPath("metallic-premium-white-board"));
    expect(out[1].id).toBe("alg-product-offer-metallic-premium-chalk-board");
    expect(out[2].id).toBe("alg-product-offer-metallic-premium-notice-board");
    expect(out.slice(3).length).toBe(base.length);
  });

  it("prioritizes distinct recommendations for the mid-page banner so hero & mid don't mirror each other", () => {
    const base = buildDefaultMidBannerConfig().slides.filter((s) => s.active);
    const viewed = [mustProduct("metallic-premium-white-board")];
    const recs = [
      mustProduct("eco-premium-notice-board"),
      mustProduct("deluxe-standard-chalk-board")
    ];

    const out = selectBannerSlides({
      baseSlides: base,
      viewedProducts: viewed,
      recommendedProducts: recs,
      activeCoupons: new Set(["BOARD10", "FLAT100"]),
      slot: "mid",
      maxPersonalized: 2,
      rng: seededRng(11)
    });

    expect(out[0].id).toBe("alg-product-offer-eco-premium-notice-board");
    expect(out[1].id).toBe("alg-product-offer-deluxe-standard-chalk-board");
  });

  it("filters out product offer banners whose required coupon is paused", () => {
    const base = buildDefaultHeroConfig().slides;
    const viewed = [
      mustProduct("metallic-premium-white-board"), // requires BOARD10
      mustProduct("metallic-premium-chalk-board")  // requires FLAT100
    ];

    const out = selectBannerSlides({
      baseSlides: base,
      viewedProducts: viewed,
      recommendedProducts: [],
      activeCoupons: new Set(["FLAT100"]), // BOARD10 disabled
      slot: "hero",
      maxPersonalized: 3,
      rng: seededRng(3)
    });

    expect(out[0].id).toBe("alg-product-offer-metallic-premium-chalk-board");
    expect(out.some((s) => s.id === "alg-product-offer-metallic-premium-white-board")).toBe(false);
  });
});
