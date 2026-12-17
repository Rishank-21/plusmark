"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { History, Sparkles, Trash2 } from "lucide-react";
import { ProductCard } from "@/components/commerce/ProductCard";
import { QuickView } from "@/components/commerce/QuickView";
import { classNames } from "@/lib/format";
import { useCart } from "@/state/cart";
import { useRecentlyViewed } from "@/state/recently-viewed";
import type { Product } from "@/types";

export function PersonalizedShelf({
  mode = "both",
  excludeSlug,
  maxItems = 10,
  tone = "canvas",
  compact = false
}: {
  mode?: "both" | "recommended" | "recent";
  excludeSlug?: string;
  maxItems?: number;
  tone?: "canvas" | "surface";
  compact?: boolean;
}) {
  const {
    hydrated,
    signedIn,
    recentlyViewedProducts,
    recommendedProducts,
    clearHistory
  } = useRecentlyViewed();
  const cart = useCart();
  const [quick, setQuick] = useState<Product | null>(null);

  const cartSlugs = useMemo(
    () => new Set(cart.views.map((v) => v.product.slug)),
    [cart.views]
  );

  const recentList = useMemo(
    () =>
      recentlyViewedProducts
        .filter((p) => p.slug !== excludeSlug)
        .slice(0, maxItems),
    [recentlyViewedProducts, excludeSlug, maxItems]
  );

  const recList = useMemo(
    () =>
      recommendedProducts
        .filter((p) => p.slug !== excludeSlug && !cartSlugs.has(p.slug))
        .slice(0, maxItems),
    [recommendedProducts, excludeSlug, cartSlugs, maxItems]
  );

  const showRecommended = (mode === "both" || mode === "recommended") && recList.length > 0;
  const showRecent = (mode === "both" || mode === "recent") && recentList.length > 0;

  if (!hydrated || (!showRecommended && !showRecent)) return null;

  return (
    <section
      aria-label="Personalized recommendations and recently viewed boards"
      className={classNames(
        "min-w-0 overflow-x-clip",
        compact ? "py-4" : "py-7 sm:py-10 lg:py-12",
        tone === "surface" ? "bg-surface" : "bg-page"
      )}
    >
      <div className={classNames(compact ? "space-y-6" : "pm-shell space-y-8 sm:space-y-10")}>
        {showRecommended && (
          <div>
            <div className="mb-3.5 flex flex-wrap items-center justify-between gap-2 sm:mb-5">
              <div className="flex items-center gap-2">
                <Sparkles className="size-4 text-primary" aria-hidden />
                <h2 className="font-display text-[1.125rem] font-extrabold text-ink sm:text-h3">
                  Picked for you
                </h2>
                <span className="rounded-full bg-subtle px-2.5 py-0.5 text-[0.6875rem] font-medium text-muted">
                  {signedIn ? "Synced to account" : "Based on views"}
                </span>
              </div>
              {!signedIn && (
                <Link
                  href="/login"
                  className="text-caption font-semibold text-primary hover:underline"
                >
                  Sign in to sync →
                </Link>
              )}
            </div>

            <div className="no-scrollbar flex snap-x gap-3 overflow-x-auto pb-2 md:grid md:grid-cols-3 md:gap-4 md:overflow-visible md:pb-0 lg:grid-cols-5">
              {recList.map((product) => (
                <div key={product.slug} className="w-[46vw] min-w-[165px] shrink-0 snap-start md:w-auto md:min-w-0">
                  <ProductCard product={product} onQuickView={setQuick} />
                </div>
              ))}
            </div>
          </div>
        )}

        {showRecent && (
          <div>
            <div className="mb-3.5 flex flex-wrap items-center justify-between gap-2 sm:mb-5">
              <div className="flex items-center gap-2">
                <History className="size-4 text-muted" aria-hidden />
                <h2 className="font-display text-[1.125rem] font-extrabold text-ink sm:text-h3">
                  Recently viewed
                </h2>
                <span className="rounded-full bg-subtle px-2 py-0.5 text-[0.6875rem] font-medium text-muted">
                  {recentList.length}
                </span>
              </div>
              <button
                type="button"
                onClick={() => void clearHistory()}
                className="inline-flex items-center gap-1 rounded-full bg-subtle/80 px-2.5 py-1 text-[0.6875rem] font-medium text-muted transition-colors hover:bg-subtle hover:text-ink"
              >
                <Trash2 className="size-3" aria-hidden />
                Clear
              </button>
            </div>

            <div className="no-scrollbar flex snap-x gap-3 overflow-x-auto pb-2 md:grid md:grid-cols-3 md:gap-4 md:overflow-visible md:pb-0 lg:grid-cols-5">
              {recentList.map((product) => (
                <div key={product.slug} className="w-[46vw] min-w-[165px] shrink-0 snap-start md:w-auto md:min-w-0">
                  <ProductCard product={product} onQuickView={setQuick} />
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      <QuickView product={quick} open={quick !== null} onClose={() => setQuick(null)} />
    </section>
  );
}
