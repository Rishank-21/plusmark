import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { getProduct, isStorefrontListed, products, relatedProducts } from "../src/lib/catalog";
import { EMPTY_FILTERS, filterProducts, searchCatalog } from "../src/lib/filters";
import { buildHomeSelections } from "../src/lib/home-sections";
import { scoreClientRecommendations } from "../src/lib/recommendations";
import { buildShopCategoryItems } from "../src/lib/category-cards";
import { buildCollectionSeriesCards } from "../src/lib/collection-cards";
import { categories, seriesList } from "../src/lib/catalog";
import { computeComparisonModel } from "../src/lib/compare";

const ROOT = path.resolve(__dirname, "..");

describe("Hide unpriced products from browse while keeping direct Google URLs live", () => {
  it("excludes unpriced products from /shop, /search autocomplete, home shelves, category/collection cards, recommendations, and comparison peers", () => {
    const shopList = filterProducts(EMPTY_FILTERS);
    expect(shopList.length).toBeGreaterThan(0);
    expect(shopList.every(isStorefrontListed)).toBe(true);

    const suggestions = searchCatalog("bench", 10);
    expect(suggestions.filter((s) => s.kind === "product")).toHaveLength(0);

    const home = buildHomeSelections();
    expect(home.featured.every(isStorefrontListed)).toBe(true);
    expect(home.more.every(isStorefrontListed)).toBe(true);

    const catItems = buildShopCategoryItems(categories, products);
    expect(catItems.find((c) => c.id === "school-benches")?.productCount ?? 0).toBe(0);

    const allCatItems = buildShopCategoryItems(categories, products, { includeUnpriced: true });
    expect(allCatItems.find((c) => c.id === "school-benches")?.productCount ?? 0).toBeGreaterThan(0);
    expect(allCatItems.find((c) => c.id === "board-stands")?.productCount ?? 0).toBeGreaterThan(0);
    expect(allCatItems.filter((c) => c.productCount > 0).length).toBeGreaterThanOrEqual(12);

    const standsQuoteOnly = filterProducts({ ...EMPTY_FILTERS, categoryId: "board-stands" }, { includeUnpriced: true });
    expect(standsQuoteOnly.length).toBeGreaterThan(0);

    const colItems = buildCollectionSeriesCards(seriesList, products);
    expect(colItems.every((c) => c.productCount > 0)).toBe(true);

    const white = getProduct("metallic-premium-white-board")!;
    expect(relatedProducts(white, 8).every(isStorefrontListed)).toBe(true);

    const recs = scoreClientRecommendations({ viewedProducts: [white], allProducts: products, limit: 12 });
    expect(recs.every(isStorefrontListed)).toBe(true);

    const cmp = computeComparisonModel("cork-notice-board", undefined, { listedOnly: true });
    if (cmp) {
      expect(cmp.peers.every((peer) => isStorefrontListed(getProduct(peer.slug)!))).toBe(true);
    }
  });

  it("keeps unpriced products directly resolvable via getProduct(), statically exported, and listed in sitemap.xml", () => {
    const unpriced = getProduct("cork-notice-board");
    expect(unpriced).toBeDefined();
    expect(unpriced?.published).toBe(true);
    expect(isStorefrontListed(unpriced!)).toBe(false);

    const bench = getProduct("pds-sb-801");
    expect(bench).toBeDefined();
    expect(bench?.published).toBe(true);
    expect(isStorefrontListed(bench!)).toBe(false);

    const pdpSrc = fs.readFileSync(path.join(ROOT, "src/app/(storefront)/product/[slug]/page.tsx"), "utf8");
    expect(pdpSrc).toContain("return products.map((product) => ({ slug: canonicalProductSlug(product) }));");
    expect(pdpSrc).not.toContain("noindex");

    const sitemapSrc = fs.readFileSync(path.join(ROOT, "src/app/sitemap.ts"), "utf8");
    expect(sitemapSrc).toContain("...products.map((product) => {");
    expect(sitemapSrc).not.toContain("isStorefrontListed");
  });
});
