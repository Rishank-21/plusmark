import { classNames } from "@/lib/format";
import { formatInr } from "@/lib/format";
import { DEMO_PRICING_ENABLED } from "@/lib/config";
import { computeDiscountPercent } from "@/lib/discount";
import { DemoBadge } from "@/components/ui/Badge";
import type { Product, Variant } from "@/types";

/**
 * Renders a variant price, or the honest "Price on request" state. Plusmark
 * quotes per series, size and quantity, so a missing figure is normal — not an
 * error to paper over with a number.
 */
export function Price({
  product,
  variant,
  size = "md",
  showDemoBadge = true,
  className
}: {
  product: Product;
  variant?: Variant | null;
  size?: "sm" | "md" | "lg" | "xl";
  showDemoBadge?: boolean;
  className?: string;
}) {
  const amount = variant ? variant.priceInr : firstPrice(product);
  const onRequest = amount === null || !DEMO_PRICING_ENABLED;

  const scale = size === "xl" ? "text-[2.125rem] leading-none" : size === "lg" ? "text-price" : size === "sm" ? "text-body-sm" : "text-h4";

  if (onRequest) {
    return (
      <span className={classNames("inline-flex items-center gap-2", scale, className)}>
        <span className={classNames(size === "xl" ? "text-[2rem]" : "text-body-sm", "font-medium text-muted")}>Price on request</span>
      </span>
    );
  }

  return (
    <span className={classNames("inline-flex flex-wrap items-baseline gap-2", scale, className)}>
      <span className="tabular font-medium text-ink">{formatInr(amount)}</span>
      <span className={classNames(size === "xl" ? "text-[1rem]" : "text-caption", "text-muted")}>+ GST</span>
      {showDemoBadge && <DemoBadge label="Demo price" className={size === "xl" ? "text-[0.8125rem]" : undefined} />}
    </span>
  );
}

function resolvePriceAndCompareAt(product: Product, variant?: Variant | null) {
  const singleFixed = product.variants.filter((v) => (v.packQty ?? 1) === 1 && v.priceInr !== null);
  const availableFixed = singleFixed.filter((v) => v.available);
  const pool = availableFixed.length > 0 ? availableFixed : singleFixed;
  const lowestVariant = pool.reduce<Variant | null>((best, cur) => {
    if (!best || (cur.priceInr ?? Infinity) < (best.priceInr ?? Infinity)) return cur;
    return best;
  }, null);

  const target = variant ?? lowestVariant;
  const amount = target?.priceInr ?? null;
  const compareAt = target?.compareAtInr ?? null;
  const discountPct = computeDiscountPercent(amount, compareAt);
  const multipleSizes = !variant && new Set(singleFixed.map((v) => v.priceInr)).size > 1;

  return { amount, compareAt, discountPct, multipleSizes };
}

export function PriceRange({
  product,
  variant,
  size = "md",
  className
}: {
  product: Product;
  variant?: Variant | null;
  size?: "md" | "lg";
  className?: string;
}) {
  const { amount, compareAt, discountPct, multipleSizes } = resolvePriceAndCompareAt(product, variant);
  if (amount === null || !DEMO_PRICING_ENABLED || product.enquiryOnly) {
    return (
      <span className={classNames(size === "lg" ? "text-body" : "text-caption", "font-medium text-muted", className)}>
        Price on request
      </span>
    );
  }
  return (
    <span className={classNames("inline-flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5", className)}>
      {multipleSizes && (
        <span className={classNames(size === "lg" ? "text-[0.6875rem] sm:text-caption" : "text-caption", "text-muted")}>
          From
        </span>
      )}
      <span className="inline-flex items-baseline gap-1 whitespace-nowrap">
        <span
          className={classNames(
            size === "lg" ? "text-[0.9375rem] sm:text-[1.0625rem]" : "text-body-sm",
            "tabular font-semibold tracking-[-0.01em] text-ink"
          )}
        >
          {formatInr(amount)}
        </span>
        <span className={classNames(size === "lg" ? "text-[0.6875rem] sm:text-[0.75rem]" : "text-caption", "text-muted")}>
          + GST
        </span>
      </span>
      {compareAt !== null && discountPct >= 1 && (
        <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
          <span className="text-[0.6875rem] sm:text-caption tabular-nums text-muted line-through">
            {formatInr(compareAt)}
          </span>
          <span className="inline-flex items-center rounded-full bg-danger px-2 py-0.5 text-[0.625rem] sm:text-[0.6875rem] font-bold leading-none tracking-wide tabular-nums text-onprimary">
            -{discountPct}%
          </span>
        </span>
      )}
    </span>
  );
}

function firstPrice(product: Product): number | null {
  const v = product.variants.find((x) => x.priceInr !== null);
  return v?.priceInr ?? null;
}
