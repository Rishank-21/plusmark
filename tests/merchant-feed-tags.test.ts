import { describe, expect, it } from "vitest";
import { categories, products, seriesList } from "@/lib/catalog";
import {
  buildMerchantRowsFromCatalog,
  inferGoogleProductCategory,
  merchantRowsToXml
} from "@/lib/seo-meta";

describe("merchant feed attributes and categories", () => {
  it("maps products to accurate Google product categories without overusing Easels", () => {
    expect(inferGoogleProductCategory("double-sided-boards", "Eco Premium Both Side Board")).toContain("Dry-Erase Boards");
    expect(inferGoogleProductCategory("board-accessories", "Key Hanger Board")).toContain("Storage & Organization");
    expect(inferGoogleProductCategory("board-accessories", "Letter Box")).toContain("Filing & Organization");
    expect(inferGoogleProductCategory("board-accessories", "First Aid Box")).toContain("First Aid");
    expect(inferGoogleProductCategory("chalk-boards", "Green Chalk Board")).toContain("Chalkboards");
    expect(inferGoogleProductCategory("notice-boards", "Velvet Notice Board")).toContain("Bulletin Boards");
    expect(inferGoogleProductCategory("board-stands", "Telescopic Stand")).toContain("Easels");
  });

  it("emits rich Merchant XML tags, labels, highlights, details, and avoids preorder without date", () => {
    const rows = buildMerchantRowsFromCatalog(
      products,
      new Map(categories.map((c) => [c.id, c.name])),
      new Map(seriesList.map((s) => [s.id, s.name])),
      "https://plusmarkretail.com",
      { shippingFlatInr: 0, freeShippingOverInr: 0 }
    );
    expect(rows.length).toBeGreaterThan(0);
    expect(rows.some((r) => r.availability === "preorder")).toBe(false);
    expect(rows.every((r) => Boolean(r.color && r.material && r.custom_label_0 && r.custom_label_1 && r.custom_label_2 && r.custom_label_3 && r.custom_label_4))).toBe(true);
    expect(rows.every((r) => (r.product_highlights?.length ?? 0) >= 2 && (r.product_details?.length ?? 0) >= 2)).toBe(true);

    const xml = merchantRowsToXml(rows.slice(0, 2));
    expect(xml).toContain("<g:material>");
    expect(xml).toContain("<g:product_highlight>");
    expect(xml).toContain("<g:product_detail>");
    expect(xml).toContain("<g:custom_label_0>");
    expect(xml).toContain("<g:custom_label_4>");
    expect(xml).toContain("<g:return_policy_label>7_day_replacement</g:return_policy_label>");
    expect(xml).toContain("<g:shipping><g:country>IN</g:country><g:price>0.00 INR</g:price></g:shipping>");
  });
});
