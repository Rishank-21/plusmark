"use client";

import { Fragment, useEffect, useId, useMemo, useState } from "react";
import Link from "next/link";
import { Plus, RotateCcw, ShoppingCart } from "lucide-react";
import { useStorefrontTheme } from "@/components/layout/StorefrontThemeProvider";
import { ProductImage } from "@/components/ui/ProductImage";
import {
  computeBundleSummary,
  isPricedBundleVariant,
  pickDefaultBundleVariant,
  singlePackVariantsFor
} from "@/lib/bought-together";
import { GST_INCLUSIVE_LABEL, PRICES_INCLUDE_GST } from "@/lib/config";
import { classNames, formatInr, variantLabel } from "@/lib/format";
import { productPath } from "@/lib/product-urls";
import { useCart } from "@/state/cart";
import { useToast } from "@/state/toast";
import type { Product, Variant } from "@/types";

export function BoughtTogetherBundle({
  mainProduct,
  mainVariant,
  mainColour = null,
  companions
}: {
  mainProduct: Product;
  mainVariant: Variant | null;
  mainColour?: string | null;
  companions: Product[];
}) {
  const headingId = useId();
  const { mode } = useStorefrontTheme();
  const cart = useCart();
  const toast = useToast();

  const bundleProducts = useMemo(() => {
    const seen = new Set<string>([mainProduct.slug]);
    const list: Product[] = [];
    for (const item of companions) {
      if (!item || seen.has(item.slug)) continue;
      seen.add(item.slug);
      list.push(item);
      if (list.length >= 3) break;
    }
    return list;
  }, [mainProduct.slug, companions]);

  const [checkedMap, setCheckedMap] = useState<Record<string, boolean>>(() => ({
    [mainProduct.slug]: true
  }));
  const [variantMap, setVariantMap] = useState<Record<string, string>>({});

  useEffect(() => {
    setCheckedMap((prev) => {
      const next = { ...prev };
      let changed = false;
      if (next[mainProduct.slug] === undefined) {
        next[mainProduct.slug] = true;
        changed = true;
      }
      for (const comp of bundleProducts) {
        if (next[comp.slug] === undefined) {
          next[comp.slug] = true;
          changed = true;
        }
      }
      return changed ? next : prev;
    });
  }, [mainProduct.slug, bundleProducts]);

  const entries = useMemo(() => {
    const resolvedMainVariant = mainVariant ?? pickDefaultBundleVariant(mainProduct);
    const items: {
      isMain: boolean;
      product: Product;
      variant: Variant | null;
      variants: Variant[];
      colour: string | null;
      checked: boolean;
    }[] = [
      {
        isMain: true,
        product: mainProduct,
        variant: resolvedMainVariant,
        variants: singlePackVariantsFor(mainProduct),
        colour: mainColour,
        checked: checkedMap[mainProduct.slug] ?? true
      }
    ];

    for (const comp of bundleProducts) {
      const pool = singlePackVariantsFor(comp);
      const chosenId = variantMap[comp.slug];
      const chosenVariant =
        (chosenId ? comp.variants.find((v) => v.id === chosenId) : undefined) ??
        pickDefaultBundleVariant(comp);
      items.push({
        isMain: false,
        product: comp,
        variant: chosenVariant,
        variants: pool,
        colour: comp.colours?.[0] ?? null,
        checked: checkedMap[comp.slug] ?? true
      });
    }
    return items;
  }, [mainProduct, mainVariant, mainColour, bundleProducts, checkedMap, variantMap]);

  if (bundleProducts.length === 0) return null;

  const summary = computeBundleSummary(entries);
  const allSelected = entries.every((entry) => entry.checked);

  const toggleItem = (slug: string) => {
    setCheckedMap((prev) => ({
      ...prev,
      [slug]: !(prev[slug] ?? true)
    }));
  };

  const resetAll = () => {
    const next: Record<string, boolean> = {};
    for (const entry of entries) next[entry.product.slug] = true;
    setCheckedMap(next);
  };

  const handleAddBundleToCart = () => {
    let addedCount = 0;
    let lastError: string | null = null;
    for (const item of entries) {
      if (!item.checked || !item.variant || !isPricedBundleVariant(item.product, item.variant)) {
        continue;
      }
      const res = cart.add({
        productId: item.product.slug,
        variantId: item.variant.id,
        colour: item.colour,
        quantity: Math.max(1, item.product.minimumOrderQuantity || 1)
      });
      if (res.ok) addedCount += 1;
      else lastError = res.message;
    }

    if (addedCount > 0) {
      toast.push(
        `Added ${addedCount} item${addedCount > 1 ? "s" : ""} from bundle to your cart.`,
        "success"
      );
      cart.openDrawer();
    } else if (lastError) {
      toast.push(lastError, "error");
    }
  };

  const quoteNames = entries
    .filter((e) => e.checked && !isPricedBundleVariant(e.product, e.variant))
    .map((e) => e.product.name)
    .join(", ");
  const quoteHref = `/contact?product=${encodeURIComponent(quoteNames || mainProduct.name)}`;

  return (
    <section
      id="pdp-bought-together"
      aria-labelledby={headingId}
      className="pm-shell py-8 lg:py-10"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2
          id={headingId}
          className="font-display text-[1.25rem] font-bold leading-7 text-ink sm:text-h2 sm:leading-[1.15]"
        >
          Frequently Bought Together
        </h2>
        {!allSelected && (
          <button
            type="button"
            onClick={resetAll}
            className="inline-flex items-center gap-1.5 rounded-full border-0 bg-transparent px-2 py-1 text-caption font-medium text-muted transition-colors hover:text-ink"
          >
            <RotateCcw className="size-3.5" aria-hidden />
            Select all ({entries.length})
          </button>
        )}
      </div>

      <div className="mt-4 grid gap-5 sm:mt-6 xl:grid-cols-[minmax(0,1fr)_20.5rem] xl:items-start">
        {/* Borderless responsive visual bundle items */}
        <div className="flex min-w-0 flex-col gap-2.5 md:flex-row md:items-stretch md:gap-2">
          {entries.map((entry, idx) => {
            const priced = isPricedBundleVariant(entry.product, entry.variant);
            const priceVal = priced && entry.variant ? entry.variant.priceInr : null;
            const multiVariants = !entry.isMain && entry.variants.length > 1;
            const inputId = `${headingId}-${entry.product.slug}`;

            return (
              <Fragment key={entry.product.slug}>
                {idx > 0 && (
                  <div
                    className="hidden shrink-0 items-center justify-center md:flex"
                    aria-hidden="true"
                  >
                    <span
                      className="flex size-7 items-center justify-center rounded-full shadow-2xs"
                      style={{
                        backgroundColor: "var(--pm-paper-soft)",
                        color: "var(--pm-paper-ink)"
                      }}
                    >
                      <Plus className="size-3.5" />
                    </span>
                  </div>
                )}

                <article
                  className={classNames(
                    "group relative flex min-w-0 flex-1 items-center gap-3 rounded-2xl p-3 transition-all md:flex-col md:items-stretch md:gap-2.5 md:p-3.5",
                    entry.checked
                      ? "bg-subtle/45 hover:bg-subtle/65"
                      : "bg-subtle/20 opacity-55 hover:opacity-80"
                  )}
                >
                  {/* Top row on desktop: Checkbox + This item badge; left checkbox on mobile */}
                  <div className="flex shrink-0 items-center justify-between gap-2 md:w-full">
                    <input
                      id={inputId}
                      type="checkbox"
                      checked={entry.checked}
                      onChange={() => toggleItem(entry.product.slug)}
                      aria-label={`Include ${entry.product.name} in bundle`}
                      className="size-4 cursor-pointer rounded accent-primary focus:outline-none focus:ring-2 focus:ring-primary/40"
                    />
                    {entry.isMain && (
                      <span
                        className="hidden rounded-full px-2.5 py-0.5 text-[0.625rem] font-semibold tracking-tight md:inline-block"
                        style={{
                          backgroundColor: "var(--pm-paper-tint)",
                          color: "var(--pm-paper-ink)"
                        }}
                      >
                        This item
                      </span>
                    )}
                  </div>

                  {/* Borderless product photo matching ProductCard styling */}
                  <div
                    className={classNames(
                      "relative size-16 shrink-0 overflow-hidden rounded-xl md:aspect-[4/3] md:h-auto md:w-full md:px-2 md:py-1 [&_img]:transition-transform [&_img]:duration-300 group-hover:[&_img]:scale-[1.03]",
                      mode === "dark" ? "bg-white p-1.5" : "bg-transparent"
                    )}
                  >
                    <ProductImage
                      asset={entry.product.media[0] ?? null}
                      name={entry.product.name}
                      categoryId={entry.product.categoryId}
                      sizes="(max-width: 767px) 64px, 220px"
                      className={classNames(
                        "h-full w-full object-contain",
                        mode !== "dark" && "mix-blend-multiply"
                      )}
                    />
                  </div>

                  {/* Product info + borderless variant select + price */}
                  <div className="flex min-w-0 flex-1 flex-col justify-between gap-1.5 md:gap-2">
                    <div className="min-w-0">
                      {entry.isMain && (
                        <span
                          className="mb-1 inline-block rounded-full px-2 py-0.5 text-[0.625rem] font-semibold md:hidden"
                          style={{
                            backgroundColor: "var(--pm-paper-tint)",
                            color: "var(--pm-paper-ink)"
                          }}
                        >
                          This item
                        </span>
                      )}
                      <h3 className="text-[0.75rem] font-medium leading-[1.35] text-ink sm:text-[0.8125rem]">
                        {entry.isMain ? (
                          <label htmlFor={inputId} className="line-clamp-2 cursor-pointer">
                            {entry.product.name}
                          </label>
                        ) : (
                          <Link
                            href={productPath(entry.product)}
                            prefetch={false}
                            className="line-clamp-2 rounded-xs underline-offset-4 hover:underline"
                          >
                            {entry.product.name}
                          </Link>
                        )}
                      </h3>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 md:flex-col md:items-start md:gap-1.5">
                      {multiVariants && entry.variant ? (
                        <select
                          aria-label={`Size for ${entry.product.name}`}
                          value={entry.variant.id}
                          onChange={(e) =>
                            setVariantMap((prev) => ({
                              ...prev,
                              [entry.product.slug]: e.target.value
                            }))
                          }
                          className="h-7 max-w-full rounded-full border-0 bg-surface/90 px-2.5 text-[0.6875rem] font-medium text-ink shadow-2xs transition-colors hover:bg-[var(--pm-paper-soft)] hover:text-[var(--pm-paper-ink)] focus:outline-none focus:ring-2 focus:ring-primary/35"
                        >
                          {entry.variants.map((v) => (
                            <option key={v.id} value={v.id}>
                              {variantLabel(v)}
                              {isPricedBundleVariant(entry.product, v) && v.priceInr !== null
                                ? ` · ${formatInr(v.priceInr)}`
                                : ""}
                            </option>
                          ))}
                        </select>
                      ) : entry.variant ? (
                        <p className="truncate text-[0.6875rem] text-muted">
                          {variantLabel(entry.variant)}
                          {entry.isMain && entry.colour ? ` · ${entry.colour}` : ""}
                        </p>
                      ) : null}

                      <div className="shrink-0">
                        {priceVal !== null ? (
                          <p className="tabular font-display text-[0.9375rem] font-bold tracking-tight text-ink">
                            {formatInr(priceVal)}
                          </p>
                        ) : (
                          <p className="text-[0.6875rem] font-medium text-muted">
                            Price on request
                          </p>
                        )}
                      </div>
                    </div>
                  </div>
                </article>
              </Fragment>
            );
          })}
        </div>

        {/* Sky-Blue Paper Summary Card matching PDP offer slips & cards */}
        <aside className="pm-paper-slip rounded-2xl p-5">
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-[0.75rem] font-semibold uppercase tracking-[0.06em] opacity-80">
              Bundle total
            </span>
            <span className="tabular text-[0.75rem] font-medium opacity-80">
              {summary.selectedCount} of {entries.length} selected
            </span>
          </div>

          {summary.selectedCount === 0 ? (
            <p className="mt-2.5 text-body-sm opacity-85">
              Select one or more items to see the combined price or request a quote.
            </p>
          ) : summary.pricedItems.length > 0 ? (
            <div className="mt-2">
              <div className="flex flex-wrap items-baseline gap-2">
                <span className="tabular font-display text-[1.625rem] font-bold leading-none tracking-tight">
                  {formatInr(summary.totalInr)}
                </span>
                <span className="text-[0.75rem] font-medium opacity-75">
                  {PRICES_INCLUDE_GST ? GST_INCLUSIVE_LABEL : "+ GST"}
                </span>
              </div>
              {summary.quotedItems.length > 0 && (
                <p className="mt-1 text-[0.75rem] opacity-80">
                  + {summary.quotedItems.length} companion
                  {summary.quotedItems.length > 1 ? "s" : ""} priced on request
                </p>
              )}
            </div>
          ) : (
            <div className="mt-2">
              <p className="font-display text-[1.125rem] font-bold leading-snug">
                Price on request
              </p>
              <p className="mt-0.5 text-[0.75rem] opacity-80">
                Rates shared quickly by our order desk for your selected setup.
              </p>
            </div>
          )}

          {summary.selectedCount > 0 && (
            <ul className="pm-paper-dashed mt-4 space-y-1.5 border-t border-dashed pt-3 text-[0.75rem]">
              {entries
                .filter((e) => e.checked)
                .map((e) => {
                  const priced = isPricedBundleVariant(e.product, e.variant);
                  return (
                    <li key={e.product.slug} className="flex items-baseline justify-between gap-2">
                      <span className="truncate opacity-85">{e.product.name}</span>
                      <span className="tabular shrink-0 font-semibold">
                        {priced && e.variant?.priceInr != null
                          ? formatInr(e.variant.priceInr)
                          : "Quote"}
                      </span>
                    </li>
                  );
                })}
            </ul>
          )}

          <div className="mt-4 flex flex-col gap-2">
            {summary.pricedItems.length > 0 ? (
              <button
                type="button"
                onClick={handleAddBundleToCart}
                className="flex h-11 w-full items-center justify-center gap-2 rounded-full bg-primary px-4 text-body-sm font-semibold text-onprimary transition-colors hover:bg-primary-strong focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
              >
                <ShoppingCart className="size-4 shrink-0" aria-hidden />
                Add{" "}
                {summary.pricedItems.length === summary.selectedCount
                  ? summary.selectedCount > 1
                    ? `All ${summary.selectedCount} to Cart`
                    : "Selected to Cart"
                  : `${summary.pricedItems.length} Priced to Cart`}
              </button>
            ) : summary.selectedCount > 0 ? (
              <Link
                href={quoteHref}
                prefetch={false}
                className="flex h-11 w-full items-center justify-center rounded-full bg-primary px-4 text-body-sm font-semibold text-onprimary transition-colors hover:bg-primary-strong focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
              >
                Request Bundle Quote
              </Link>
            ) : (
              <button
                type="button"
                disabled
                className="flex h-11 w-full items-center justify-center rounded-full bg-white/60 px-4 text-body-sm font-semibold opacity-60"
              >
                Select at least 1 item
              </button>
            )}

            {summary.pricedItems.length > 0 && summary.quotedItems.length > 0 && (
              <Link
                href={quoteHref}
                prefetch={false}
                className="flex h-9 w-full items-center justify-center rounded-full bg-white/80 px-3 text-caption font-semibold transition-colors hover:bg-white"
              >
                Request quote for {summary.quotedItems.length} other item
                {summary.quotedItems.length > 1 ? "s" : ""}
              </Link>
            )}
          </div>
        </aside>
      </div>
    </section>
  );
}
