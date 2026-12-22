"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Eye, Heart, ShoppingCart } from "lucide-react";
import { QuickView } from "@/components/commerce/QuickView";
import { useStorefrontTheme } from "@/components/layout/StorefrontThemeProvider";
import { PriceRange } from "@/components/ui/Price";
import { ProductImage } from "@/components/ui/ProductImage";
import { setBuyNowItem } from "@/lib/buy-now";
import { getSeries, resolveProductGallery } from "@/lib/catalog";
import { classNames, variantLabel } from "@/lib/format";
import { productColours, swatchHexForColour } from "@/lib/product-colours";
import { productPath } from "@/lib/product-urls";
import { useCart } from "@/state/cart";
import { useToast } from "@/state/toast";
import { useWishlist } from "@/state/wishlist";
import type { Product } from "@/types";

const CARD_SIZES = "(max-width: 639px) 46vw, (max-width: 1023px) 31vw, 19vw";

function compactSizeChip(label: string): string {
  return label
    .replace(/\s*x\s*/gi, "×")
    .replace(/\s*ft$/i, "")
    .trim();
}

const FRAME_TAG_LABELS: Record<string, string> = {
  "metallic-premium": "Metallic Premium",
  "eco-premium": "Eco Premium",
  "deluxe-standard": "Deluxe Standard",
  "eco-regular": "Eco Regular"
};

function cardFrameBadge(product: Product): string | null {
  const seriesKey = product.frameSeries ?? product.seriesId;
  if (seriesKey && FRAME_TAG_LABELS[seriesKey]) return FRAME_TAG_LABELS[seriesKey];
  const seriesName = getSeries(product.seriesId)?.name ?? null;
  if (seriesName) return seriesName;
  if (product.boardType === "ceramic") return "Ceramic";
  if (product.magnetic) return "Magnetic";
  return null;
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

  const colours = useMemo(
    () => productColours(product.slug, product.colours),
    [product.slug, product.colours]
  );
  const [chosenColour, setChosenColour] = useState<string | null>(() => colours[0] ?? null);
  const saved = wishlist.hydrated && wishlist.has(product.slug);
  const madeToOrder = !product.variants.some((v) => v.available);

  const singleVariants = product.variants.filter((v) => (v.packQty ?? 1) === 1);
  const dimensionalVariants = singleVariants.filter((v) => /\d/.test(v.size.label));
  const quickSizes = dimensionalVariants.slice(0, 3);
  const overflowSizeCount = Math.max(0, dimensionalVariants.length - quickSizes.length);

  const defaultVariant =
    quickSizes.find((v) => v.available && v.priceInr !== null) ??
    quickSizes.find((v) => v.available) ??
    singleVariants.find((v) => v.available && v.priceInr !== null) ??
    singleVariants.find((v) => v.available) ??
    product.variants.find((v) => v.available) ??
    null;

  const [chosenVariantId, setChosenVariantId] = useState<string | null>(defaultVariant?.id ?? null);
  const [localQuickOpen, setLocalQuickOpen] = useState(false);
  const activeVariant =
    product.variants.find((v) => v.id === chosenVariantId && v.available) ?? defaultVariant;
  const isOnRequest = product.enquiryOnly || !activeVariant || activeVariant.priceInr === null || activeVariant.priceMode === "on_request";

  const gallery = useMemo(
    () => resolveProductGallery(product, activeVariant, chosenColour),
    [product, activeVariant, chosenColour]
  );
  const primary = gallery[0] ?? product.media[0] ?? null;
  const secondary = gallery[1] ?? product.media[1] ?? null;

  const frameBadge = cardFrameBadge(product);
  const baseProductPath = productPath(product);
  const productHref = chosenColour
    ? `${baseProductPath}?colour=${encodeURIComponent(chosenColour)}`
    : baseProductPath;

  const handleQuickView = () => {
    if (onQuickView) {
      onQuickView(product);
      return;
    }
    setLocalQuickOpen(true);
  };

  const handleAction = (mode: "drawer" | "checkout") => {
    if (!activeVariant) return;
    if (mode === "checkout") {
      const buyNow = setBuyNowItem({
        productId: product.slug,
        variantId: activeVariant.id,
        ...(chosenColour ? { colour: chosenColour } : {})
      });
      if (!buyNow.ok) {
        toast.push(buyNow.message, "error");
        return;
      }
      router.push("/checkout?mode=buy-now");
      return;
    }
    const result = cart.add({
      productId: product.slug,
      variantId: activeVariant.id,
      ...(chosenColour ? { colour: chosenColour } : {})
    });
    if (!result.ok) {
      toast.push(result.message, "error");
      return;
    }
    toast.push(result.message, "success");
  };

  return (
    <article className="group relative flex h-full min-w-0 flex-col bg-transparent">
      <div
        className={classNames(
          "relative aspect-square overflow-hidden rounded-xl px-2 pb-2 pt-8 sm:px-3 sm:pb-3 sm:pt-9 [&_img]:transition-transform [&_img]:duration-300 [&_img]:ease-out group-hover:[&_img]:scale-[1.03]",
          mode === "dark" ? "bg-white" : "bg-transparent"
        )}
      >
        <Link
          href={productHref}
          prefetch={false}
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
            "h-full w-full object-contain",
            mode !== "dark" && "mix-blend-multiply",
            secondary && "group-hover:opacity-0"
          )}
        />
        {secondary && (
          <div
            className="pointer-events-none absolute inset-x-2 bottom-2 top-8 opacity-0 transition-opacity duration-300 group-hover:opacity-100 sm:inset-x-3 sm:bottom-3 sm:top-9"
          >
            <ProductImage
              asset={secondary}
              name={`${product.name} alternate view`}
              categoryId={product.categoryId}
              sizes={CARD_SIZES}
              className={classNames("h-full w-full object-contain", mode !== "dark" && "mix-blend-multiply")}
            />
          </div>
        )}

        {frameBadge && (
          <span
            className="pointer-events-none absolute left-2 top-2 z-20 max-w-[calc(100%-3rem)] truncate rounded-full px-2.5 py-0.5 text-[0.625rem] font-semibold tracking-tight shadow-2xs sm:left-2.5 sm:top-2.5"
            style={{
              backgroundColor: "var(--pm-paper-soft)",
              color: "var(--pm-paper-ink)"
            }}
          >
            {frameBadge}
          </span>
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
            "absolute right-1 top-1 z-20 flex size-8 items-center justify-center rounded-full border-0 bg-transparent transition-transform hover:scale-110 sm:right-1.5 sm:top-1.5",
            saved
              ? "text-danger"
              : mode === "dark"
                ? "text-[#141413]/70 hover:text-[#141413]"
                : "text-ink/70 hover:text-ink"
          )}
        >
          <Heart className={classNames("size-3.5 sm:size-4", saved && "fill-current")} strokeWidth={1.65} aria-hidden />
        </button>
      </div>

      <div className="flex flex-1 flex-col pt-2 sm:pt-2.5">
        <div className="min-w-0">
          <h3 className="text-[0.75rem] font-medium leading-[1.3] text-ink sm:text-[0.8125rem] sm:leading-snug">
            <Link
              href={productHref}
              prefetch={false}
              className="rounded-xs underline-offset-4 hover:underline"
              title={product.name}
            >
              <span className="line-clamp-2">{product.name}</span>
            </Link>
          </h3>
        </div>

        {quickSizes.length > 0 ? (
          <div
            className="no-scrollbar mt-1.5 flex flex-nowrap items-center gap-1 overflow-x-auto sm:flex-wrap sm:overflow-visible"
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
                    "inline-flex min-h-6 shrink-0 items-center justify-center whitespace-nowrap rounded-full border-0 px-2 py-0.5 text-[0.625rem] font-medium leading-tight tabular-nums transition-colors sm:px-2.5 sm:text-[0.6875rem]",
                    selected
                      ? "font-semibold"
                      : "bg-subtle/70 text-ink/80 hover:bg-[var(--pm-paper-soft)] hover:text-ink",
                    !variant.available && "cursor-not-allowed opacity-45"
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
                  {variant.size.label.toLowerCase().includes("ft")
                    ? `${compactSizeChip(variant.size.label)} ft`
                    : variant.size.label}
                </button>
              );
            })}
            {overflowSizeCount > 0 && (
              <Link
                href={productHref}
                prefetch={false}
                className="inline-flex min-h-6 shrink-0 items-center justify-center whitespace-nowrap rounded-full border-0 bg-subtle/70 px-2 py-0.5 text-[0.625rem] font-medium leading-tight tabular-nums text-muted transition-colors hover:bg-[var(--pm-paper-soft)] hover:text-ink sm:px-2.5 sm:text-[0.6875rem]"
                aria-label={`${overflowSizeCount} more sizes for ${product.name}`}
              >
                +{overflowSizeCount}
              </Link>
            )}
          </div>
        ) : (
          <p className="mt-1.5 truncate text-[0.6875rem] leading-snug text-muted">
            {product.enquiryOnly ? "Built to dimension on request" : "Standard factory dimension"}
          </p>
        )}

        {colours.length > 0 && (
          <div className="mt-2 flex flex-wrap items-center gap-1.5" role="group" aria-label={`Colours for ${product.name}`}>
            {colours.map((c) => {
              const selected = chosenColour === c;
              return (
                <button
                  key={c}
                  type="button"
                  title={c}
                  aria-label={`${c} cloth`}
                  aria-pressed={selected}
                  onClick={() => setChosenColour(c)}
                  className={classNames(
                    "z-20 size-3.5 shrink-0 rounded-full border-0 transition-transform sm:size-4",
                    selected
                      ? "scale-110 ring-2 ring-[var(--pm-paper-accent)] ring-offset-1 ring-offset-surface"
                      : "opacity-80 hover:scale-105 hover:opacity-100"
                  )}
                  style={{ backgroundColor: swatchHexForColour(c) }}
                />
              );
            })}
            {chosenColour && (
              <span className="ml-0.5 truncate text-[0.625rem] font-medium text-muted sm:text-[0.6875rem]">
                {chosenColour}
              </span>
            )}
          </div>
        )}

        <div className="mt-auto space-y-2 pt-2">
          <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5">
            <PriceRange size="md" product={product} variant={activeVariant} />
            {madeToOrder && <span className="text-[0.625rem] text-muted sm:text-caption">Made to order</span>}
          </div>

          <div className="flex items-center gap-1 sm:gap-1.5">
            {isOnRequest ? (
              <>
                <Link
                  href={productHref}
                  prefetch={false}
                  className="pm-paper-slip z-20 flex h-8 flex-1 min-w-0 items-center justify-center rounded-full px-2.5 text-[0.6875rem] font-semibold transition-opacity hover:opacity-90 sm:text-caption"
                >
                  {product.enquiryOnly || activeVariant?.priceInr === null ? "Request quote" : "Select size"}
                </Link>
                {frameBadge && (
                  <span
                    className="pointer-events-none absolute left-2 top-2 z-20 max-w-[calc(100%-3rem)] truncate rounded-full px-2.5 py-0.5 text-[0.625rem] font-semibold tracking-tight shadow-2xs sm:left-2.5 sm:top-2.5"
                    style={{
                      backgroundColor: "var(--pm-paper-soft)",
                      color: "var(--pm-paper-ink)"
                    }}
                  >
                    {frameBadge}
                  </span>
                )}
                <button
                  type="button"
                  onClick={handleQuickView}
                  aria-label={`Quick view: ${product.name}`}
                  title="Quick view"
                  className="z-20 hidden size-8 shrink-0 items-center justify-center rounded-full border-0 bg-subtle/75 text-ink transition-colors hover:bg-[var(--pm-paper-soft)] sm:flex"
                >
                  <Eye className="size-3.5" aria-hidden />
                </button>
              </>
            ) : (
              <>
                {frameBadge && (
                  <span
                    className="pointer-events-none absolute left-2 top-2 z-20 max-w-[calc(100%-3rem)] truncate rounded-full px-2.5 py-0.5 text-[0.625rem] font-semibold tracking-tight shadow-2xs sm:left-2.5 sm:top-2.5"
                    style={{
                      backgroundColor: "var(--pm-paper-soft)",
                      color: "var(--pm-paper-ink)"
                    }}
                  >
                    {frameBadge}
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => handleAction("checkout")}
                  aria-label={`Buy now: ${product.name}, ${variantLabel(activeVariant)}`}
                  className="z-20 flex h-8 flex-1 min-w-0 items-center justify-center rounded-full bg-primary px-2.5 text-[0.6875rem] font-semibold text-onprimary transition-colors hover:bg-primary-strong sm:text-caption"
                >
                  <span className="truncate">Buy Now</span>
                </button>
                {frameBadge && (
                  <span
                    className="pointer-events-none absolute left-2 top-2 z-20 max-w-[calc(100%-3rem)] truncate rounded-full px-2.5 py-0.5 text-[0.625rem] font-semibold tracking-tight shadow-2xs sm:left-2.5 sm:top-2.5"
                    style={{
                      backgroundColor: "var(--pm-paper-soft)",
                      color: "var(--pm-paper-ink)"
                    }}
                  >
                    {frameBadge}
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => handleAction("drawer")}
                  aria-label={`Add to cart: ${product.name}, ${variantLabel(activeVariant)}`}
                  title="Add to cart"
                  className="z-20 flex size-8 shrink-0 items-center justify-center rounded-full border-0 bg-subtle/75 text-ink transition-colors hover:bg-[var(--pm-paper-soft)]"
                >
                  <ShoppingCart className="size-3.5" aria-hidden />
                </button>
                {frameBadge && (
                  <span
                    className="pointer-events-none absolute left-2 top-2 z-20 max-w-[calc(100%-3rem)] truncate rounded-full px-2.5 py-0.5 text-[0.625rem] font-semibold tracking-tight shadow-2xs sm:left-2.5 sm:top-2.5"
                    style={{
                      backgroundColor: "var(--pm-paper-soft)",
                      color: "var(--pm-paper-ink)"
                    }}
                  >
                    {frameBadge}
                  </span>
                )}
                <button
                  type="button"
                  onClick={handleQuickView}
                  aria-label={`Quick view: ${product.name}`}
                  title="Quick view"
                  className="z-20 hidden size-8 shrink-0 items-center justify-center rounded-full border-0 bg-subtle/75 text-ink transition-colors hover:bg-[var(--pm-paper-soft)] sm:flex"
                >
                  <Eye className="size-3.5" aria-hidden />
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
