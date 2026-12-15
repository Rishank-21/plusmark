import { B2B_SITE_URL, DEMO_PRICING_ENABLED, SITE_URL } from "@/lib/config";
import { brand } from "@/lib/catalog";
import { imageUrl } from "@/lib/media";
import { GOOGLE_REVIEW_URL } from "@/lib/reviews";
import { absoluteUrl } from "@/lib/seo";
import type { ProductSeoKeywordPack } from "@/lib/seo-keywords";
import type { Category, Product } from "@/types";

function rollingPriceValidUntil(): string {
  const nextYear = new Date().getFullYear() + 1;
  return `${nextYear}-12-31`;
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
        alternateName: ["Plusmark", "Plusmark Brands", "Plusmark Boards India"],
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
        name: "Plusmark — Writing & Display Systems",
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

/**
 * Builds Google-compliant ProductGroup (multi-size) or Product schema with
 * nested Offer, OfferShippingDetails, MerchantReturnPolicy, and 100+ keywords.
 */
export function buildProductRichJsonLd(params: {
  product: Product;
  category?: Category;
  keywordPack: ProductSeoKeywordPack;
}) {
  const { product, category, keywordPack } = params;
  const base = SITE_URL.replace(/\/$/, "");
  const orgId = `${base}/#organization`;
  const productUrl = absoluteUrl(`/product/${product.slug}`);
  const images = product.media.map((asset) => imageUrl(asset.publicId, { fit: "scale", width: 1200 }));
  const validUntil = rollingPriceValidUntil();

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

  const singlePackPriced =
    !DEMO_PRICING_ENABLED || product.enquiryOnly
      ? []
      : product.variants.filter((v) => (v.packQty ?? 1) === 1 && v.priceInr !== null && v.priceMode !== "on_request");

  const commonProps = {
    "@context": "https://schema.org",
    name: product.name,
    alternateName: keywordPack.genericAliases,
    description: product.seoDescription || product.description || product.blurb,
    url: productUrl,
    brand: { "@type": "Brand", name: "Plusmark" },
    manufacturer: { "@id": orgId },
    category: category?.name,
    ...(product.gtin ? { gtin: product.gtin } : {}),
    ...(materials.length ? { material: materials.join(", ") } : {}),
    ...(keywordPack.keywords.length ? { keywords: keywordPack.keywords.join(", ") } : {}),
    ...(additionalProperty.length ? { additionalProperty } : {}),
    image: images
  };

  if (singlePackPriced.length > 1) {
    const variesBy = ["https://schema.org/size", ...(product.colours && product.colours.length > 0 ? ["https://schema.org/color"] : [])];
    return {
      ...commonProps,
      "@type": "ProductGroup",
      "@id": `${productUrl}#product-group`,
      productGroupID: product.slug,
      variesBy,
      hasVariant: singlePackPriced.slice(0, 12).map((v) => ({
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
        offers: {
          "@type": "Offer",
          url: `${productUrl}?size=${encodeURIComponent(v.size.label)}`,
          priceCurrency: "INR",
          price: Number(v.priceInr).toFixed(2),
          priceValidUntil: validUntil,
          availability: v.available ? "https://schema.org/InStock" : "https://schema.org/MadeToOrder",
          itemCondition: "https://schema.org/NewCondition",
          seller: { "@id": orgId },
          shippingDetails: buildShippingDetails(Number(v.priceInr)),
          hasMerchantReturnPolicy: buildMerchantReturnPolicy()
        }
      }))
    };
  }

  const singleVar = singlePackPriced[0] ?? product.variants[0];
  return {
    ...commonProps,
    "@type": "Product",
    "@id": `${productUrl}#product`,
    ...(singleVar?.sku ? { sku: singleVar.sku, mpn: singleVar.sku } : {}),
    ...(singleVar?.size?.label ? { size: singleVar.size.label } : {}),
    ...(singlePackPriced.length === 1 && singleVar?.priceInr !== null
      ? {
          offers: {
            "@type": "Offer",
            url: productUrl,
            priceCurrency: "INR",
            price: Number(singleVar.priceInr).toFixed(2),
            priceValidUntil: validUntil,
            availability: singleVar.available ? "https://schema.org/InStock" : "https://schema.org/MadeToOrder",
            itemCondition: "https://schema.org/NewCondition",
            seller: { "@id": orgId },
            shippingDetails: buildShippingDetails(Number(singleVar.priceInr)),
            hasMerchantReturnPolicy: buildMerchantReturnPolicy()
          }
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
      url: absoluteUrl(`/product/${p.slug}`)
    }))
  };
}
