import { ensureLiveCatalog } from "@/lib/backend/server";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Listing } from "@/components/commerce/Listing";
import { categories, getCategory } from "@/lib/catalog";
import { EMPTY_FILTERS, filterProducts, sortProducts } from "@/lib/filters";
import { posterForCategorySlug } from "@/lib/poster-library";
import { breadcrumbJsonLd, pageMetadata } from "@/lib/seo";

const PER_PAGE = 12;

export function generateStaticParams() {
  return categories.flatMap((category) =>
    category.subcategories.map((sub) => ({ category: category.slug, subcategory: sub.id }))
  );
}

export async function generateMetadata({
  params
}: {
  params: Promise<{ category: string; subcategory: string }>;
}): Promise<Metadata> {
  await ensureLiveCatalog();
  const { category: slug, subcategory: subId } = await params;
  const category = getCategory(slug);
  const sub = category?.subcategories.find((item) => item.id === subId);
  if (!category || !sub) return {};
  return pageMetadata({
    title: `${sub.name} — ${category.name}`,
    description: `${sub.name} made to order by Plusmark, in the ${category.name.toLowerCase()} range. Sized from 1 × 1 ft to 8 × 4 ft and quoted per requirement.`,
    path: `/shop/${category.slug}/${sub.id}`
  });
}

export default async function SubcategoryPage({
  params
}: {
  params: Promise<{ category: string; subcategory: string }>;
}) {
  await ensureLiveCatalog();
  const { category: slug, subcategory: subId } = await params;
  const category = getCategory(slug);
  const sub = category?.subcategories.find((item) => item.id === subId);
  if (!category || !sub) notFound();

  const filters = { ...EMPTY_FILTERS, categoryId: category.id, subcategoryId: sub.id };
  const all = sortProducts(filterProducts(filters), "featured");

  const breadcrumbs = breadcrumbJsonLd([
    { name: "Home", path: "/" },
    { name: "Shop", path: "/shop" },
    { name: category.name, path: `/shop/${category.slug}` },
    { name: sub.name, path: `/shop/${category.slug}/${sub.id}` }
  ]);

  return (
    <>
      <script
        type="application/ld+json"
        // eslint-disable-next-line react/no-danger
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbs) }}
      />
      <Listing
        basePath={`/shop/${category.slug}/${sub.id}`}
        lockedCategoryId={category.id}
        lockedSubcategoryId={sub.id}
        filters={filters}
        sort="featured"
        page={1}
        perPage={PER_PAGE}
        results={all.slice(0, PER_PAGE)}
        total={all.length}
        heading={sub.name}
        description={`${sub.name} within the ${category.name.toLowerCase()} range, made to order in Ahmedabad.`}
        trail={[
          { label: "Home", href: "/" },
          { label: "Shop", href: "/shop" },
          { label: category.name, href: `/shop/${category.slug}` },
          { label: sub.name }
        ]}
        campaignPoster={posterForCategorySlug(category.slug)}
      />
    </>
  );
}
