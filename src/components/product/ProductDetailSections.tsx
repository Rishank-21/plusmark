"use client";

import Link from "next/link";
import { useMemo } from "react";
import { Ruler } from "lucide-react";
import { formatDimension, formatInr, variantLabel } from "@/lib/format";
import { buildProductDetailContent } from "@/lib/product-details";
import { DEMO_PRICING_ENABLED } from "@/lib/config";
import type { Product, Variant } from "@/types";

/**
 * Expandable details body used inside the PDP's "Product Details & Specifications"
 * accordion so extended descriptions, specs, and dimension tables stay tucked away
 * until the shopper wants to read them.
 */
export function ProductDetailSections({
  product,
  selectedVariant,
  onOpenSizeGuide,
  skipLeadParagraph = false,
  layout = "wide"
}: {
  product: Product;
  selectedVariant?: Variant | null;
  onOpenSizeGuide?: () => void;
  skipLeadParagraph?: boolean;
  layout?: "stacked" | "wide";
}) {
  const content = useMemo(
    () => buildProductDetailContent(product, selectedVariant),
    [product, selectedVariant]
  );

  const rawParagraphs = skipLeadParagraph ? content.description.slice(1) : content.description;
  const paragraphs = rawParagraphs.length > 0 ? rawParagraphs : content.description;
  const hasSizes = product.variants.some((v) => (v.packQty ?? 1) === 1);

  if (paragraphs.length === 0 && content.specs.length === 0 && !hasSizes) return null;

  return (
    <div
      id="product-details"
      className={
        layout === "wide" && paragraphs.length > 0 && content.specs.length > 0
          ? "scroll-mt-28 grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] lg:items-start lg:gap-12 text-body-sm"
          : "scroll-mt-28 flex flex-col gap-5 text-body-sm"
      }
    >
      {(paragraphs.length > 0 || (hasSizes && onOpenSizeGuide)) && (
        <div className="flex min-w-0 flex-col gap-4">
          {paragraphs.length > 0 && (
            <div className="max-w-[58ch] space-y-2.5 leading-relaxed text-ink/90 sm:text-body">
              {paragraphs.map((paragraph, index) => (
                <p key={index}>{paragraph}</p>
              ))}
            </div>
          )}

          {hasSizes && onOpenSizeGuide && (
            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 pt-1">
              <button
                type="button"
                onClick={onOpenSizeGuide}
                className="inline-flex items-center gap-1.5 text-caption font-semibold text-ink underline decoration-line-strong underline-offset-4 hover:decoration-ink"
              >
                <Ruler className="size-3.5" aria-hidden />
                View all sizes, dimensions & SKUs
              </button>
              <Link
                href={`/contact?product=${encodeURIComponent(product.slug)}`}
                className="text-caption text-muted underline decoration-line-strong underline-offset-4 hover:text-ink"
              >
                Request custom size
              </Link>
            </div>
          )}
        </div>
      )}

      {content.specs.length > 0 && (
        <div className="min-w-0">
          <dl className="divide-y divide-line border-y border-line">
            {content.specs.map((row) => (
              <div
                key={row.term}
                className="grid grid-cols-[7.5rem_minmax(0,1fr)] items-baseline gap-4 py-2.5 text-caption sm:grid-cols-[9rem_minmax(0,1fr)] sm:text-body-sm"
              >
                <dt className="font-medium text-muted">{row.term}</dt>
                <dd className="min-w-0 font-medium text-ink">{row.detail}</dd>
              </div>
            ))}
          </dl>
        </div>
      )}
    </div>
  );
}

export function ProductSizeGuideTable({
  product,
  selectedId,
  onSelect
}: {
  product: Product;
  selectedId: string | null;
  onSelect?: (variant: Variant) => void;
}) {
  const variants = product.variants.filter((item) => (item.packQty ?? 1) === 1);

  return (
    <div className="flex flex-col gap-4">
      <div className="overflow-x-auto rounded-lg border border-line">
        <table className="w-full border-collapse text-left text-body-sm">
          <thead>
            <tr className="border-b border-line bg-subtle/60 text-caption font-semibold uppercase tracking-[0.06em] text-muted">
              <th scope="col" className="px-3.5 py-2.5">Size</th>
              <th scope="col" className="px-3.5 py-2.5">Dimensions</th>
              <th scope="col" className="px-3.5 py-2.5">SKU</th>
              {DEMO_PRICING_ENABLED && !product.enquiryOnly && (
                <th scope="col" className="px-3.5 py-2.5 text-right">Price</th>
              )}
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {variants.map((variant) => {
              const selected = variant.id === selectedId;
              const dim = formatDimension(variant.size.widthCm, variant.size.heightCm);
              return (
                <tr
                  key={variant.id}
                  className={selected ? "bg-subtle/45 font-medium text-ink" : "bg-surface text-ink"}
                >
                  <td className="px-3.5 py-2.5">
                    {onSelect && variant.available ? (
                      <button
                        type="button"
                        onClick={() => onSelect(variant)}
                        className="font-medium text-ink underline decoration-line-strong underline-offset-4 hover:decoration-ink"
                      >
                        {variantLabel(variant)}
                      </button>
                    ) : (
                      <span>
                        {variantLabel(variant)}
                        {!variant.available && <span className="pl-1.5 text-caption text-muted">(Unavailable)</span>}
                      </span>
                    )}
                  </td>
                  <td className="tabular whitespace-nowrap px-3.5 py-2.5 text-muted">{dim}</td>
                  <td className="tabular whitespace-nowrap px-3.5 py-2.5 text-caption text-muted">{variant.sku}</td>
                  {DEMO_PRICING_ENABLED && !product.enquiryOnly && (
                    <td className="tabular whitespace-nowrap px-3.5 py-2.5 text-right font-medium text-ink">
                      {variant.priceInr !== null ? formatInr(variant.priceInr) : "On request"}
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="text-caption leading-relaxed text-muted">
        Need a non-standard dimension? Boards are cut to order at our Ahmedabad works —{" "}
        <Link
          href={`/contact?product=${encodeURIComponent(product.slug)}`}
          className="font-medium text-ink underline decoration-line-strong underline-offset-4"
        >
          request a custom size quote
        </Link>
        .
      </p>
    </div>
  );
}
