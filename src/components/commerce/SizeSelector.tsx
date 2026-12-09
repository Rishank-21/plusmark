"use client";

import { classNames, formatInr, variantLabel } from "@/lib/format";
import { Check, ChevronDown } from "lucide-react";
import { DEMO_PRICING_ENABLED } from "@/lib/config";
import type { Product, Variant } from "@/types";

export function SizeSelector({
  product,
  selectedId,
  onSelect,
  showPrice = true,
  showLegend = true,
  showHelper = true,
  layout = "chips",
  variants
}: {
  product: Product;
  selectedId: string | null;
  onSelect: (variant: Variant) => void;
  showPrice?: boolean;
  showLegend?: boolean;
  showHelper?: boolean;
  /** Compact surfaces (quick view) use a single select instead of chips. */
  layout?: "chips" | "select";
  variants?: Variant[];
}) {
  const options = variants ?? product.variants;

  if (layout === "select") {
    return (
      <label className="flex flex-col gap-2">
        <span className={classNames("text-[0.875rem] font-semibold uppercase tracking-[0.12em] text-muted", !showLegend && "sr-only")}>
          Choose a size
        </span>
        <div className="relative">
          <select
            value={selectedId ?? ""}
            onChange={(event) => {
              const variant = options.find((option) => option.id === event.target.value);
              if (variant) onSelect(variant);
            }}
            className="h-12 w-full appearance-none rounded-xl border-0 bg-subtle/70 pl-3.5 pr-10 text-body-sm text-ink transition-colors hover:bg-subtle focus-visible:bg-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/25"
          >
            {options.map((variant) => {
              const price =
                showPrice && variant.priceInr !== null && variant.priceMode !== "on_request" && DEMO_PRICING_ENABLED
                  ? ` — ${formatInr(variant.priceInr)}`
                  : "";
              return (
                <option key={variant.id} value={variant.id} disabled={!variant.available}>
                  {variantLabel(variant)}{price}{variant.available ? "" : " (unavailable)"}
                </option>
              );
            })}
          </select>
          <ChevronDown className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden />
        </div>
      </label>
    );
  }

  const compact = options.length > 6;
  const gridClass =
    options.length <= 1
      ? "flex flex-wrap gap-1.5"
      : options.length === 2
        ? "grid grid-cols-2 gap-1.5"
        : compact
          ? "grid grid-cols-3 gap-1 min-[420px]:grid-cols-4"
          : "grid grid-cols-2 gap-1.5 min-[360px]:grid-cols-3";

  return (
    <fieldset className="flex flex-col gap-2.5">
      <legend className={classNames("pb-1 text-[0.875rem] font-semibold uppercase tracking-[0.12em] text-muted", !showLegend && "sr-only")}>
        Choose a size
      </legend>
      <div className={gridClass}>
        {options.map((variant) => {
          const selected = variant.id === selectedId;
          return (
            <button
              key={variant.id}
              type="button"
              onClick={() => onSelect(variant)}
              aria-pressed={selected}
              disabled={!variant.available}
              className={classNames(
                "flex min-w-0 flex-col items-center justify-center rounded-full border-0 text-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2",
                compact ? "min-h-[1.875rem] px-2 py-1" : "min-h-[2.375rem] px-2.5 py-1.5",
                options.length <= 1 && "min-w-[7rem]",
                selected
                  ? "font-semibold"
                  : "bg-subtle/60 text-ink hover:bg-[var(--pm-paper-soft)]",
                !variant.available && "cursor-not-allowed bg-subtle/35 text-muted opacity-50 line-through hover:bg-subtle/35"
              )}
              style={
                selected
                  ? {
                      backgroundColor: "var(--pm-paper-tint)",
                      color: "var(--pm-paper-ink)"
                    }
                  : undefined
              }
            >
              <span
                className={classNames(
                  "flex max-w-full items-center justify-center font-medium leading-tight",
                  compact ? "gap-0.5 text-[0.6875rem]" : "gap-1 text-[0.75rem]"
                )}
              >
                <span className="truncate">{variantLabel(variant)}</span>
                {selected && (
                  <Check
                    className={classNames("shrink-0", compact ? "size-2.5" : "size-3")}
                    strokeWidth={2.5}
                    aria-hidden
                  />
                )}
              </span>
              {showPrice && variant.priceInr !== null && variant.priceMode !== "on_request" && DEMO_PRICING_ENABLED && (
                <span
                  className={classNames(
                    "tabular leading-tight",
                    compact ? "mt-0.5 text-[0.5625rem] leading-none" : "text-[0.625rem]",
                    selected ? "opacity-85" : "text-muted"
                  )}
                >
                  {formatInr(variant.priceInr)}
                </span>
              )}
              {(variant.priceInr === null || variant.priceMode === "on_request" || !DEMO_PRICING_ENABLED) && (
                <span
                  className={classNames(
                    "leading-tight",
                    compact ? "mt-0.5 text-[0.5625rem] leading-none" : "text-[0.625rem]",
                    selected ? "opacity-85" : "text-muted"
                  )}
                >
                  On request
                </span>
              )}
            </button>
          );
        })}
      </div>
      {showHelper && (
        <p className="text-[0.875rem] leading-relaxed text-muted">
          {product.variants[0]?.size.widthCm
            ? "Non-standard sizes are made to order — ask Plusmark for a price."
            : "This range is made in the size you specify. Share your dimensions with the Plusmark team."}
        </p>
      )}
    </fieldset>
  );
}
