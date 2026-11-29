"use client";

import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { useStorefrontTheme } from "@/components/layout/StorefrontThemeProvider";
import { ProductImage } from "@/components/ui/ProductImage";
import { products, seriesList } from "@/lib/catalog";
import { buildCollectionSeriesCards, type CollectionSeriesCard } from "@/lib/collection-cards";
import { classNames, formatCount, formatInr } from "@/lib/format";

export function ShopByCollection({ items }: { items?: CollectionSeriesCard[] }) {
  const { mode } = useStorefrontTheme();
  const cards = items ?? buildCollectionSeriesCards(seriesList, products);

  if (cards.length === 0) return null;

  return (
    <section className="border-b border-line bg-surface py-10 sm:py-12 lg:py-16" aria-labelledby="collections-heading">
      <div className="pm-shell">
        <header className="mb-6 flex flex-wrap items-center justify-between gap-3 sm:mb-8">
          <h2
            id="collections-heading"
            className="font-display text-[1.25rem] font-extrabold leading-tight tracking-[-0.015em] text-ink sm:text-[1.4375rem]"
          >
            Shop by Collection & Series
          </h2>
          <Link
            href="/collections"
            className="-my-1.5 inline-flex min-h-11 items-center gap-1.5 text-body-sm font-medium text-ink underline-offset-4 hover:underline lg:my-0 lg:min-h-0"
          >
            View all {cards.length}
            <ArrowRight className="size-4" aria-hidden />
          </Link>
        </header>

        <div className="grid grid-cols-2 gap-x-4 gap-y-8 sm:gap-x-6 lg:grid-cols-4 lg:gap-8">
          {cards.map((card) => (
            <Link
              key={card.slug}
              href={`/collections/${card.slug}`}
              className="group flex min-w-0 flex-col items-center bg-transparent text-center"
            >
              <div
                className={classNames(
                  "relative aspect-[5/4] w-full overflow-hidden sm:aspect-[4/5]",
                  mode === "dark" ? "rounded-xl bg-white p-4 sm:p-6" : "bg-transparent p-2 sm:p-4"
                )}
              >
                <ProductImage
                  asset={card.image}
                  name={card.imageProductName}
                  categoryId={card.imageCategoryId}
                  sizes="(max-width: 639px) 46vw, (max-width: 1023px) 46vw, 23vw"
                  className={classNames(
                    "size-full object-contain transition-transform duration-500 ease-out group-hover:scale-[1.03]",
                    mode !== "dark" && "mix-blend-multiply"
                  )}
                />
              </div>

              <div className="flex flex-1 flex-col items-center pt-3 sm:pt-4">
                <span className="text-[0.625rem] font-medium uppercase tracking-[0.12em] text-muted">
                  {card.kindLabel}
                </span>
                <h3 className="mt-1 text-[0.6875rem] font-semibold uppercase tracking-[0.12em] text-ink underline-offset-4 group-hover:underline sm:text-[0.75rem]">
                  {card.name}
                </h3>

                <p className="mt-1 line-clamp-1 max-w-[26ch] text-[0.75rem] leading-snug text-muted sm:text-[0.8125rem]">
                  {card.surfaceSummary}
                </p>

                <p className="mt-1.5 text-[0.8125rem] font-normal tabular-nums text-ink sm:text-[0.875rem]">
                  {card.minPriceInr !== null ? `From ${formatInr(card.minPriceInr)}` : "Price on request"}
                </p>

                <span className="mt-3 inline-flex items-center border border-line-strong px-3 py-1 text-[0.625rem] font-medium uppercase tracking-[0.12em] text-muted transition-colors group-hover:border-ink group-hover:text-ink">
                  {formatCount("models", card.productCount, "model")}
                </span>
              </div>
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}
