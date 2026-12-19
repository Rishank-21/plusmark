import { describe, expect, it } from "vitest";
import { categories, getCategory, getProduct, getSeries, products, seriesList } from "../src/lib/catalog";
import { EMPTY_FILTERS, filterProducts } from "../src/lib/filters";
import {
  buildBuyerFirstMerchantTitle,
  buildBuyerFirstSeoTitle,
  buildLegacyProductRedirectsText,
  canonicalProductSlug,
  productPath
} from "../src/lib/product-urls";
import { faqJsonLd, pageMetadata } from "../src/lib/seo";
import { buildMerchantRowsFromCatalog } from "../src/lib/seo-meta";
import { CITY_SUPPLY_HUBS, INDIA_ZONES } from "../src/lib/seo-cities";
import {
  BOARD_MANUFACTURER_TYPES,
  buildManufacturerCityCopy,
  summarizeTypeCatalog
} from "../src/lib/seo-manufacturers";
import { COLOR_VARIANT_HUBS, slugForColourName } from "../src/lib/seo-colors";
import { SEO_GUIDES } from "../src/lib/seo-guides";
import { buildProductKeywordPack } from "../src/lib/seo-keywords";
import {
  buildArticleJsonLd,
  buildGlobalStorefrontGraphJsonLd,
  buildItemListJsonLd,
  buildProductRichJsonLd,
  buildProductVideoJsonLd
} from "../src/lib/seo-schema";
import { findMatchingSizeVariant, normalizeSizeSlugFromLabel, SIZE_VARIANT_HUBS } from "../src/lib/seo-sizes";
import { USE_CASE_HUBS } from "../src/lib/seo-use-cases";

describe("Programmatic SEO — 100+ Keywords, Schema, Hubs & Guides", () => {
  it("generates at least 100 unique non-spam search keywords for EVERY catalog product", () => {
    expect(products.length).toBeGreaterThanOrEqual(60);

    const catById = new Map(categories.map((c) => [c.id, c.name]));
    const serById = new Map(seriesList.map((s) => [s.id, s.name]));

    for (const p of products) {
      const pack = buildProductKeywordPack(p, catById.get(p.categoryId), p.seriesId ? serById.get(p.seriesId) : null);
      expect(pack.keywords.length, `${p.slug} must have >= 100 keywords`).toBeGreaterThanOrEqual(100);
      expect(pack.keywords.some((k) => k.startsWith("frame:") || k.startsWith("frame-links:"))).toBe(false);
      expect(pack.genericAliases.length).toBeGreaterThanOrEqual(4);
      expect(pack.faqs.length).toBeGreaterThanOrEqual(4);
      expect(pack.recommendedHubs.length).toBeGreaterThanOrEqual(1);
    }
  });

  it("bridges internal series names like Metallic Premium White Board to everyday buyer queries", () => {
    const mp = getProduct("metallic-premium-white-board");
    expect(mp).toBeDefined();
    if (!mp) return;

    const pack = buildProductKeywordPack(mp, getCategory(mp.categoryId)?.name, getSeries(mp.seriesId)?.name);
    expect(pack.keywords).toContain("whiteboard");
    expect(pack.keywords).toContain("whiteboard for kids");
    expect(pack.keywords).toContain("whiteboard for school classroom");
    expect(pack.keywords).toContain("whiteboard in ahmedabad");
    expect(pack.keywords).toContain("whiteboard in vadodara");

    // Storefront search matches generic terms cleanly without series name
    const kidsHits = filterProducts({ ...EMPTY_FILTERS, query: "whiteboard for kids" });
    expect(kidsHits.some((hit) => hit.slug === "metallic-premium-white-board")).toBe(true);
  });

  it("produces Google-approved JSON-LD schemas (Organization/LocalBusiness, ProductGroup, Shipping, ReturnPolicy, FAQPage, Article)", () => {
    const graph = buildGlobalStorefrontGraphJsonLd();
    expect(graph["@graph"]).toHaveLength(2);
    expect(graph["@graph"][0]["@type"]).toContain("Organization");
    expect(graph["@graph"][0]["@type"]).toContain("LocalBusiness");
    expect(graph["@graph"][0].logo.url).toContain("/images/plusmark/brand/plusmark-retail.png");
    expect(graph["@graph"][0].address.addressLocality).toBe("Ahmedabad");
    expect(graph["@graph"][0].hasMerchantReturnPolicy.applicableCountry).toBe("IN");
    expect(graph["@graph"][1]["@type"]).toBe("WebSite");
    expect(graph["@graph"][1].name).toBe("Plusmark");
    expect(graph["@graph"][1].alternateName).toContain("Plusmark Retail");
    expect(graph["@graph"][1].alternateName).toContain("plusmarkretail.com");
    expect(graph["@graph"][1].potentialAction["@type"]).toBe("SearchAction");

    const mp = getProduct("metallic-premium-white-board")!;
    const pack = buildProductKeywordPack(mp, getCategory(mp.categoryId)?.name, getSeries(mp.seriesId)?.name);
    const rich = buildProductRichJsonLd({ product: mp, category: getCategory(mp.categoryId), keywordPack: pack });

    expect(rich).not.toBeNull();
    expect(rich?.["@type"]).toBe("ProductGroup");
    expect(Boolean(rich && "hasVariant" in rich && Array.isArray(rich.hasVariant))).toBe(true);
    if (rich && "hasVariant" in rich && Array.isArray(rich.hasVariant)) {
      expect(rich.hasVariant.length).toBeGreaterThan(1);
      const v0 = rich.hasVariant[0];
      expect(v0.offers["@type"]).toBe("Offer");
      expect(v0.offers.priceCurrency).toBe("INR");
      expect(v0.offers.validFrom).toMatch(/^\d{4}-01-01T00:00:00\+05:30$/);
      expect(v0.offers.priceValidUntil).toMatch(/^\d{4}-12-31T23:59:59\+05:30$/);
      expect(v0.offers.shippingDetails["@type"]).toBe("OfferShippingDetails");
      expect(v0.offers.shippingDetails.shippingDestination.addressCountry).toBe("IN");
      expect(v0.offers.hasMerchantReturnPolicy["@type"]).toBe("MerchantReturnPolicy");
      expect(v0.offers.hasMerchantReturnPolicy.applicableCountry).toBe("IN");
    }

    // Quote-only / unpriced items with 0 reviews return null (never emit invalid bare Product)
    const quoteOnly = { ...mp, enquiryOnly: true };
    expect(buildProductRichJsonLd({ product: quoteOnly, category: getCategory(mp.categoryId), keywordPack: pack })).toBeNull();

    // Verified reviews unlock valid Product schema even for quote-only items
    const reviewedQuote = buildProductRichJsonLd({
      product: quoteOnly,
      category: getCategory(mp.categoryId),
      keywordPack: pack,
      reviews: [{ authorName: "Aarav Patel", rating: 5, title: "Great board", body: "Smooth wipe." }]
    });
    expect(reviewedQuote?.["@type"]).toBe("Product");
    expect("aggregateRating" in (reviewedQuote ?? {})).toBe(true);

    const faqSchema = faqJsonLd(pack.faqs);
    expect(faqSchema["@type"]).toBe("FAQPage");
    expect(faqSchema.mainEntity.length).toBe(pack.faqs.length);

    const g0 = SEO_GUIDES[0];
    const art = buildArticleJsonLd({
      title: g0.title,
      description: g0.seoDescription,
      path: `/guides/${g0.slug}`,
      publishedAt: g0.publishedAt,
      keywords: g0.keywords
    });
    expect(art["@type"]).toBe("Article");
    expect(Array.isArray(art.image)).toBe(true);
    expect(art.image[0]).toContain("/images/plusmark/hero/hero-whiteboards-price-desktop.jpg");

    const listSchema = buildItemListJsonLd({
      name: "Whiteboard for Kids",
      path: "/for/whiteboard-for-kids",
      products: products.slice(0, 5)
    });
    expect(listSchema["@type"]).toBe("ItemList");
    expect(listSchema.itemListElement).toHaveLength(5);
  });

  it("ensures unique slugs and real matching products across Use-Case, City, and Guide hubs", () => {
    expect(USE_CASE_HUBS.length).toBeGreaterThanOrEqual(18);
    expect(new Set(USE_CASE_HUBS.map((h) => h.slug)).size).toBe(USE_CASE_HUBS.length);
    for (const hub of USE_CASE_HUBS) {
      const matched = products.filter((p) => p.published && hub.matchProduct(p));
      expect(matched.length, `Hub ${hub.slug} must match real products`).toBeGreaterThan(0);
      expect(hub.faqs.length).toBeGreaterThanOrEqual(1);
    }

    expect(SIZE_VARIANT_HUBS.length).toBe(13);
    expect(new Set(SIZE_VARIANT_HUBS.map((s) => s.slug)).size).toBe(13);
    for (const sz of SIZE_VARIANT_HUBS) {
      const matchedVars = products.filter((p) => p.published && findMatchingSizeVariant(p, sz));
      expect(matchedVars.length, `Size ${sz.slug} must match real product variants`).toBeGreaterThan(0);
      expect(normalizeSizeSlugFromLabel(`${sz.label} / Single`)).toBe(sz.slug);
    }

    expect(COLOR_VARIANT_HUBS.length).toBe(6);
    expect(new Set(COLOR_VARIANT_HUBS.map((c) => c.slug)).size).toBe(6);
    for (const col of COLOR_VARIANT_HUBS) {
      const matchedCols = products.filter((p) => p.published && col.matchesProduct(p));
      expect(matchedCols.length, `Colour ${col.slug} must match real products`).toBeGreaterThan(0);
      expect(col.hex).toMatch(/^#[0-9A-Fa-f]{6}$/);
    }
    expect(slugForColourName("Royal Blue")).toBe("blue");
    expect(slugForColourName("Maroon")).toBe("maroon");

    expect(CITY_SUPPLY_HUBS.length).toBeGreaterThanOrEqual(80);
    expect(new Set(CITY_SUPPLY_HUBS.map((c) => c.slug)).size).toBe(CITY_SUPPLY_HUBS.length);
    for (const zone of INDIA_ZONES) {
      expect(CITY_SUPPLY_HUBS.some((c) => c.zone === zone), `Zone ${zone} must have cities`).toBe(true);
    }
    for (const city of CITY_SUPPLY_HUBS) {
      expect(city.faqs.length).toBeGreaterThanOrEqual(3);
      expect(city.seoDescription.length).toBeGreaterThan(60);
    }

    expect(BOARD_MANUFACTURER_TYPES.length).toBe(14);
    expect(new Set(BOARD_MANUFACTURER_TYPES.map((t) => t.slug)).size).toBe(14);
    for (const mType of BOARD_MANUFACTURER_TYPES) {
      const matched = products.filter((p) => p.published && mType.matchesProduct(p));
      expect(matched.length, `Manufacturer type ${mType.slug} must match real products`).toBeGreaterThan(0);
      const stats = summarizeTypeCatalog(matched);
      const ahmedabadCopy = buildManufacturerCityCopy(mType, CITY_SUPPLY_HUBS[0], stats);
      const mumbaiCopy = buildManufacturerCityCopy(mType, CITY_SUPPLY_HUBS.find((c) => c.slug === "mumbai")!, stats);
      expect(ahmedabadCopy.faqs.length).toBe(4);
      expect(ahmedabadCopy.seoTitle).not.toBe(mumbaiCopy.seoTitle);
      expect(ahmedabadCopy.billingSummary).toContain("CGST + SGST");
      expect(mumbaiCopy.billingSummary).toContain("IGST");
    }

    expect(SEO_GUIDES.length).toBeGreaterThanOrEqual(14);
    expect(new Set(SEO_GUIDES.map((g) => g.slug)).size).toBe(SEO_GUIDES.length);
    for (const guide of SEO_GUIDES) {
      expect(guide.sections.length).toBeGreaterThanOrEqual(1);
      expect(guide.faqs.length).toBeGreaterThanOrEqual(1);
      expect(guide.relatedProductSlugs.every((slug) => Boolean(getProduct(slug)))).toBe(true);
    }
  });

  it("enforces buyer-first product URLs, non-duplicated Plusmark titles, Merchant titles, and 301 redirects", () => {
    const canonicalSlugs = products.map((p) => canonicalProductSlug(p));
    expect(new Set(canonicalSlugs).size).toBe(products.length);

    expect(canonicalProductSlug("metallic-premium-ceramic-board")).toBe("ceramic-whiteboard-2x3-to-8x4-ft-metallic-premium");
    expect(canonicalProductSlug("eco-premium-magnetic-board")).toBe("magnetic-whiteboard-1x1-to-8x4-ft-eco-premium");
    expect(canonicalProductSlug("pds-sb-801")).toBe("school-classroom-desk-bench-pds-sb-801");
    expect(canonicalProductSlug("pds-500")).toBe("board-display-stand-pds-500");

    // Both legacy and canonical slugs resolve to the exact product
    const ceramicByLegacy = getProduct("metallic-premium-ceramic-board");
    const ceramicByCanonical = getProduct("ceramic-whiteboard-2x3-to-8x4-ft-metallic-premium");
    expect(ceramicByLegacy?.slug).toBe("metallic-premium-ceramic-board");
    expect(ceramicByCanonical?.slug).toBe("metallic-premium-ceramic-board");

    // Titles put Board Type -> Size -> Frame first without double Plusmark branding
    const seoTitle = buildBuyerFirstSeoTitle({
      slug: "metallic-premium-ceramic-board",
      name: "Metallic Premium Ceramic Board",
      seriesName: "Metallic Premium",
      sizes: ["2 x 3 ft", "8 x 4 ft"],
      existingSeoTitle: "Metallic Premium Ceramic Board (2 x 3 ft to 8 x 4 ft) | Plusmark"
    });
    expect(seoTitle).toMatch(/^Ceramic White Board \(2×3–8×4 ft\) — Metallic Premium \| Plusmark$/);

    const meta = pageMetadata({
      title: seoTitle,
      description: "Test",
      path: productPath("metallic-premium-ceramic-board")
    });
    expect(meta.title).toEqual({ absolute: seoTitle });
    expect(meta.alternates?.canonical).toBe("https://plusmarkretail.com/product/ceramic-whiteboard-2x3-to-8x4-ft-metallic-premium");

    // Merchant feed puts board type + size first and points to canonical URL
    const feedTitle = buildBuyerFirstMerchantTitle({
      slug: "eco-premium-chalk-board",
      name: "Eco Premium Chalk Board",
      seriesName: "Eco Premium",
      sizeLabel: "1 x 1 ft"
    });
    expect(feedTitle).toBe("Green Chalk Board - 1 x 1 ft (Eco Premium Frame)");

    const feedRows = buildMerchantRowsFromCatalog(
      products,
      new Map(categories.map((c) => [c.id, c.name])),
      new Map(seriesList.map((s) => [s.id, s.name])),
      "https://plusmarkretail.com"
    );
    expect(feedRows.length).toBeGreaterThan(0);
    expect(feedRows.some((r) => r.link.includes("/product/ceramic-whiteboard-2x3-to-8x4-ft-metallic-premium"))).toBe(true);
    expect(feedRows.some((r) => /^(Metallic|Eco|Deluxe) /.test(r.title))).toBe(false);

    const redirects = buildLegacyProductRedirectsText();
    expect(redirects).toContain(
      "/collections/ceramic-boards /shop/white-boards/white-boards-ceramic 301"
    );
    expect(redirects).toContain(
      "/product/metallic-premium-ceramic-board /product/ceramic-whiteboard-2x3-to-8x4-ft-metallic-premium 301"
    );

    const vidProduct = getProduct("metallic-premium-white-board")!;
    const videoLd = buildProductVideoJsonLd({ product: vidProduct, seriesName: "Metallic Premium" });
    expect(videoLd?.["@type"]).toBe("VideoObject");
    expect(videoLd?.contentUrl).toContain("res.cloudinary.com");
    expect(videoLd?.thumbnailUrl[0]).toContain("res.cloudinary.com");
    expect(buildProductVideoJsonLd({ product: { ...vidProduct, videoId: undefined } })).toBeNull();
  });
});
