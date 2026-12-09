export const revalidate = 60;
import { ensureLiveCatalog } from "@/lib/backend/server";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ProductApp } from "@/components/product/ProductApp";
import { ProductComparison } from "@/components/product/ProductComparison";
import { RelatedProducts } from "@/components/product/RelatedProducts";
import { hasComparison } from "@/lib/compare";
import { frameSiblingsFor, getCategory, getProduct, getSeries, products, productsInCategory, relatedProducts } from "@/lib/catalog";
import { fetchRelations } from "@/lib/backend/server";
import { DEMO_PRICING_ENABLED } from "@/lib/config";
import { imageUrl, ogImageUrl } from "@/lib/media";
import { absoluteUrl, breadcrumbJsonLd, pageMetadata } from "@/lib/seo";

export function generateStaticParams() {
  return products.map((product) => ({ slug: product.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  await ensureLiveCatalog();
  const { slug } = await params;
  const product = getProduct(slug);
  if (!product) return {};
  const series = getSeries(product.seriesId);
  const keywords = [...new Set([...(product.keywords ?? []), ...(product.tags ?? [])])].filter(Boolean);

  return pageMetadata({
    title: product.seoTitle ?? product.name,
    path: `/product/${product.slug}`,
    description:
      product.seoDescription ??
      `${product.blurb} ${series ? `${series.name} — ${series.surface}.` : ""}`.trim(),
    keywords: keywords.length ? keywords : undefined,
    image: product.media[0] ? ogImageUrl(product.media[0].publicId) : undefined,
    imageAlt: product.media[0]?.alt
  });
}

export default async function ProductPage({ params }: { params: Promise<{ slug: string }> }) {
  await ensureLiveCatalog();
  const { slug } = await params;
  const product = getProduct(slug);
  if (!product) notFound();

  const category = getCategory(product.categoryId);
  const frameSiblings = frameSiblingsFor(product);
  // The admin chooses what appears under "Compare" and "You may also like"; the built-in rules are the fallback.
  const relations = await fetchRelations(slug, 5);
  const pickedRelated = (relations?.alsoBought ?? [])
    .map((s) => getProduct(s))
    .filter((p): p is NonNullable<typeof p> => Boolean(p) && p!.slug !== product.slug);
  const related = pickedRelated.length > 0 ? pickedRelated : relatedProducts(product, 5);
  const boughtTogether = (relations?.boughtTogether ?? [])
    .map((s) => getProduct(s))
    .filter((p): p is NonNullable<typeof p> => Boolean(p) && p!.slug !== product.slug);
  // A stand is a factual companion for a wall board, not a sales suggestion:
  // Plusmark publishes no basket data, so this pairing is by product type only.
  const companions = ["white-boards", "chalk-boards", "notice-boards", "display-boards", "ceramic-boards"].includes(
    product.categoryId
  )
    ? productsInCategory("board-stands").slice(0, 3)
    : [];

  // Single-board prices for AggregateOffer markup when verified pricing exists.
  const priceValues = product.enquiryOnly
    ? []
    : product.variants.map((variant) => variant.priceInr).filter((value): value is number => value !== null);
  const firstSku = product.variants[0]?.sku;
  const materials = [product.surface, product.frame, product.corners, product.variants[0]?.coreType].filter(
    (v): v is string => Boolean(v?.trim())
  );
  const additionalProperty = [
    ...(product.frame ? [{ "@type": "PropertyValue", name: "Frame", value: product.frame }] : []),
    ...(product.surface ? [{ "@type": "PropertyValue", name: "Writing Surface", value: product.surface }] : []),
    ...(product.corners ? [{ "@type": "PropertyValue", name: "Corners", value: product.corners }] : []),
    ...(product.hsnCode ? [{ "@type": "PropertyValue", name: "HSN Code", value: product.hsnCode }] : []),
    ...(product.warranty ? [{ "@type": "PropertyValue", name: "Warranty", value: product.warranty }] : [])
  ];
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: product.name,
    description: product.seoDescription ?? product.description,
    url: absoluteUrl(`/product/${product.slug}`),
    ...(firstSku ? { sku: firstSku, mpn: firstSku } : {}),
    brand: { "@type": "Brand", name: "Plusmark" },
    category: category?.name,
    ...(materials.length ? { material: materials.join(", ") } : {}),
    ...(product.keywords?.length ? { keywords: product.keywords.join(", ") } : {}),
    ...(additionalProperty.length ? { additionalProperty } : {}),
    image: product.media.map((asset) => imageUrl(asset.publicId, { fit: "scale", width: 1200 })),
    ...(DEMO_PRICING_ENABLED && priceValues.length
      ? {
          offers: {
            "@type": "AggregateOffer",
            priceCurrency: "INR",
            lowPrice: Math.min(...priceValues),
            highPrice: Math.max(...priceValues),
            offerCount: product.variants.filter((v) => v.priceInr !== null).length,
            availability: product.variants.some((variant) => variant.available)
              ? "https://schema.org/InStock"
              : "https://schema.org/MadeToOrder"
          }
        }
      : {})
  };
  const breadcrumbs = breadcrumbJsonLd([
    { name: "Home", path: "/" },
    { name: category?.name ?? "Shop", path: category ? `/shop/${category.slug}` : "/shop" },
    { name: product.name, path: `/product/${product.slug}` }
  ]);

  const showComparison = hasComparison(product.slug, relations?.compare);

  return (
    <>
      <script
        type="application/ld+json"
        // eslint-disable-next-line react/no-danger
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <script
        type="application/ld+json"
        // eslint-disable-next-line react/no-danger
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbs) }}
      />
      <ProductApp
        product={product}
        siblings={frameSiblings}
        related={related}
        boughtTogether={boughtTogether}
        comparison={showComparison ? <ProductComparison slug={product.slug} pickedSlugs={relations?.compare} embedded /> : null}
        companions={
          companions.length > 0 ? (
            <RelatedProducts
              products={companions}
              title="Completes the setup"
              embedded
              subtitle="Compatible floor and stand hardware for this board range."
            />
          ) : null
        }
      />
    </>
  );
}
