import { B2B_SITE_URL, DEMO_PRICING_ENABLED, SITE_URL } from "@/lib/config";
import { brand } from "@/lib/catalog";
import { imageUrl, isCloudinaryPublicId, videoPoster, videoUrl } from "@/lib/media";
import { GOOGLE_REVIEW_URL } from "@/lib/reviews";
import { absoluteUrl } from "@/lib/seo";
import { buyerFirstBoardName, productPath } from "@/lib/product-urls";
import type { ProductSeoKeywordPack } from "@/lib/seo-keywords";
import type { Category, Product, Variant } from "@/types";

export interface SeoProductReview {
  authorName: string;
  rating: number;
  title?: string;
  body?: string;
  createdAt?: string;
}

function offerValidityWindow(): { validFrom: string; priceValidUntil: string } {
  const year = new Date().getFullYear();
  return {
    validFrom: `${year}-01-01T00:00:00+05:30`,
    priceValidUntil: `${year + 1}-12-31T23:59:59+05:30`
  };
}

function buildMerchantReturnPolicy() {
  return {
    "@type": "MerchantReturnPolicy",
    applicableCountry: "IN",
    returnPolicyCategory: "https://schema.org/MerchantReturnFiniteReturnWindow",
    merchantReturnDays: 7,
    returnMethod: "https://schema.org/ReturnByMail",
    returnFees: "https://schema.org/FreeReturn"
  };
}

function buildShippingDetails(priceInr: number) {
  return {
    "@type": "OfferShippingDetails",
    shippingRate: {
      "@type": "MonetaryAmount",
      value: priceInr >= 999 ? 0 : 150,
      currency: "INR"
    },
    shippingDestination: {
      "@type": "DefinedRegion",
      addressCountry: "IN"
    },
    deliveryTime: {
      "@type": "ShippingDeliveryTime",
      handlingTime: {
        "@type": "QuantitativeValue",
        minValue: 1,
        maxValue: 2,
        unitCode: "DAY"
      },
      transitTime: {
        "@type": "QuantitativeValue",
        minValue: 2,
        maxValue: 7,
        unitCode: "DAY"
      }
    }
  };
}

/**
 * Global Organization + LocalBusiness + WebSite (@graph) structured data
 * emitted cleanly across the storefront so every Product, Guide, and City hub
 * links to a single authoritative @id for Plusmark Display System.
 */
export function buildGlobalStorefrontGraphJsonLd() {
  const base = SITE_URL.replace(/\/$/, "");
  const orgId = `${base}/#organization`;
  const siteId = `${base}/#website`;
  const addr = brand.address;

  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": ["Organization", "LocalBusiness"],
        "@id": orgId,
        name: "Plusmark Display System",
        alternateName: ["Plusmark", "Plusmark Retail", "Plusmark Brands", "Plusmark Boards India"],
        url: base,
        sameAs: [B2B_SITE_URL, GOOGLE_REVIEW_URL].filter(Boolean),
        logo: {
          "@type": "ImageObject",
          url: absoluteUrl("/images/plusmark/brand/plusmark-retail.png")
        },
        foundingDate: "2015",
        description:
          "Indian manufacturer of writing boards, magnetic & ceramic whiteboards, green chalkboards, velvet & lockable acrylic notice boards, display stands and school classroom benches in Narolgam, Ahmedabad.",
        telephone: "+919913967888",
        email: brand.email,
        priceRange: "₹₹",
        areaServed: {
          "@type": "Country",
          name: "India"
        },
        address: {
          "@type": "PostalAddress",
          streetAddress:
            addr?.streetAddress ??
            "Survey No. 181/1, Nr. Radha Krishna Packaging, Venus Denim Lane, Shahwadi Gam, Narolgam",
          addressLocality: addr?.addressLocality ?? "Ahmedabad",
          addressRegion: addr?.addressRegion ?? "Gujarat",
          postalCode: addr?.postalCode ?? "382405",
          addressCountry: "IN"
        },
        openingHoursSpecification: [
          {
            "@type": "OpeningHoursSpecification",
            dayOfWeek: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"],
            opens: "09:30",
            closes: "19:00"
          }
        ],
        hasMerchantReturnPolicy: buildMerchantReturnPolicy()
      },
      {
        "@type": "WebSite",
        "@id": siteId,
        name: "Plusmark",
        alternateName: ["Plusmark Retail", "Plusmark Display System", "Plusmark Boards", "plusmarkretail.com"],
        url: base,
        publisher: { "@id": orgId },
        inLanguage: "en-IN",
        potentialAction: {
          "@type": "SearchAction",
          target: {
            "@type": "EntryPoint",
            urlTemplate: `${base}/search?q={search_term_string}`
          },
          "query-input": "required name=search_term_string"
        }
      }
    ]
  };
}

function buildVariantOffer(params: {
  url: string;
  variant: Variant;
  orgId: string;
  validity: { validFrom: string; priceValidUntil: string };
}) {
  const priceNum = Number(params.variant.priceInr);
  return {
    "@type": "Offer",
    url: params.url,
    priceCurrency: "INR",
    price: priceNum.toFixed(2),
    validFrom: params.validity.validFrom,
    priceValidUntil: params.validity.priceValidUntil,
    availability: params.variant.available ? "https://schema.org/InStock" : "https://schema.org/MadeToOrder",
    itemCondition: "https://schema.org/NewCondition",
    seller: { "@id": params.orgId },
    shippingDetails: buildShippingDetails(priceNum),
    hasMerchantReturnPolicy: buildMerchantReturnPolicy()
  };
}

/**
 * Builds Google-compliant ProductGroup (multi-size) or Product schema with
 * nested Offer (validFrom + priceValidUntil), OfferShippingDetails, MerchantReturnPolicy,
 * optional verified reviews, and 100+ keywords.
 * Returns null for quote-only/unpriced products that lack published reviews so Google
 * never flags "Either 'offers', 'review' or 'aggregateRating' should be specified".
 */
export function buildProductRichJsonLd(params: {
  product: Product;
  category?: Category;
  keywordPack: ProductSeoKeywordPack;
  reviews?: SeoProductReview[];
}) {
  const { product, category, keywordPack, reviews = [] } = params;
  const base = SITE_URL.replace(/\/$/, "");
  const orgId = `${base}/#organization`;
  const productUrl = absoluteUrl(productPath(product));
  const images = product.media.map((asset) => imageUrl(asset.publicId, { fit: "scale", width: 1200 }));
  const validity = offerValidityWindow();

  const allPriced =
    !DEMO_PRICING_ENABLED || product.enquiryOnly
      ? []
      : product.variants.filter((v) => v.priceInr !== null && v.priceMode !== "on_request");
  const singlePackPriced = allPriced.filter((v) => (v.packQty ?? 1) === 1);
  const pricedVariants = singlePackPriced.length > 0 ? singlePackPriced : allPriced;

  const validReviews = reviews.filter((r) => Number.isFinite(r.rating) && r.rating >= 1 && r.rating <= 5);
  if (pricedVariants.length === 0 && validReviews.length === 0) {
    return null;
  }

  const reviewProps =
    validReviews.length > 0
      ? {
          aggregateRating: {
            "@type": "AggregateRating",
            ratingValue: (validReviews.reduce((s, r) => s + r.rating, 0) / validReviews.length).toFixed(1),
            reviewCount: validReviews.length,
            bestRating: 5,
            worstRating: 1
          },
          review: validReviews.slice(0, 5).map((r) => ({
            "@type": "Review",
            author: { "@type": "Person", name: r.authorName || "Verified Buyer" },
            ...(r.createdAt ? { datePublished: r.createdAt.slice(0, 10) } : {}),
            ...(r.title ? { name: r.title } : {}),
            ...(r.body ? { reviewBody: r.body } : {}),
            reviewRating: {
              "@type": "Rating",
              ratingValue: r.rating,
              bestRating: 5,
              worstRating: 1
            }
          }))
        }
      : {};

  const materials = [product.surface, product.frame, product.corners, product.variants[0]?.coreType].filter(
    (v): v is string => Boolean(v?.trim())
  );
  const additionalProperty = [
    ...(product.frame ? [{ "@type": "PropertyValue", name: "Frame", value: product.frame }] : []),
    ...(product.surface ? [{ "@type": "PropertyValue", name: "Writing Surface", value: product.surface }] : []),
    ...(product.corners ? [{ "@type": "PropertyValue", name: "Corners", value: product.corners }] : []),
    { "@type": "PropertyValue", name: "Magnetic", value: product.magnetic ? "Yes" : "No" },
    ...(product.doubleSided ? [{ "@type": "PropertyValue", name: "Double-Sided", value: "Yes" }] : []),
    ...(product.hsnCode ? [{ "@type": "PropertyValue", name: "HSN Code", value: product.hsnCode }] : []),
    ...(product.warranty ? [{ "@type": "PropertyValue", name: "Warranty", value: product.warranty }] : [])
  ];

  const commonProps = {
    "@context": "https://schema.org",
    name: product.name,
    alternateName: Array.from(new Set([buyerFirstBoardName(product), ...keywordPack.genericAliases])),
    description: product.seoDescription || product.description || product.blurb,
    url: productUrl,
    brand: { "@type": "Brand", name: "Plusmark" },
    manufacturer: { "@id": orgId },
    category: category?.name,
    ...(product.gtin ? { gtin: product.gtin } : {}),
    ...(materials.length ? { material: materials.join(", ") } : {}),
    ...(keywordPack.keywords.length ? { keywords: keywordPack.keywords.join(", ") } : {}),
    ...(additionalProperty.length ? { additionalProperty } : {}),
    ...reviewProps,
    image: images
  };

  if (pricedVariants.length > 1) {
    const variesBy = ["https://schema.org/size", ...(product.colours && product.colours.length > 0 ? ["https://schema.org/color"] : [])];
    return {
      ...commonProps,
      "@type": "ProductGroup",
      "@id": `${productUrl}#product-group`,
      productGroupID: product.slug,
      variesBy,
      hasVariant: pricedVariants.slice(0, 12).map((v) => ({
        "@type": "Product",
        sku: v.sku,
        mpn: v.sku,
        name: `${product.name} — ${v.size.label}`,
        description: commonProps.description,
        image: images,
        size: v.size.label,
        ...(product.colours?.[0] ? { color: product.colours[0] } : {}),
        brand: { "@type": "Brand", name: "Plusmark" },
        ...(product.gtin ? { gtin: product.gtin } : {}),
        offers: buildVariantOffer({
          url: `${productUrl}?size=${encodeURIComponent(v.size.label)}`,
          variant: v,
          orgId,
          validity
        })
      }))
    };
  }

  const singleVar = pricedVariants[0] ?? product.variants[0];
  return {
    ...commonProps,
    "@type": "Product",
    "@id": `${productUrl}#product`,
    ...(singleVar?.sku ? { sku: singleVar.sku, mpn: singleVar.sku } : {}),
    ...(singleVar?.size?.label ? { size: singleVar.size.label } : {}),
    ...(pricedVariants.length === 1 && singleVar?.priceInr !== null
      ? {
          offers: buildVariantOffer({
            url: productUrl,
            variant: singleVar,
            orgId,
            validity
          })
        }
      : {})
  };
}

export function buildArticleJsonLd(params: {
  title: string;
  description: string;
  path: string;
  publishedAt: string;
  updatedAt?: string;
  keywords: string[];
  image?: string;
}) {
  const base = SITE_URL.replace(/\/$/, "");
  const url = absoluteUrl(params.path);
  return {
    "@context": "https://schema.org",
    "@type": "Article",
    headline: params.title,
    description: params.description,
    mainEntityOfPage: { "@type": "WebPage", "@id": url },
    url,
    datePublished: params.publishedAt,
    dateModified: params.updatedAt ?? params.publishedAt,
    inLanguage: "en-IN",
    author: { "@type": "Organization", name: "Plusmark Display System", "@id": `${base}/#organization` },
    publisher: { "@id": `${base}/#organization` },
    keywords: params.keywords.join(", "),
    image: [params.image ?? absoluteUrl("/images/plusmark/hero/hero-whiteboards-price-desktop.jpg")]
  };
}

export function buildProductVideoJsonLd(params: {
  product: Product;
  seriesName?: string | null;
}) {
  const { product, seriesName } = params;
  if (!product.videoId || !isCloudinaryPublicId(product.videoId)) return null;
  const base = SITE_URL.replace(/\/$/, "");
  const orgId = `${base}/#organization`;
  const productUrl = absoluteUrl(productPath(product));
  const cleanName = buyerFirstBoardName({ slug: product.slug, name: product.name, seriesName });
  const description = (product.seoDescription || product.blurb || product.description || `${cleanName} demo video by Plusmark.`)
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 300);

  return {
    "@context": "https://schema.org",
    "@type": "VideoObject",
    "@id": `${productUrl}#video`,
    name: `${cleanName}${seriesName ? ` (${seriesName})` : ""} Product Demo — Plusmark`,
    description,
    thumbnailUrl: [videoPoster(product.videoId, { width: 1200 })],
    contentUrl: videoUrl(product.videoId),
    uploadDate: product.createdAt || "2026-01-01T09:30:00.000Z",
    publisher: { "@id": orgId }
  };
}

export function buildItemListJsonLd(params: { name: string; path: string; products: Product[] }) {
  return {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name: params.name,
    url: absoluteUrl(params.path),
    numberOfItems: params.products.length,
    itemListElement: params.products.slice(0, 12).map((p, idx) => ({
      "@type": "ListItem",
      position: idx + 1,
      name: p.name,
      url: absoluteUrl(productPath(p))
    }))
  };
}
