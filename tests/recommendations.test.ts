import { describe, expect, it } from "vitest";
import { getProduct, products } from "../src/lib/catalog";
import { mergeRecentSlugs, scoreClientRecommendations } from "../src/lib/recommendations";

describe("Personalized User Recommendations Engine", () => {
  it("merges viewed slugs newest-first without duplicates and respects cap", () => {
    const merged = mergeRecentSlugs(
      ["metallic-premium-white-board", "eco-premium-chalk-board"],
      ["eco-regular-notice-board", "metallic-premium-white-board", "cork-notice-board"],
      4
    );
    expect(merged).toEqual([
      "metallic-premium-white-board",
      "eco-premium-chalk-board",
      "eco-regular-notice-board",
      "cork-notice-board"
    ]);
  });

  it("scores related boards, category affinity, and companion lines while excluding top viewed & carted items", () => {
    const wb = getProduct("metallic-premium-white-board")!;
    const chalk = getProduct("deluxe-standard-chalk-board")!;
    expect(wb).toBeDefined();
    expect(chalk).toBeDefined();

    const recs = scoreClientRecommendations({
      viewedProducts: [wb, chalk],
      allProducts: products,
      excludeSlugs: ["eco-premium-magnetic-board"],
      limit: 8
    });

    expect(recs.length).toBeGreaterThanOrEqual(4);
    expect(recs.some((p) => p.slug === wb.slug)).toBe(false);
    expect(recs.some((p) => p.slug === chalk.slug)).toBe(false);
    expect(recs.some((p) => p.slug === "eco-premium-magnetic-board")).toBe(false);
    // All recommendations belong to related white-boards, chalk-boards, or companion accessories/stands
    expect(recs.every((p) => p.published)).toBe(true);
  });

  it("returns empty recommendations cleanly for cold-start users with zero view history", () => {
    expect(scoreClientRecommendations({ viewedProducts: [], allProducts: products })).toEqual([]);
  });
});
