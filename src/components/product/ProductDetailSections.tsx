"use client";

import Link from "next/link";
import { useMemo } from "react";
import { Ruler } from "lucide-react";
import { formatDimension, formatInr, variantLabel } from "@/lib/format";
import { buildProductDetailContent } from "@/lib/product-details";
import { DEMO_PRICING_ENABLED, GST_INCLUSIVE_LABEL, PRICES_INCLUDE_GST } from "@/lib/config";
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
  const highlights = product.highlights ?? [];
  const hasSizes = product.variants.some((v) => (v.packQty ?? 1) === 1);

  if (paragraphs.length === 0 && highlights.length === 0 && content.specs.length === 0 && !hasSizes) return null;

  return (
    <div
      id="product-details"
      className={
        layout === "wide" && (paragraphs.length > 0 || highlights.length > 0) && content.specs.length > 0
          ? "scroll-mt-28 grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] lg:items-start lg:gap-12 text-body-sm"
          : "scroll-mt-28 flex flex-col gap-5 text-body-sm"
      }
    >
      {(paragraphs.length > 0 || highlights.length > 0 || (hasSizes && onOpenSizeGuide)) && (
        <div className="flex min-w-0 flex-col gap-4">
          {paragraphs.length > 0 && (
            <div className="max-w-[58ch] space-y-2.5 leading-relaxed text-ink/90 sm:text-body">
              {paragraphs.map((paragraph, index) => (
                <p key={index}>{paragraph}</p>
              ))}
            </div>
          )}

          {highlights.length > 0 && (
            <div className="max-w-[58ch] space-y-2 pt-1">
              <h3 className="text-caption font-semibold uppercase tracking-[0.08em] text-muted">Key highlights</h3>
              <ul className="space-y-1.5 text-body-sm leading-relaxed text-ink/85">
                {highlights.map((item, idx) => (
                  <li key={idx} className="flex items-start gap-2">
                    <span className="mt-[0.48rem] size-1.5 shrink-0 rounded-full bg-primary" aria-hidden />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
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
          <dl className="flex flex-col gap-1">
            {content.specs.map((row) => (
              <div
                key={row.term}
                className="grid grid-cols-[7.5rem_minmax(0,1fr)] items-baseline gap-4 rounded-xl px-3.5 py-2.5 text-caption odd:bg-surface/80 sm:grid-cols-[9rem_minmax(0,1fr)] sm:text-body-sm"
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
  const showPriceColumn =
    DEMO_PRICING_ENABLED &&
    !product.enquiryOnly &&
    variants.some((item) => item.priceInr !== null && item.priceMode !== "on_request");

  return (
    <div className="flex flex-col gap-4">
      <div className="overflow-x-auto rounded-2xl bg-subtle/40 p-1.5">
        <table className="w-full border-collapse text-left text-body-sm">
          <thead>
            <tr className="text-caption font-semibold uppercase tracking-[0.06em] text-muted">
              <th scope="col" className="px-3.5 py-2.5">Size</th>
              <th scope="col" className="px-3.5 py-2.5">Dimensions</th>
              <th scope="col" className="px-3.5 py-2.5">SKU</th>
              {showPriceColumn && (
                <th scope="col" className="px-3.5 py-2.5 text-right">
                  Price ({PRICES_INCLUDE_GST ? GST_INCLUSIVE_LABEL : "excl. GST"})
                </th>
              )}
            </tr>
          </thead>
          <tbody>
            {variants.map((variant) => {
              const selected = variant.id === selectedId;
              const dim = formatDimension(variant.size.widthCm, variant.size.heightCm);
              const variantPrice = variant.priceMode !== "on_request" ? variant.priceInr : null;
              return (
                <tr
                  key={variant.id}
                  className={selected ? "rounded-xl bg-surface font-medium text-ink shadow-sm" : "odd:bg-surface/65 text-ink"}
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
                  {showPriceColumn && (
                    <td className="tabular whitespace-nowrap px-3.5 py-2.5 text-right font-medium text-ink">
                      {variantPrice !== null ? formatInr(variantPrice) : "On request"}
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
