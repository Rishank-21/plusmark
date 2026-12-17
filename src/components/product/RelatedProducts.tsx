"use client";

import { useId, useState } from "react";
import { ChevronDown } from "lucide-react";
import { ProductCard } from "@/components/commerce/ProductCard";
import { QuickView } from "@/components/commerce/QuickView";
import { classNames } from "@/lib/format";
import type { Product } from "@/types";

export function RelatedProducts({
  products,
  title,
  collapsible = false,
  embedded = false,
  subtitle
}: {
  products: Product[];
  title: string;
  collapsible?: boolean;
  embedded?: boolean;
  subtitle?: string;
}) {
  const [quick, setQuick] = useState<Product | null>(null);
  const [open, setOpen] = useState(!collapsible);
  const headingId = useId();
  const panelId = useId();
  if (products.length === 0) return null;

  const grid = (
    <div
      className={classNames(
        "no-scrollbar -mx-md flex snap-x snap-mandatory scroll-pl-md gap-3 overflow-x-auto px-md pb-1 sm:mx-0 sm:grid sm:scroll-pl-0 sm:grid-cols-2 sm:gap-x-4 sm:gap-y-8 sm:overflow-visible sm:px-0 sm:pb-0 md:grid-cols-3 lg:grid-cols-5 lg:gap-x-5",
        embedded ? "pt-1" : "pt-4 sm:pt-6"
      )}
    >
      {products.map((product) => (
        <div key={product.slug} className="w-[64%] shrink-0 snap-start sm:w-auto sm:min-w-0">
          <ProductCard product={product} onQuickView={setQuick} />
        </div>
      ))}
    </div>
  );

  if (embedded) {
    return (
      <div className="min-w-0 overflow-x-clip">
        {subtitle && <p className="pb-3 text-caption text-muted">{subtitle}</p>}
        {grid}
        <QuickView product={quick} open={quick !== null} onClose={() => setQuick(null)} />
      </div>
    );
  }

  if (collapsible) {
    return (
      <section aria-labelledby={headingId} className="pm-shell overflow-x-clip border-t border-line">
        <h2 id={headingId}>
          <button
            type="button"
            aria-expanded={open}
            aria-controls={panelId}
            onClick={() => setOpen((prev) => !prev)}
            className="group flex w-full items-center justify-between gap-4 py-5 text-left"
          >
            <span className="flex min-w-0 flex-col gap-0.5 sm:flex-row sm:items-baseline sm:gap-3">
              <span className="shrink-0 font-display text-body font-semibold text-ink sm:text-[1.125rem]">{title}</span>
              {subtitle && <span className="truncate text-caption text-muted">{subtitle}</span>}
            </span>
            <ChevronDown
              className={classNames(
                "size-4 shrink-0 text-muted transition-transform duration-200 group-hover:text-ink",
                open && "rotate-180"
              )}
              aria-hidden
            />
          </button>
        </h2>
        <div id={panelId} hidden={!open} className="pb-10 lg:pb-14">
          {grid}
        </div>
        <QuickView product={quick} open={quick !== null} onClose={() => setQuick(null)} />
      </section>
    );
  }

  return (
    <section aria-labelledby={headingId} className="pm-shell overflow-x-clip py-8 lg:py-12">
      <h2 id={headingId} className="font-display text-[1.25rem] font-bold leading-7 text-ink sm:text-h2 sm:leading-[1.15]">
        {title}
      </h2>
      {grid}
      <QuickView product={quick} open={quick !== null} onClose={() => setQuick(null)} />
    </section>
  );
}
