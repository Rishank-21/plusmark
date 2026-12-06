import { ensureLiveCatalog } from "@/lib/backend/server";
import type { Metadata } from "next";
import { Listing } from "@/components/commerce/Listing";
import { EMPTY_FILTERS, filterProducts, sortProducts } from "@/lib/filters";
import { pageMetadata } from "@/lib/seo";

export const metadata: Metadata = pageMetadata({
  title: "Search",
  path: "/search",
  description: "Search the Plusmark catalogue by product name, series, board type, size or SKU.",
  noindex: true
});

const PER_PAGE = 12;

export default async function SearchPage() {
  await ensureLiveCatalog();
  const filters = EMPTY_FILTERS;
  const all = sortProducts(filterProducts(filters), "featured");

  return (
    <Listing
      basePath="/search"
      isSearchPage
      filters={filters}
      sort="featured"
      page={1}
      perPage={PER_PAGE}
      results={all.slice(0, PER_PAGE)}
      total={all.length}
      heading="Search the catalogue"
      description="Type a product name, series, board type, size or SKU to search the catalogue."
      trail={[{ label: "Home", href: "/" }, { label: "Search" }]}
    />
  );
}
