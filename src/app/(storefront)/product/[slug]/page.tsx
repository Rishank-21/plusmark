export const revalidate = 60;
import { ensureLiveCatalog } from "@/lib/backend/server";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ProductApp } from "@/components/product/ProductApp";
import { ProductComparison } from "@/components/product/ProductComparison";
import { RelatedProducts } from "@/components/product/RelatedProducts";
import { hasComparison } from "@/lib/compare";
import { frameSiblingsFor, getCategory, getProduct, getSeries, isStorefrontListed, products, productsInCategory, relatedProducts } from "@/lib/catalog";
import { ensureProductReviewsForSlug, fetchRelations } from "@/lib/backend/server";
import { ogImageUrl } from "@/lib/media";
import { breadcrumbJsonLd, pageMetadata } from "@/lib/seo";
import { buildBuyerFirstSeoTitle, canonicalProductSlug, productPath, type ProductExploreLink } from "@/lib/product-urls";
import { buildProductKeywordPack } from "@/lib/seo-keywords";
import { BOARD_MANUFACTURER_TYPES } from "@/lib/seo-manufacturers";
import { buildProductRichJsonLd, buildProductVideoJsonLd } from "@/lib/seo-schema";
import { getSizeVariantHub, normalizeSizeSlugFromLabel } from "@/lib/seo-sizes";

export function generateStaticParams() {
  return products.map((product) => ({ slug: canonicalProductSlug(product) }));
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

  const canonicalPath = productPath(product);
  const title = buildBuyerFirstSeoTitle({
    slug: product.slug,
    name: product.name,
    seriesName: series?.name,
    sizes: product.variants.map((v) => v.size.label),
    existingSeoTitle: product.seoTitle
  });

  return pageMetadata({
    title,
    absoluteTitle: true,
    path: canonicalPath,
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
  const frameSiblings = frameSiblingsFor(product).filter(isStorefrontListed);
  const [relations, publishedReviews] = await Promise.all([
    fetchRelations(slug, 5),
    ensureProductReviewsForSlug(product.slug)
  ]);
  const pickedRelated = (relations?.alsoBought ?? [])
    .map((s) => getProduct(s))
    .filter((p): p is NonNullable<typeof p> => Boolean(p) && p!.slug !== product.slug && isStorefrontListed(p!));
  const related = pickedRelated.length > 0 ? pickedRelated : relatedProducts(product, 5);
  const boughtTogether = (relations?.boughtTogether ?? [])
    .map((s) => getProduct(s))
    .filter((p): p is NonNullable<typeof p> => Boolean(p) && p!.slug !== product.slug && isStorefrontListed(p!));
  const companions = ["white-boards", "chalk-boards", "notice-boards", "display-boards", "ceramic-boards"].includes(
    product.categoryId
  )
    ? productsInCategory("board-stands").filter(isStorefrontListed).slice(0, 3)
    : [];

  const keywordPack = buildProductKeywordPack(product, category?.name, series?.name);
  const jsonLd = buildProductRichJsonLd({
    product,
    category,
    keywordPack,
    reviews: publishedReviews
  });
  const videoJsonLd = buildProductVideoJsonLd({
    product,
    seriesName: series?.name ?? null
  });
  const canonicalPath = productPath(product);
  const breadcrumbs = breadcrumbJsonLd([
    { name: "Home", path: "/" },
    { name: category?.name ?? "Shop", path: category ? `/shop/${category.slug}` : "/shop" },
    { name: product.name, path: canonicalPath }
  ]);

  const showComparison = hasComparison(product.slug, relations?.compare, { listedOnly: true });

  const exploreMap = new Map<string, ProductExploreLink>();
  const pushExplore = (href: string, label: string) => {
    if (!exploreMap.has(href)) exploreMap.set(href, { href, label });
  };
  if (category) {
    for (const sub of category.subcategories) {
      if (product.subcategoryIds.includes(sub.id)) {
        pushExplore(`/shop/${category.slug}/${sub.id}`, sub.name);
      }
    }
    pushExplore(`/shop/${category.slug}`, category.name);
  }
  if (series) {
    pushExplore(`/collections/${series.id}`, `${series.name} Series`);
  }
  for (const hub of keywordPack.recommendedHubs.slice(0, 4)) {
    pushExplore(`/for/${hub.slug}`, hub.label);
  }
  const mType = BOARD_MANUFACTURER_TYPES.filter((t) => t.matchesProduct(product)).pop();
  if (mType) {
    pushExplore(`/manufacturers/${mType.slug}`, `${mType.name} Factory Supply`);
  }
  let sizeCount = 0;
  for (const v of product.variants) {
    if ((v.packQty ?? 1) !== 1 || sizeCount >= 6) continue;
    const szSlug = normalizeSizeSlugFromLabel(v.size.label);
    const szHub = szSlug ? getSizeVariantHub(szSlug) : undefined;
    if (szHub && !exploreMap.has(`/sizes/${szHub.slug}`)) {
      pushExplore(`/sizes/${szHub.slug}`, `${szHub.label} Boards`);
      sizeCount += 1;
    }
  }
  const exploreLinks = Array.from(exploreMap.values());

  return (
    <>
      {jsonLd && (
        <script
          type="application/ld+json"
          // eslint-disable-next-line react/no-danger
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
        />
      )}
      {videoJsonLd && (
        <script
          type="application/ld+json"
          // eslint-disable-next-line react/no-danger
          dangerouslySetInnerHTML={{ __html: JSON.stringify(videoJsonLd) }}
        />
      )}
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
        exploreLinks={exploreLinks}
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
