import { ensureLiveCatalog } from "@/lib/backend/server";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Listing } from "@/components/commerce/Listing";
import { categories, getCategory } from "@/lib/catalog";
import { EMPTY_FILTERS, filterProducts, sortProducts } from "@/lib/filters";
import { posterForCategorySlug } from "@/lib/poster-library";
import { breadcrumbJsonLd, pageMetadata } from "@/lib/seo";
import { buildItemListJsonLd } from "@/lib/seo-schema";

const PER_PAGE = 12;

export function generateStaticParams() {
  return categories.map((category) => ({ category: category.slug }));
}

export async function generateMetadata({
  params
}: {
  params: Promise<{ category: string }>;
}): Promise<Metadata> {
  await ensureLiveCatalog();
  const { category: slug } = await params;
  const category = getCategory(slug);
  if (!category) return {};
  const catKeywords = [
    category.name.toLowerCase(),
    `plusmark ${category.name.toLowerCase()}`,
    ...category.subcategories.map((sub) => sub.name.toLowerCase()),
    "ahmedabad manufacturer",
    "pan india dispatch",
    "gst invoice"
  ];
  return pageMetadata({
    title: `${category.name} — Frames, Sizes & Pricing`,
    path: `/shop/${category.slug}`,
    description: `${category.description} Compare frames, sizes and GST-inclusive prices direct from Plusmark in Ahmedabad with Pan-India dispatch.`,
    keywords: catKeywords
  });
}

export default async function CategoryPage({
  params
}: {
  params: Promise<{ category: string }>;
}) {
  await ensureLiveCatalog();
  const { category: slug } = await params;
  const category = getCategory(slug);
  if (!category) notFound();

  const filters = { ...EMPTY_FILTERS, categoryId: category.id, subcategoryId: null };
  const priced = sortProducts(filterProducts(filters), "featured");
  const includeUnpriced = priced.length === 0;
  const all = includeUnpriced ? sortProducts(filterProducts(filters, { includeUnpriced: true }), "featured") : priced;

  const breadcrumbs = breadcrumbJsonLd([
    { name: "Home", path: "/" },
    { name: "Shop", path: "/shop" },
    { name: category.name, path: `/shop/${category.slug}` }
  ]);
  const itemListSchema = buildItemListJsonLd({
    name: `${category.name} — Plusmark`,
    path: `/shop/${category.slug}`,
    products: all
  });

  return (
    <>
      <script
        type="application/ld+json"
        // eslint-disable-next-line react/no-danger
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbs) }}
      />
      <script
        type="application/ld+json"
        // eslint-disable-next-line react/no-danger
        dangerouslySetInnerHTML={{ __html: JSON.stringify(itemListSchema) }}
      />
      <Listing
        basePath={`/shop/${category.slug}`}
        lockedCategoryId={category.id}
        filters={filters}
        sort="featured"
        page={1}
        perPage={PER_PAGE}
        results={all.slice(0, PER_PAGE)}
        total={all.length}
        heading={category.name}
        description={category.description}
        trail={[{ label: "Home", href: "/" }, { label: "Shop", href: "/shop" }, { label: category.name }]}
        campaignPoster={posterForCategorySlug(category.slug)}
        includeUnpriced={includeUnpriced}
      />
    </>
  );
}
