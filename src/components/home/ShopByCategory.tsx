"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { ArrowRight } from "lucide-react";
import { useStorefrontTheme } from "@/components/layout/StorefrontThemeProvider";
import { useCatalogRevision } from "@/lib/backend/use-catalog-revision";
import { categories, isStorefrontListed, products } from "@/lib/catalog";
import { buildShopCategoryItems, type ShopCategorySummary } from "@/lib/category-cards";
import { classNames } from "@/lib/format";
import { cloudinaryLoader, imageUrl, isCloudinaryPublicId } from "@/lib/media";
import { usePagedCarousel } from "@/lib/usePagedCarousel";

function deliveryProps(publicId: string) {
  return isCloudinaryPublicId(publicId) ? { loader: cloudinaryLoader } : { unoptimized: true as const };
}

function getVisibleCards(): 3 | 4 | 6 {
  if (typeof window === "undefined") return 6;
  if (window.innerWidth >= 1024) return 6;
  if (window.innerWidth >= 640) return 4;
  return 3;
}

export function ShopByCategory({
  items,
  totalProducts
}: {
  items?: ShopCategorySummary[];
  totalProducts?: number;
}) {
  const rev = useCatalogRevision();
  const resolvedItems = useMemo(
    () =>
      (rev > 0 || !items
        ? buildShopCategoryItems(categories, products, { includeUnpriced: true })
        : items
      ).filter((c) => c.productCount > 0),
    [rev, items]
  );
  const resolvedTotal = rev > 0 || totalProducts === undefined ? products.filter(isStorefrontListed).length : totalProducts;
  const { mode } = useStorefrontTheme();

  const [failedIds, setFailedIds] = useState<Record<string, boolean>>({});
  const [visibleCards, setVisibleCards] = useState<3 | 4 | 6>(6);

  useEffect(() => {
    const sync = () => setVisibleCards(getVisibleCards());
    sync();
    window.addEventListener("resize", sync);
    return () => window.removeEventListener("resize", sync);
  }, []);

  const photographed = resolvedItems.filter((c) => Boolean(c.image && !failedIds[c.image]));
  const canSlide = photographed.length > visibleCards;
  const cloneCount = canSlide ? Math.min(7, photographed.length) : 0;
  const trackItems = canSlide ? [...photographed, ...photographed.slice(0, cloneCount)] : photographed;

  const {
    trackRef,
    trackIndex,
    trackStyle,
    handleTrackTransitionEnd,
    containerInteractionProps
  } = usePagedCarousel({
    pageCount: canSlide ? photographed.length : 1,
    autoPlayMs: canSlide ? 2800 : 0,
    transitionMs: 1050,
    easing: "cubic-bezier(0.45, 0.05, 0.25, 1)",
    stepUnitExpr: "calc(100% / var(--pm-cat-vis, 6))",
    pauseOnHover: false
  });

  return (
    <section
      className="border-b border-line bg-surface py-5 sm:py-7"
      aria-labelledby="categories-heading"
      aria-roledescription="carousel"
    >
      <div className="pm-shell">
        <header className="mb-3.5 flex flex-wrap items-center justify-between gap-3 sm:mb-5">
          <h2
            id="categories-heading"
            className="scroll-mt-32 font-display text-[1.1875rem] font-extrabold leading-tight tracking-[-0.015em] text-ink sm:text-[1.3125rem]"
          >
            Shop by category
          </h2>
          <Link
            href="/shop"
            prefetch={false}
            className="-my-1.5 inline-flex min-h-11 items-center gap-1.5 text-caption font-medium text-ink underline-offset-4 hover:underline sm:text-body-sm lg:my-0 lg:min-h-0"
          >
            View all {resolvedTotal} products
            <ArrowRight className="size-3.5 sm:size-4" aria-hidden />
          </Link>
        </header>

        <div
          className="overflow-hidden [--pm-cat-vis:3.2] sm:[--pm-cat-vis:4.25] lg:[--pm-cat-vis:6.3] select-none touch-pan-y"
          {...containerInteractionProps}
        >
          <div
            ref={trackRef}
            onTransitionEnd={handleTrackTransitionEnd}
            className="pm-carousel-track flex w-full"
            style={canSlide ? trackStyle : undefined}
          >
            {trackItems.map((category, idx) => {
              const image = category.image!;
              const isClone = canSlide && idx >= photographed.length;
              const inWindow = !canSlide || (idx >= trackIndex && idx < trackIndex + visibleCards);
              return (
                <div
                  key={`${category.id}-${idx}`}
                  aria-hidden={!inWindow || isClone}
                  style={canSlide ? { flex: "0 0 calc(100% / var(--pm-cat-vis))" } : undefined}
                  className={classNames(
                    "min-w-0",
                    canSlide
                      ? "px-1.5 sm:px-2.5 lg:px-3"
                      : "w-1/3 px-1.5 sm:w-1/4 sm:px-2.5 lg:w-1/6 lg:px-3"
                  )}
                >
                  <Link
                    href={`/shop/${category.slug}`}
                    prefetch={false}
                    draggable={false}
                    tabIndex={inWindow && !isClone ? undefined : -1}
                    className="group flex flex-col items-center gap-2 rounded-md p-1 text-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                  >
                    <div
                      className={classNames(
                        "relative h-14 w-full sm:h-[4.25rem]",
                        mode === "dark" && "rounded-lg bg-white p-1.5"
                      )}
                    >
                      <Image
                        src={imageUrl(image, { fit: "scale", width: 320 })}
                        alt=""
                        fill
                        loading="eager"
                        decoding="sync"
                        draggable={false}
                        {...deliveryProps(image)}
                        sizes="(max-width: 639px) 110px, (max-width: 1023px) 160px, 190px"
                        onError={() => setFailedIds((prev) => ({ ...prev, [image]: true }))}
                        className={classNames(
                          "object-contain transition-transform duration-300 ease-out group-hover:scale-[1.04]",
                          mode !== "dark" && "mix-blend-multiply"
                        )}
                      />
                    </div>
                    <h3 className="line-clamp-2 font-display text-[0.75rem] font-semibold leading-snug text-ink underline-offset-4 group-hover:underline sm:text-[0.8125rem]">
                      {category.name}
                    </h3>
                  </Link>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
