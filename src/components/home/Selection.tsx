"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { ProductCard } from "@/components/commerce/ProductCard";
import { QuickView } from "@/components/commerce/QuickView";
import { useCatalogRevision } from "@/lib/backend/use-catalog-revision";
import { buildHomeSelections } from "@/lib/home-sections";
import { classNames } from "@/lib/format";
import type { Product } from "@/types";

export function Selection({
  products: initialProducts,
  heading,
  lead,
  id,
  tone = "canvas",
  showCustomSizeNote = true,
  showDivider = true
}: {
  products: Product[];
  heading: string;
  lead: string;
  id: string;
  tone?: "canvas" | "surface";
  showCustomSizeNote?: boolean;
  showDivider?: boolean;
}) {
  const rev = useCatalogRevision();
  const [quick, setQuick] = useState<Product | null>(null);
  const headingId = `selection-${id}`;

  const products = useMemo(() => {
    if (rev === 0 || (id !== "featured" && id !== "more")) return initialProducts;
    const selections = buildHomeSelections();
    return id === "featured" ? selections.featured : selections.more;
  }, [rev, id, initialProducts]);

  if (products.length === 0) return null;

  return (
    <section
      className={classNames(
        "py-10 sm:py-12 lg:py-16",
        showDivider && "border-t border-line",
        tone === "surface" ? "bg-surface" : "bg-page"
      )}
      aria-labelledby={headingId}
    >
      <div className="pm-shell">
        <header className="mb-5 flex flex-wrap items-end justify-between gap-3 sm:mb-7 sm:gap-4">
          <div className="flex flex-col gap-1.5 sm:gap-2">
            <h2 id={headingId} className="font-display text-[1.375rem] font-extrabold leading-7 text-ink sm:text-h2 sm:leading-[1.15]">{heading}</h2>
            {lead && <p className="line-clamp-2 max-w-[58ch] text-body-sm leading-relaxed text-muted sm:line-clamp-none">{lead}</p>}
          </div>
          <Link href="/shop" className="-my-2 inline-flex min-h-11 items-center gap-2 text-body-sm font-medium text-ink underline-offset-4 hover:underline lg:my-0 lg:min-h-0">
            View all products
            <ArrowRight className="size-4" aria-hidden />
          </Link>
        </header>

        <div className="grid grid-cols-2 gap-x-3 gap-y-6 sm:gap-x-4 sm:gap-y-8 md:grid-cols-3 lg:grid-cols-5 lg:gap-x-5">
          {products.map((product, index) => (
            <ProductCard key={product.slug} product={product} priority={index < 5} onQuickView={setQuick} />
          ))}
        </div>

        {showCustomSizeNote && (
          <div className="mt-6 flex flex-wrap items-center justify-between gap-3 pt-5 sm:mt-8 sm:gap-4 sm:pt-6">
            <p className="text-caption text-muted sm:text-body-sm">Looking for a size that is not listed? Boards are cut to order.</p>
            <Link
              href="/contact"
              className="pm-paper-slip inline-flex h-11 items-center rounded-full px-5 text-body-sm font-medium transition-opacity hover:opacity-85"
            >
              Ask about a custom size
            </Link>
          </div>
        )}
      </div>

      <QuickView product={quick} open={Boolean(quick)} onClose={() => setQuick(null)} />
    </section>
  );
}
