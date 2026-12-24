import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { getProduct } from "../src/lib/catalog";
import { buildProductDetailContent } from "../src/lib/product-details";

const ROOT = path.resolve(__dirname, "..");

describe("December 2026 Board Rates & Inside Material update", () => {
  const migrationSql = fs.readFileSync(
    path.join(ROOT, "supabase/migrations/20270101000036_update_board_rates_and_core.sql"),
    "utf8"
  );

  it("sets rounded GST-inclusive (18%) rates, clears compareAtInr, and records exact sheet inside materials", () => {
    const spotChecks: Array<[string, string, number, string | undefined]> = [
      ["metallic-premium-white-board", "2 x 3 ft", 1458, "Particle Board"],
      ["metallic-premium-white-board", "8 x 4 ft", 6407, "Particle Board"],
      ["metallic-premium-magnetic-board", "2 x 3 ft", 1856, "Softboard"],
      ["metallic-premium-ceramic-board", "8 x 4 ft", 14210, "Softboard"],
      ["metallic-premium-chalk-board", "3 x 4 ft", 2761, "Particle Board"],
      ["metallic-premium-notice-board", "6 x 4 ft", 5089, "Softboard"],
      ["eco-premium-white-board", "1 x 1 ft", 401, "Particle Board"],
      ["eco-premium-chalk-board", "1.5 x 3 ft", 1122, "Particle Board"], // Fixed Row 133 blank TP -> TP=300 + 18% GST rounded
      ["eco-premium-magnetic-chalk-board", "6 x 4 ft", 6157, "Softboard"],
      ["eco-premium-magnetic-chalk-board", "8 x 4 ft", 8203, undefined], // Row 154 blank material kept strictly as written
      ["eco-premium-both-side-board", "4 x 4 ft", 3363, "Particle Board"], // Swapped Rows 165/166 (2050 + 800) * 1.18
      ["eco-premium-both-side-board", "5 x 4 ft", 4105, "Particle Board"], // Swapped Rows 165/166 (2479 + 1000) * 1.18 rounded
      ["eco-premium-notice-board", "8 x 4 ft", 6371, "Softboard"],
      ["deluxe-standard-white-board", "3 x 4 ft", 2426, "Particle Board"],
      ["deluxe-standard-ceramic-chalk-board", "8 x 4 ft", 12997, "Particle Board"],
      ["deluxe-45mm-adc-notice-board-double-door", "6 x 4 ft", 11328, "Softboard"],
      ["eco-regular-white-board", "1 x 1 ft", 389, "Particle Board"],
      ["eco-regular-notice-board", "2 x 2 ft", 927, "Softboard"],
      ["eco-adc-notice-board-single-door", "2 x 3 ft", 2183, "Softboard"]
    ];

    for (const [slug, sizeLabel, expectedPrice, expectedCore] of spotChecks) {
      const p = getProduct(slug);
      expect(p, `${slug} should be published`).toBeDefined();
      expect(p?.gstRatePercent, `${slug} gst_rate`).toBe(18);
      const v = p?.variants.find((x) => x.size.label === sizeLabel && (x.packQty ?? 1) === 1);
      expect(v, `${slug} variant ${sizeLabel}`).toBeDefined();
      expect(v?.priceInr).toBe(expectedPrice);
      expect(v?.priceMode).toBe("fixed");
      expect(v?.compareAtInr).toBeNull();
      expect(v?.coreType).toBe(expectedCore);
    }
  });

  it("keeps extra sizes missing from the sheet as Price on request", () => {
    const extras: Array<[string, string]> = [
      ["deluxe-45mm-adc-notice-board-double-door", "8 x 4 ft"],
      ["deluxe-45mm-adc-notice-board-single-door", "8 x 4 ft"],
      ["eco-regular-notice-board", "1 x 1 ft"],
      ["eco-adc-notice-board-single-door", "1 x 1 ft"],
      ["eco-adc-notice-board-single-door", "2 x 2 ft"],
      ["eco-adc-notice-board-single-door", "8 x 4 ft"]
    ];
    for (const [slug, sizeLabel] of extras) {
      const v = getProduct(slug)?.variants.find((x) => x.size.label === sizeLabel);
      expect(v?.priceInr).toBeNull();
      expect(v?.priceMode).toBe("on_request");
      expect(v?.compareAtInr).toBeNull();
    }
  });

  it("deduplicates Inside material spec row on product detail pages", () => {
    const p = getProduct("metallic-premium-white-board")!;
    const v = p.variants[0];
    const details = buildProductDetailContent(p, v);
    const matRows = details.specs.filter((s) => /inside material|core construction/i.test(s.term));
    expect(matRows).toEqual([{ term: "Inside material", detail: "Particle Board" }]);
  });

  it("generates an idempotent Supabase migration with all 217 variant updates and gst_rate = 18", () => {
    expect(migrationSql).toContain("update public.store_settings set price_includes_gst = true");
    expect(migrationSql).toContain("gst_rate = 18");
    expect(migrationSql).toContain("deluxe-standard-ceramic-chalk-board");
    const priceRows = migrationSql.match(/^\s+\('[a-z0-9-]+--[a-z0-9-]+', [0-9]+::numeric\(12,2\)\),?$/gm) ?? [];
    expect(priceRows).toHaveLength(217);
  });
});
