"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { getLiveCollections } from "@/components/static/collection-data";
import { ProductImage } from "@/components/ui/ProductImage";
import { useCatalogRevision } from "@/lib/backend/use-catalog-revision";
import { classNames } from "@/lib/format";
import type { MediaAsset } from "@/types";

export type BrowseCollection = {
  slug: string;
  name: string;
  kind: string;
  blurb: string;
  count: number;
  media: MediaAsset | null;
  productName: string;
  categoryId?: string;
};

const KINDS = ["All", "Collection", "Series"] as const;
type Kind = (typeof KINDS)[number];

export function CollectionBrowser({ items: initialItems }: { items: BrowseCollection[] }) {
  const rev = useCatalogRevision();
  const [kind, setKind] = useState<Kind>("All");

  const items = useMemo<BrowseCollection[]>(() => {
    if (rev === 0) return initialItems.filter((c) => c.count > 0);
    return getLiveCollections()
      .map((collection) => {
        const selected = collection.select();
        const lead = selected.find((product) => product.media.length > 0);
        return {
          slug: collection.slug,
          name: collection.name,
          kind: collection.kind,
          blurb: collection.blurb,
          count: selected.length,
          media: collection.image ?? lead?.media[0] ?? null,
          productName: lead?.name ?? collection.name,
          categoryId: lead?.categoryId
        };
      })
      .filter((c) => c.count > 0);
  }, [rev, initialItems]);

  const counts = useMemo(() => {
    const map: Record<Kind, number> = { All: items.length, Collection: 0, Series: 0 };
    for (const item of items) {
      if (item.kind === "Collection") map.Collection += 1;
      else map.Series += 1;
    }
    return map;
  }, [items]);

  const showFilterTabs = counts.Collection > 0 && counts.Series > 0;
  const visible = kind === "All" ? items : items.filter((item) => item.kind === kind);

  return (
    <>
      {showFilterTabs && (
        <div className="sticky top-[var(--pm-header-h)] z-30 border-b border-line bg-page lg:border-0">
          <div className="pm-shell">
            <div className="no-scrollbar flex flex-nowrap gap-x-4 overflow-x-auto text-[0.8125rem] sm:gap-x-6 sm:text-body-sm" role="group" aria-label="Filter by Collection or Series">
              {KINDS.map((option) => {
                const active = option === kind;
                return (
                  <button
                    key={option}
                    type="button"
                    onClick={() => setKind(option)}
                    aria-pressed={active}
                    className={classNames(
                      "relative -mb-px flex h-11 shrink-0 items-center gap-1.5 border-b-2 px-1 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary sm:h-auto sm:py-4",
                      active ? "border-navy font-medium text-ink" : "border-transparent text-muted hover:text-ink"
                    )}
                  >
                    {option}
                    <span className="tabular text-caption text-muted">{counts[option]}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      <section className="bg-page py-8 lg:py-16" aria-labelledby="collections-list-heading">
        <div className="pm-shell">
          <div className="mb-5 flex flex-wrap items-baseline justify-between gap-3 sm:mb-8">
            <h2 id="collections-list-heading" className="font-display text-[1.375rem] font-extrabold leading-7 text-ink sm:text-h2 sm:leading-[1.15]">
              {kind === "All" ? "Collections & Series" : `${kind}s`}
            </h2>
            <p aria-live="polite" className="tabular text-caption text-muted">
              {visible.length} of {items.length}
            </p>
          </div>

          <ul className="grid grid-cols-2 gap-x-3 gap-y-6 sm:gap-x-6 sm:gap-y-10 lg:grid-cols-3 xl:grid-cols-4 xl:gap-x-8">
            {visible.map((collection) => (
              <li key={collection.slug}>
                <Link href={`/collections/${collection.slug}`} className="group flex h-full flex-col">
                  <div className="aspect-[4/3] overflow-hidden rounded-lg bg-surface">
                    {collection.media && (
                      <ProductImage
                        asset={collection.media}
                        name={collection.productName}
                        categoryId={collection.categoryId}
                        sizes="(max-width: 639px) 46vw, (max-width: 1023px) 31vw, 23vw"
                        className="size-full object-contain p-3"
                      />
                    )}
                  </div>
                  <p className="mt-4 text-[0.6875rem] font-medium uppercase tracking-[0.12em] text-muted">
                    {collection.kind}
                  </p>
                  <h3 className="mt-1 text-[1.0625rem] font-medium leading-snug text-ink group-hover:text-primary-strong">
                    {collection.name}
                  </h3>
                  <p className="mt-1 line-clamp-2 text-[0.8125rem] leading-relaxed text-muted">{collection.blurb}</p>
                  <span className="mt-3 flex items-center gap-2 text-caption text-muted">
                    <span className="tabular">{collection.count} items</span>
                    <ArrowRight
                      className="size-3.5 text-primary transition-transform group-hover:translate-x-0.5"
                      aria-hidden
                    />
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </section>
    </>
  );
}
