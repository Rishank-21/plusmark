import { describe, expect, it } from "vitest";
import { describeShippingMode, isSameShippingConfig, syncPoliciesForShipping } from "@/lib/shipping-sync";
import { buildDefaultPoliciesMap } from "@/lib/storefront-policies";
import { merchantRowsToXml, type MerchantFeedRow } from "@/lib/seo-meta";

describe("shipping sync", () => {
  it("describes free, threshold, and flat shipping modes cleanly", () => {
    const free = describeShippingMode({ shippingFlatInr: 0, freeShippingOverInr: 0 });
    expect(free.mode).toBe("free");
    expect(free.tickerLabel).toBe("Free Delivery across India");
    expect(free.merchantShippingPrice(389)).toBe("0.00 INR");

    const thresh = describeShippingMode({ shippingFlatInr: 60, freeShippingOverInr: 999 });
    expect(thresh.mode).toBe("threshold");
    expect(thresh.tickerLabel).toContain("₹999");
    expect(thresh.merchantShippingPrice(389)).toBe("60.00 INR");
    expect(thresh.merchantShippingPrice(999)).toBe("0.00 INR");

    const flat = describeShippingMode({ shippingFlatInr: 60, freeShippingOverInr: null });
    expect(flat.mode).toBe("flat");
    expect(flat.tickerLabel).not.toMatch(/free delivery/i);
    expect(flat.merchantShippingPrice(2500)).toBe("60.00 INR");

    expect(isSameShippingConfig({ shippingFlatInr: 0, freeShippingOverInr: 0 }, { shippingFlatInr: 60, freeShippingOverInr: 999 })).toBe(false);
    expect(isSameShippingConfig({ shippingFlatInr: 0, freeShippingOverInr: 0 }, { shippingFlatInr: 0, freeShippingOverInr: 0 })).toBe(true);
  });

  it("syncs shipping policy text and timestamp when mode changes without dropping other sections", () => {
    const defaults = buildDefaultPoliciesMap();
    const paid = syncPoliciesForShipping(defaults, { shippingFlatInr: 60, freeShippingOverInr: 999 }, "2026-12-26T00:00:00.000Z");
    expect(paid.shipping.updatedAt).toBe("2026-12-26T00:00:00.000Z");
    expect(paid.shipping.summary).toContain("₹60");
    expect(paid.shipping.summary).toContain("₹999");
    expect(paid.shipping.sections.length).toBe(defaults.shipping.sections.length);

    const backToFree = syncPoliciesForShipping(paid, { shippingFlatInr: 0, freeShippingOverInr: 0 }, "2026-12-27T00:00:00.000Z");
    expect(backToFree.shipping.summary).toMatch(/free delivery/i);
    expect(backToFree.shipping.summary).not.toContain("₹60");
    expect(backToFree.shipping.updatedAt).toBe("2026-12-27T00:00:00.000Z");
  });

  it("emits <g:shipping> inside merchant feed XML when shipping_price is set", () => {
    const row: MerchantFeedRow = {
      id: "SKU-1",
      item_group_id: "board-1",
      title: "Test Board",
      description: "Test board description",
      link: "https://plusmarkretail.com/product/board-1",
      image_link: "https://plusmarkretail.com/images/a.webp",
      additional_image_link: "",
      availability: "in_stock",
      price: "499.00 INR",
      sale_price: "",
      brand: "Plusmark",
      mpn: "SKU-1",
      gtin: "",
      identifier_exists: "yes",
      condition: "new",
      google_product_category: "Office Supplies",
      product_type: "White Boards",
      size: "2 x 3 ft",
      color: "White",
      shipping_weight: "2.00 kg",
      shipping_price: "0.00 INR"
    };
    const xml = merchantRowsToXml([row]);
    expect(xml).toContain("<g:shipping><g:country>IN</g:country><g:price>0.00 INR</g:price></g:shipping>");
  });
});
