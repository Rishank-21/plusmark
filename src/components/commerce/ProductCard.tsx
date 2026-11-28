"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Eye, Heart, ShoppingCart, Star } from "lucide-react";
import { QuickView } from "@/components/commerce/QuickView";
import { useStorefrontTheme } from "@/components/layout/StorefrontThemeProvider";
import { PriceRange } from "@/components/ui/Price";
import { ProductImage } from "@/components/ui/ProductImage";
import { getSeries } from "@/lib/catalog";
import { classNames, variantLabel } from "@/lib/format";
import { GOOGLE_REVIEW_SUMMARY } from "@/lib/reviews";
import { useCart } from "@/state/cart";
import { useToast } from "@/state/toast";
import { useWishlist } from "@/state/wishlist";
import type { Product } from "@/types";

const CARD_SIZES = "(max-width: 639px) 46vw, (max-width: 1023px) 31vw, 24vw";

function compactSizeChip(label: string): string {
  return label
    .replace(/\s*x\s*/gi, "×")
    .replace(/\s*ft$/i, "")
    .trim();
}

function cardSeriesEyebrow(product: Product): string {
  const seriesName = getSeries(product.seriesId)?.name ?? null;
  const trait =
    product.boardType === "ceramic"
      ? "Ceramic Steel"
      : product.magnetic
        ? "Magnetic"
        : product.doubleSided
          ? "Double-Sided"
          : null;

  if (seriesName && trait) return `${seriesName} · ${trait}`;
  if (seriesName) return seriesName;
  if (trait) return trait;
  if (product.surface) {
    const clean = product.surface.split("(")[0].trim();
    if (clean.length <= 28) return clean;
  }
  return product.enquiryOnly ? "Made to order" : "Standard spec";
}

export function ProductCard({
  product,
  priority = false,
  onQuickView
}: {
  product: Product;
  priority?: boolean;
  onQuickView?: (product: Product) => void;
}) {
  const router = useRouter();
  const { mode } = useStorefrontTheme();
  const wishlist = useWishlist();
  const cart = useCart();
  const toast = useToast();

  const primary = product.media[0] ?? null;
  const secondary = product.media[1] ?? null;
  const saved = wishlist.hydrated && wishlist.has(product.slug);
  const madeToOrder = !product.variants.some((v) => v.available);

  const singleVariants = product.variants.filter((v) => (v.packQty ?? 1) === 1);
  const dimensionalVariants = singleVariants.filter((v) => /\d/.test(v.size.label));
  const quickSizes = dimensionalVariants.slice(0, 3);
  const overflowSizeCount = Math.max(0, dimensionalVariants.length - quickSizes.length);

  const defaultVariant =
    quickSizes.find((v) => v.available) ??
    singleVariants.find((v) => v.available) ??
    product.variants.find((v) => v.available) ??
    null;

  const [chosenVariantId, setChosenVariantId] = useState<string | null>(defaultVariant?.id ?? null);
  const [localQuickOpen, setLocalQuickOpen] = useState(false);
  const activeVariant =
    product.variants.find((v) => v.id === chosenVariantId && v.available) ?? defaultVariant;

  const eyebrow = cardSeriesEyebrow(product);

  const handleQuickView = () => {
    if (onQuickView) {
      onQuickView(product);
      return;
    }
    setLocalQuickOpen(true);
  };

  const handleAction = (mode: "drawer" | "checkout") => {
    if (!activeVariant) return;
    const result = cart.add({ productId: product.slug, variantId: activeVariant.id });
    if (!result.ok) {
      toast.push(result.message, "error");
      return;
    }
    if (mode === "checkout") {
      router.push("/checkout");
      return;
    }
    toast.push(result.message, "success");
  };

  return (
    <article className="group relative flex h-full min-w-0 flex-col bg-transparent">
      <div
        className={classNames(
          "relative aspect-[5/4] overflow-hidden sm:aspect-[4/5]",
          primary
            ? mode === "dark"
              ? "rounded-xl bg-white p-3 sm:p-5"
              : "bg-transparent p-2 sm:p-4"
            : "bg-transparent"
        )}
      >
        <Link
          href={`/product/${product.slug}`}
          className="absolute inset-0 z-10"
          tabIndex={-1}
          aria-hidden
        />
        <ProductImage
          asset={primary}
          name={product.name}
          categoryId={product.categoryId}
          sizes={CARD_SIZES}
          priority={priority}
          className={classNames(
            "h-full w-full object-contain transition-all duration-500 ease-out group-hover:scale-[1.03]",
            mode !== "dark" && "mix-blend-multiply",
            secondary && "group-hover:opacity-0"
          )}
        />
        {secondary && (
          <div className="pointer-events-none absolute inset-2 opacity-0 transition-opacity duration-300 group-hover:opacity-100 sm:inset-4">
            <ProductImage
              asset={secondary}
              name={`${product.name} alternate view`}
              categoryId={product.categoryId}
              sizes={CARD_SIZES}
              className={classNames("h-full w-full object-contain", mode !== "dark" && "mix-blend-multiply")}
            />
          </div>
        )}

        <button
          type="button"
          onClick={() => {
            const result = wishlist.toggle(product.slug);
            toast.push(result.message, result.saved ? "success" : "info");
          }}
          aria-pressed={saved}
          aria-label={saved ? `Remove ${product.name} from wishlist` : `Save ${product.name} to wishlist`}
          className={classNames(
            "absolute right-1.5 top-1.5 z-20 flex size-9 items-center justify-center rounded-full border-0 bg-transparent transition-transform hover:scale-110 sm:right-2.5 sm:top-2.5 sm:size-8",
            saved
              ? "text-danger"
              : mode === "dark"
                ? "text-[#141413]/70 hover:text-[#141413]"
                : "text-ink/70 hover:text-ink"
          )}
        >
          <Heart className={classNames("size-4", saved && "fill-current")} strokeWidth={1.65} aria-hidden />
        </button>
      </div>

      <div className="flex flex-1 flex-col pt-2.5 sm:pt-3">
        <div className="min-w-0">
          <p className="truncate text-[0.625rem] font-semibold uppercase tracking-[0.07em] text-ink sm:text-[0.6875rem]">
            {eyebrow}
          </p>
          <h3 className="mt-0.5 text-[0.8125rem] font-normal leading-[1.3] text-ink/90 sm:text-[0.875rem] sm:leading-snug">
            <Link
              href={`/product/${product.slug}`}
              className="rounded-xs underline-offset-4 hover:underline"
              title={product.name}
            >
              <span className="line-clamp-2">{product.name}</span>
            </Link>
          </h3>
        </div>

        <div
          className="mt-1 flex items-center leading-none"
          aria-label={`Plusmark rated ${GOOGLE_REVIEW_SUMMARY.rating.toFixed(1)} out of 5 across ${GOOGLE_REVIEW_SUMMARY.count} Google reviews`}
        >
          <span className="inline-flex items-center gap-0.5 text-rating" aria-hidden>
            {Array.from({ length: 5 }, (_, index) => (
              <Star key={index} className="size-3 fill-current" strokeWidth={0} />
            ))}
          </span>
        </div>

        {quickSizes.length > 0 ? (
          <div
            className="no-scrollbar mt-2 flex flex-nowrap items-center gap-1 overflow-x-auto sm:flex-wrap sm:gap-1.5 sm:overflow-visible"
            role="group"
            aria-label={`Sizes for ${product.name}`}
          >
            {quickSizes.map((variant) => {
              const selected = activeVariant?.id === variant.id;
              return (
                <button
                  key={variant.id}
                  type="button"
                  disabled={!variant.available}
                  aria-pressed={selected}
                  onClick={() => setChosenVariantId(variant.id)}
                  className={classNames(
                    "inline-flex min-h-7 shrink-0 items-center justify-center whitespace-nowrap rounded-full border px-1.5 py-0.5 text-[0.625rem] font-medium leading-tight tabular-nums transition-colors sm:px-2 sm:text-[0.6875rem]",
                    selected
                      ? "border-primary bg-primary text-onprimary"
                      : "border-line bg-transparent text-ink/80 hover:border-ink/45 hover:text-ink",
                    !variant.available && "cursor-not-allowed opacity-45"
                  )}
                >
                  {compactSizeChip(variant.size.label)} ft
                </button>
              );
            })}
            {overflowSizeCount > 0 && (
              <Link
                href={`/product/${product.slug}`}
                className="inline-flex min-h-7 shrink-0 items-center justify-center whitespace-nowrap rounded-full border border-line bg-transparent px-1.5 py-0.5 text-[0.625rem] font-medium leading-tight tabular-nums text-muted transition-colors hover:border-ink/45 hover:text-ink sm:px-2 sm:text-[0.6875rem]"
                aria-label={`${overflowSizeCount} more sizes for ${product.name}`}
              >
                +{overflowSizeCount}
              </Link>
            )}
          </div>
        ) : (
          <p className="mt-2 truncate text-[0.6875rem] leading-snug text-muted sm:text-caption">
            {product.enquiryOnly ? "Built to dimension on request" : "Standard factory dimension"}
          </p>
        )}

        <div className="mt-auto space-y-2.5 pt-2.5 sm:pt-3">
          <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5">
            <PriceRange size="lg" product={product} variant={activeVariant} />
            {madeToOrder && <span className="text-[0.6875rem] text-muted sm:text-caption">Made to order</span>}
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2">
            {product.enquiryOnly || !activeVariant ? (
              <>
                <Link
                  href={`/product/${product.slug}`}
                  className="z-20 flex h-9 flex-1 min-w-0 items-center justify-center rounded-full border border-line-strong bg-transparent px-3 text-caption font-semibold text-ink transition-colors hover:border-ink hover:bg-subtle"
                >
                  {product.enquiryOnly ? "Request quote" : "Select size"}
                </Link>
                <button
                  type="button"
                  onClick={handleQuickView}
                  aria-label={`Quick view: ${product.name}`}
                  title="Quick view"
                  className="z-20 hidden size-9 shrink-0 items-center justify-center rounded-full border border-line-strong bg-transparent text-ink transition-colors hover:border-ink hover:bg-subtle sm:flex"
                >
                  <Eye className="size-4" aria-hidden />
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => handleAction("checkout")}
                  aria-label={`Buy now: ${product.name}, ${variantLabel(activeVariant)}`}
                  className="z-20 flex h-9 flex-1 min-w-0 items-center justify-center rounded-full bg-primary px-3 text-caption font-semibold text-onprimary transition-colors hover:bg-primary-strong"
                >
                  <span className="truncate">Buy Now</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleAction("drawer")}
                  aria-label={`Add to cart: ${product.name}, ${variantLabel(activeVariant)}`}
                  title="Add to cart"
                  className="z-20 flex size-9 shrink-0 items-center justify-center rounded-full border border-line-strong bg-transparent text-ink transition-colors hover:border-ink hover:bg-subtle"
                >
                  <ShoppingCart className="size-4" aria-hidden />
                </button>
                <button
                  type="button"
                  onClick={handleQuickView}
                  aria-label={`Quick view: ${product.name}`}
                  title="Quick view"
                  className="z-20 hidden size-9 shrink-0 items-center justify-center rounded-full border border-line-strong bg-transparent text-ink transition-colors hover:border-ink hover:bg-subtle sm:flex"
                >
                  <Eye className="size-4" aria-hidden />
                </button>
              </>
            )}
          </div>
        </div>
      </div>

      {!onQuickView && localQuickOpen && (
        <QuickView product={product} open={localQuickOpen} onClose={() => setLocalQuickOpen(false)} />
      )}
    </article>
  );
}
