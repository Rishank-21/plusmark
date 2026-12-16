export const revalidate = 60;
import { ensureLiveCatalog } from "@/lib/backend/server";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ProductApp } from "@/components/product/ProductApp";
import { ProductComparison } from "@/components/product/ProductComparison";
import { ProductSeoSection } from "@/components/product/ProductSeoSection";
import { RelatedProducts } from "@/components/product/RelatedProducts";
import { hasComparison } from "@/lib/compare";
import { frameSiblingsFor, getCategory, getProduct, getSeries, products, productsInCategory, relatedProducts } from "@/lib/catalog";
import { ensureProductReviewsForSlug, fetchRelations } from "@/lib/backend/server";
import { ogImageUrl } from "@/lib/media";
import { productColours, swatchHexForColour } from "@/lib/product-colours";
import { breadcrumbJsonLd, faqJsonLd, pageMetadata } from "@/lib/seo";
import { slugForColourName } from "@/lib/seo-colors";
import { buildProductKeywordPack } from "@/lib/seo-keywords";
import { buildProductRichJsonLd } from "@/lib/seo-schema";
import { normalizeSizeSlugFromLabel } from "@/lib/seo-sizes";

export function generateStaticParams() {
  return products.map((product) => ({ slug: product.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  await ensureLiveCatalog();
  const { slug } = await params;
  const product = getProduct(slug);
  if (!product) return {};
  const category = getCategory(product.categoryId);
  const series = getSeries(product.seriesId);
  const pack = buildProductKeywordPack(product, category?.name, series?.name);
  const keywords = Array.from(
    new Set([
      ...(product.keywords ?? []),
      ...(product.tags ?? []).filter((t) => !/^frame(?:-links|-label)?:/i.test(t)),
      ...pack.keywords
    ])
  ).filter(Boolean);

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
  const series = getSeries(product.seriesId);
  const frameSiblings = frameSiblingsFor(product);
  const [relations, publishedReviews] = await Promise.all([
    fetchRelations(slug, 5),
    ensureProductReviewsForSlug(product.slug)
  ]);
  const pickedRelated = (relations?.alsoBought ?? [])
    .map((s) => getProduct(s))
    .filter((p): p is NonNullable<typeof p> => Boolean(p) && p!.slug !== product.slug);
  const related = pickedRelated.length > 0 ? pickedRelated : relatedProducts(product, 5);
  const boughtTogether = (relations?.boughtTogether ?? [])
    .map((s) => getProduct(s))
    .filter((p): p is NonNullable<typeof p> => Boolean(p) && p!.slug !== product.slug);
  const companions = ["white-boards", "chalk-boards", "notice-boards", "display-boards", "ceramic-boards"].includes(
    product.categoryId
  )
    ? productsInCategory("board-stands").slice(0, 3)
    : [];

  const keywordPack = buildProductKeywordPack(product, category?.name, series?.name);
  const sizeLinksMap = new Map<string, { href: string; label: string }>();
  for (const v of product.variants) {
    if ((v.packQty ?? 1) !== 1) continue;
    const szSlug = normalizeSizeSlugFromLabel(v.size.label);
    if (szSlug && !sizeLinksMap.has(szSlug)) {
      sizeLinksMap.set(szSlug, {
        href: `/sizes/${szSlug}`,
        label: v.size.label.replace(/\s*\/\s*Single$/i, "").trim()
      });
    }
  }
  const colourLinksMap = new Map<string, { href: string; label: string; hex?: string }>();
  for (const c of productColours(product.slug, product.colours)) {
    const cSlug = slugForColourName(c);
    if (cSlug && !colourLinksMap.has(cSlug)) {
      colourLinksMap.set(cSlug, { href: `/colors/${cSlug}`, label: c, hex: swatchHexForColour(c) });
    }
  }
  const jsonLd = buildProductRichJsonLd({
    product,
    category,
    keywordPack,
    reviews: publishedReviews
  });
  const breadcrumbs = breadcrumbJsonLd([
    { name: "Home", path: "/" },
    { name: category?.name ?? "Shop", path: category ? `/shop/${category.slug}` : "/shop" },
    { name: product.name, path: `/product/${product.slug}` }
  ]);
  const faqSchema = faqJsonLd(keywordPack.faqs);

  const showComparison = hasComparison(product.slug, relations?.compare);

  return (
    <>
      {jsonLd && (
        <script
          type="application/ld+json"
          // eslint-disable-next-line react/no-danger
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
        />
      )}
      <script
        type="application/ld+json"
        // eslint-disable-next-line react/no-danger
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbs) }}
      />
      <script
        type="application/ld+json"
        // eslint-disable-next-line react/no-danger
        dangerouslySetInnerHTML={{ __html: JSON.stringify(faqSchema) }}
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
      <ProductSeoSection
        productName={product.name}
        faqs={keywordPack.faqs}
        recommendedHubs={keywordPack.recommendedHubs}
        sizeLinks={Array.from(sizeLinksMap.values())}
        colourLinks={Array.from(colourLinksMap.values())}
        searchTopics={keywordPack.keywords}
      />
    </>
  );
}
