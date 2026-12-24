"use client";

import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { ChevronDown, SlidersHorizontal, X } from "lucide-react";
import { ProductCard } from "@/components/commerce/ProductCard";
import { QuickView } from "@/components/commerce/QuickView";
import { CategoryCampaignBanner } from "@/components/commerce/CategoryCampaignBanner";
import { FilterDrawer, FilterPanel, type FilterTarget } from "@/components/commerce/FilterPanel";
import type { PosterAssetPreset } from "@/lib/poster-library";
import { ButtonLink } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/States";
import { Breadcrumbs, Pagination } from "@/components/ui/Nav";
import { useCatalogRevision } from "@/lib/backend/use-catalog-revision";
import { allSizes, categories, seriesList } from "@/lib/catalog";
import { EMPTY_FILTERS, PRICE_BANDS, SORT_OPTIONS, filterProducts, sortProducts } from "@/lib/filters";
import { clampPage, filtersToQuery, parseFilters, parsePage, parseSort } from "@/lib/listing-query";
import type { Product, ProductFilterState, SortKey } from "@/types";

const BAND_LABELS = new Map<string, string>([
  ...PRICE_BANDS.map((band): [string, string] => [band.value, band.label]),
  ["on_request", "Price on request"]
]);

const CATEGORY_QUICK_HUBS: Readonly<Record<string, { label: string; href: string }[]>> = {
  "white-boards": [
    { label: "For Kids", href: "/for/whiteboard-for-kids" },
    { label: "For School", href: "/for/whiteboard-for-school" },
    { label: "For Office", href: "/for/whiteboard-for-office" },
    { label: "Compare Sizes", href: "/sizes" }
  ],
  "chalk-boards": [
    { label: "Green Chalkboards", href: "/for/green-chalkboard-india" },
    { label: "For School", href: "/for/whiteboard-for-school" },
    { label: "Compare Sizes", href: "/sizes" }
  ],
  "double-sided-boards": [
    { label: "2-in-1 Marker + Chalk", href: "/for/2-in-1-whiteboard-chalkboard" },
    { label: "For Kids", href: "/for/whiteboard-for-kids" }
  ],
  "notice-boards": [
    { label: "Society Lockable Boards", href: "/for/lockable-notice-board-for-society" },
    { label: "Cork Pin Boards", href: "/for/cork-pin-board-india" },
    { label: "Compare Sizes", href: "/sizes" }
  ],
  "acrylic-door-cover-notice-boards": [
    { label: "Society Notice Boards", href: "/for/lockable-notice-board-for-society" },
    { label: "All Notice Boards", href: "/shop/notice-boards" }
  ],
  "display-boards": [
    { label: "Exhibitions & Directory", href: "/for/display-boards-exhibitions" },
    { label: "Hotel Welcome Boards", href: "/for/hotel-welcome-directory-boards" }
  ],
  "schedule-boards": [{ label: "Factory 5S & SOP Boards", href: "/for/factory-5s-sop-display-boards" }],
  "specialty-boards": [{ label: "Factory 5S & SOP Boards", href: "/for/factory-5s-sop-display-boards" }],
  "board-stands": [{ label: "Stand Buying Guide", href: "/for/whiteboard-easel-stands" }],
  clipboards: [{ label: "Exam Clipboards", href: "/for/exam-clipboards-india" }],
  "school-benches": [
    { label: "Classroom Benches Guide", href: "/for/school-classroom-benches" },
    { label: "Factory Bulk Supply", href: "/manufacturers/school-bench" }
  ]
};

export type ListingProps = FilterTarget & {
  filters: ProductFilterState;
  sort: SortKey;
  page: number;
  perPage: number;
  results: Product[];
  total: number;
  heading: string;
  description?: string;
  trail: { label: string; href?: string }[];
  campaignPoster?: PosterAssetPreset | null;
  isSearchPage?: boolean;
  includeUnpriced?: boolean;
};

export function Listing(props: ListingProps) {
  return (
    <Suspense fallback={<ListingView {...props} />}>
      <ListingInteractive {...props} />
    </Suspense>
  );
}

function ListingInteractive(props: ListingProps) {
  const searchParams = useSearchParams();
  const rev = useCatalogRevision();
  const paramString = searchParams.toString();

  const computed = useMemo(() => {
    const parsed = parseFilters(new URLSearchParams(paramString));
    const filters: ProductFilterState = {
      ...parsed,
      categoryId: props.lockedCategoryId ?? (props.basePath === "/shop" ? null : parsed.categoryId),
      subcategoryId:
        props.lockedSubcategoryId ??
        (props.basePath === "/shop" || Boolean(props.lockedCategoryId) ? null : parsed.subcategoryId)
    };
    const sort = parseSort(new URLSearchParams(paramString).get("sort"));
    const all = sortProducts(filterProducts(filters, { includeUnpriced: props.includeUnpriced }), sort);
    const page = clampPage(parsePage(new URLSearchParams(paramString).get("page")), all.length, props.perPage);
    const results = all.slice((page - 1) * props.perPage, page * props.perPage);
    const query = filters.query.trim();
    const heading = props.isSearchPage
      ? query
        ? `Results for “${query}”`
        : "Search the catalogue"
      : props.heading;
    const description = props.isSearchPage
      ? query
        ? "Matching product names, series, surfaces, sizes and SKUs across the Plusmark catalogue."
        : "Type a product name, series, board type, size or SKU to search the catalogue."
      : props.description;

    return {
      filters,
      sort,
      page,
      results,
      total: all.length,
      heading,
      description
    };
    // `rev` intentionally refreshes client-side results when live Supabase data hydrates.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    paramString,
    rev,
    props.lockedCategoryId,
    props.lockedSubcategoryId,
    props.basePath,
    props.perPage,
    props.isSearchPage,
    props.includeUnpriced,
    props.heading,
    props.description
  ]);

  return (
    <ListingView
      {...props}
      filters={computed.filters}
      sort={computed.sort}
      page={computed.page}
      results={computed.results}
      total={computed.total}
      heading={computed.heading}
      description={computed.description}
    />
  );
}

function ListingView(props: ListingProps) {
  const { filters, sort, page, results, total, basePath, lockedCategoryId, lockedSubcategoryId, campaignPoster } = props;
  const router = useRouter();
  const pathname = usePathname();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [quick, setQuick] = useState<Product | null>(null);

  const push = useCallback(
    (nextFilters: ProductFilterState, nextSort: SortKey, nextPage: number) => {
      // On a category route the path already fixes the category, so it must not
      // also appear in the query string as a second source of truth.
      const cleaned: ProductFilterState = {
        ...nextFilters,
        categoryId: lockedCategoryId ? null : nextFilters.categoryId,
        subcategoryId: lockedSubcategoryId ? null : nextFilters.subcategoryId
      };
      router.push(`${pathname}${filtersToQuery(cleaned, nextSort, nextPage)}`, { scroll: false });
    },
    [router, pathname, lockedCategoryId, lockedSubcategoryId]
  );

  useEffect(() => {
    if (!drawerOpen) return;
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && setDrawerOpen(false);
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [drawerOpen]);

  const chips = filterChips(filters, sort, basePath, lockedCategoryId, lockedSubcategoryId);
  const pageCount = Math.max(1, Math.ceil(total / props.perPage));
  const activeCategory = lockedCategoryId ? categories.find((c) => c.id === lockedCategoryId) ?? null : null;
  const quickHubs = lockedCategoryId ? CATEGORY_QUICK_HUBS[lockedCategoryId] ?? [] : [];
  const clearAll = () => push(lockedCategoryId ? { ...EMPTY_FILTERS, categoryId: lockedCategoryId, subcategoryId: null } : EMPTY_FILTERS, sort, 1);

  return (
    <div className="pm-shell py-5 lg:py-10">
      <Breadcrumbs trail={props.trail} />

      <header className="pb-3 pt-2 sm:pb-5 sm:pt-4">
        <div className="min-w-0 max-w-2xl">
          <h1 className="font-display text-[1.75rem] font-extrabold leading-[2.125rem] text-ink sm:text-h1 sm:leading-[1.08]">{props.heading}</h1>
          <p className="mt-1 text-caption text-muted">{total} products</p>
        </div>
        {(Boolean(activeCategory && activeCategory.subcategories.length > 0) || quickHubs.length > 0) && (
          <nav aria-label="Specific board categories" className="mt-3 flex flex-wrap items-center gap-1.5 sm:mt-4">
            {activeCategory && activeCategory.subcategories.length > 0 && (
              <>
                <Link
                  href={`/shop/${activeCategory.slug}`}
                  className={
                    !lockedSubcategoryId
                      ? "rounded-full bg-ink px-3 py-1.5 text-caption font-semibold text-page"
                      : "rounded-full bg-subtle/75 px-3 py-1.5 text-caption font-medium text-ink transition-colors hover:bg-subtle"
                  }
                >
                  All {activeCategory.name}
                </Link>
                {activeCategory.subcategories.map((sub) => {
                  const active = lockedSubcategoryId === sub.id;
                  return (
                    <Link
                      key={sub.id}
                      href={`/shop/${activeCategory.slug}/${sub.id}`}
                      className={
                        active
                          ? "rounded-full bg-ink px-3 py-1.5 text-caption font-semibold text-page"
                          : "rounded-full bg-subtle/75 px-3 py-1.5 text-caption font-medium text-ink transition-colors hover:bg-subtle"
                      }
                    >
                      {sub.name}
                    </Link>
                  );
                })}
              </>
            )}
            {quickHubs.map((hub) => (
              <Link
                key={hub.href}
                href={hub.href}
                className="rounded-full bg-[var(--pm-paper-soft)]/80 px-3 py-1.5 text-caption font-medium text-[var(--pm-paper-ink)] transition-opacity hover:opacity-85"
              >
                {hub.label}
              </Link>
            ))}
          </nav>
        )}
      </header>

      {campaignPoster && (
        <CategoryCampaignBanner
          poster={campaignPoster}
          hrefOverride={campaignPoster.href === pathname ? null : campaignPoster.href}
          className="mb-5 sm:mb-7"
        />
      )}

      <div className="sticky top-[var(--pm-header-h)] z-30 -mx-md flex items-center gap-2 border-b border-line bg-page px-md py-2 sm:static sm:mx-0 sm:border-0 sm:bg-transparent sm:px-0 sm:py-0 sm:pb-5 lg:justify-between">
        <button
          type="button"
          onClick={() => setDrawerOpen(true)}
          className="inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-md border border-line-strong bg-surface px-4 text-body-sm font-medium text-ink transition-colors hover:border-ink/45 hover:bg-subtle lg:hidden"
        >
          <SlidersHorizontal className="size-4" aria-hidden />
          Filters
          {chips.length > 0 && <span className="tabular rounded-full bg-primary px-1.5 text-caption leading-4 text-onprimary">{chips.length}</span>}
        </button>

        <p className="hidden text-body-sm text-muted lg:block">
          Showing <span className="tabular font-semibold text-ink">{results.length}</span> of{" "}
          <span className="tabular font-semibold text-ink">{total}</span> {total === 1 ? "product" : "products"}
        </p>

        <label className="relative flex h-11 flex-1 items-center gap-2 rounded-md border border-line-strong bg-surface px-3 lg:h-10 lg:flex-initial lg:min-w-[14rem]">
          <span className="text-caption font-medium text-muted lg:inline hidden">Sort:</span>
          <span className="sr-only lg:hidden">Sort</span>
          <select
            aria-label="Sort products"
            value={sort}
            onChange={(event) => push(filters, event.target.value as SortKey, 1)}
            className="h-full w-full appearance-none bg-transparent pr-6 text-body-sm text-ink focus:outline-none"
          >
            {SORT_OPTIONS.map((option) => (
              <option key={option.value} value={option.value} disabled={!option.available}>
                {option.label}
              </option>
            ))}
          </select>
          <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden />
        </label>
      </div>

      <div className="grid gap-6 pt-4 sm:gap-10 sm:pt-8 lg:grid-cols-[14rem_minmax(0,1fr)] lg:gap-8 xl:grid-cols-[15rem_minmax(0,1fr)] xl:gap-10">
        <aside className="hidden lg:block">
          <div className="sticky top-28">
            <FilterPanel
              filters={filters}
              sort={sort}
              lockedCategoryId={lockedCategoryId}
              lockedSubcategoryId={lockedSubcategoryId}
              onChange={(next) => push(next, sort, 1)}
              onClear={clearAll}
            />
          </div>
        </aside>

        <div className="min-w-0">
          {chips.length > 0 && (
            <ul className="no-scrollbar -mx-md flex items-center gap-2 overflow-x-auto px-md pb-4 sm:mx-0 sm:flex-wrap sm:px-0 sm:pb-8">
              {chips.map((chip) => (
                <li key={chip.label} className="shrink-0">
                  <Link
                    href={chip.href}
                    prefetch={false}
                    aria-label={`Remove ${chip.label} filter`}
                    className="pm-paper-slip inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-full px-3 text-caption font-medium transition-opacity hover:opacity-85 lg:h-8"
                  >
                    {chip.label}
                    <X className="size-3" aria-hidden />
                  </Link>
                </li>
              ))}
              <li className="shrink-0">
                <button
                  type="button"
                  onClick={clearAll}
                  className="inline-flex h-9 items-center whitespace-nowrap rounded-md px-2 text-caption font-medium text-muted underline decoration-line-strong underline-offset-4 hover:text-ink lg:h-8"
                >
                  Clear all
                </button>
              </li>
            </ul>
          )}

          {results.length === 0 ? (
            <EmptyState
              title="No products match these filters"
              body="Try widening the size or series selection. Every board is made to order, so a size that is not listed can still be quoted."
              action={{ label: "Clear filters", onClick: clearAll }}
            />
          ) : (
            <>
              <h2 className="sr-only">Products</h2>
              <div className="grid grid-cols-2 gap-x-3 gap-y-6 sm:gap-x-4 sm:gap-y-8 md:grid-cols-3 lg:grid-cols-4">
                {results.map((product, index) => (
                  <ProductCard key={product.slug} product={product} priority={index < 4} onQuickView={setQuick} />
                ))}
              </div>
              <Pagination page={page} pageCount={pageCount} onChange={(next) => push(filters, sort, next)} />
            </>
          )}

          <div className="mt-12 flex flex-wrap items-center justify-between gap-4 border-t border-line pt-6">
            <p className="max-w-reading text-caption leading-relaxed text-muted">
              Every board on this page is available as a single unit, in the sizes listed on the product page.
            </p>
            <ButtonLink href="/shop" variant="secondary" size="sm">
              Browse the full catalogue
            </ButtonLink>
          </div>

          <nav aria-label="Other categories" className="mt-8 flex flex-wrap gap-x-5 gap-y-2">
            {categories
              .filter((category) => category.id !== lockedCategoryId)
              .map((category) => (
                <Link
                  key={category.id}
                  href={`/shop/${category.slug}`}
                  prefetch={false}
                  className="text-caption text-muted underline decoration-line-strong underline-offset-4 hover:text-ink"
                >
                  {category.name}
                </Link>
              ))}
          </nav>
        </div>
      </div>

      <FilterDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        filters={filters}
        sort={sort}
        lockedCategoryId={lockedCategoryId}
        lockedSubcategoryId={lockedSubcategoryId}
        onChange={(next) => push(next, sort, 1)}
        onClear={clearAll}
      />

      <QuickView product={quick} open={quick !== null} onClose={() => setQuick(null)} />
    </div>
  );
}

function filterChips(
  filters: ProductFilterState,
  sort: SortKey,
  basePath: string,
  lockedCategoryId?: string | null,
  lockedSubcategoryId?: string | null
): { label: string; href: string }[] {
  const chips: { label: string; href: string }[] = [];
  // Same rule as push(): a category already in the path never repeats in the query.
  const href = (patch: Partial<ProductFilterState>) => {
    const next = { ...filters, ...patch };
    return `${basePath}${filtersToQuery(
      {
        ...next,
        categoryId: lockedCategoryId ? null : next.categoryId,
        subcategoryId: lockedSubcategoryId ? null : next.subcategoryId
      },
      sort,
      1
    )}`;
  };

  const seriesLabels = new Map(seriesList.map((series) => [series.id, series.name]));
  const sizeLabels = new Map(allSizes().map((size) => [size.id, size.label]));

  if (filters.query) chips.push({ label: `“${filters.query}”`, href: href({ query: "" }) });
  for (const id of filters.seriesIds) {
    chips.push({
      label: seriesLabels.get(id) ?? id,
      href: href({ seriesIds: filters.seriesIds.filter((item) => item !== id) })
    });
  }
  for (const id of filters.sizeIds) {
    chips.push({
      label: sizeLabels.get(id) ?? id,
      href: href({ sizeIds: filters.sizeIds.filter((item) => item !== id) })
    });
  }
  if (filters.boardType !== "any") {
    chips.push({
      label: filters.boardType === "non-magnetic" ? "Non-magnetic" : filters.boardType === "magnetic" ? "Magnetic" : "Ceramic",
      href: href({ boardType: "any" })
    });
  }
  if (filters.surfaceKind !== "any") {
    const labels: Record<string, string> = { marker: "Marker", chalk: "Chalk", "pin-up": "Pin-up", other: "Other" };
    chips.push({ label: labels[filters.surfaceKind] ?? filters.surfaceKind, href: href({ surfaceKind: "any" }) });
  }
  if (filters.magnetic !== "any") {
    chips.push({ label: filters.magnetic === "yes" ? "Magnetic" : "Non-magnetic", href: href({ magnetic: "any" }) });
  }
  if (filters.doubleSided !== "any") {
    chips.push({ label: filters.doubleSided === "yes" ? "Both side" : "Single side", href: href({ doubleSided: "any" }) });
  }
  if (filters.availability !== "any") {
    chips.push({
      label: filters.availability === "in_stock" ? "Ready to ship" : "Quoted on request",
      href: href({ availability: "any" })
    });
  }
  if (filters.priceBand) {
    chips.push({ label: BAND_LABELS.get(filters.priceBand) ?? filters.priceBand, href: href({ priceBand: null }) });
  }
  return chips;
}
