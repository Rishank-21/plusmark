"use client";

import { ArrowUpRight, Heart, Trash2 } from "lucide-react";
import Link from "next/link";
import { ProductCard } from "@/components/commerce/ProductCard";
import { QuickView } from "@/components/commerce/QuickView";
import { PriceRange } from "@/components/ui/Price";
import { Breadcrumbs } from "@/components/ui/Nav";
import { Button, ButtonLink } from "@/components/ui/Button";
import { ProductImage } from "@/components/ui/ProductImage";
import { EmptyState, GridSkeleton, Notice, Skeleton } from "@/components/ui/States";
import { getProduct } from "@/lib/catalog";
import { productPath } from "@/lib/product-urls";
import { useSession } from "@/state/session";
import { useWishlist } from "@/state/wishlist";
import { useState } from "react";
import type { Product } from "@/types";

const CARD = "rounded-2xl bg-subtle/40 transition-colors hover:bg-subtle/65";

export function WishlistView({ inAccount = false }: { inAccount?: boolean }) {
  const wishlist = useWishlist();
  const session = useSession();
  const signedIn = Boolean(session.user);
  const [quick, setQuick] = useState<Product | null>(null);
  const products = wishlist.slugs.flatMap((slug) => {
    const product = getProduct(slug);
    return product ? [product] : [];
  });

  if (inAccount) {
    return (
      <div className="flex flex-col gap-4">
        <header className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-[1.25rem] font-semibold leading-tight text-ink">Saved boards</h2>
            <p className="mt-1 text-caption leading-relaxed text-muted">
              {signedIn
                ? "Saved to your account, so the same list opens on any device you sign in from."
                : "Saved in this browser until you sign in."}
            </p>
          </div>
          {wishlist.hydrated && <p className="tabular text-caption text-muted">{products.length} saved</p>}
        </header>

        {!wishlist.hydrated ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3" role="status" aria-live="polite">
            <span className="sr-only">Loading saved boards</span>
            {Array.from({ length: 3 }, (_, i) => (
              <div key={i} className={`${CARD} overflow-hidden p-4`}>
                <Skeleton className="aspect-[4/3] w-full rounded-lg" />
                <Skeleton className="mt-3 h-4 w-3/4" />
                <Skeleton className="mt-2 h-4 w-1/3" />
              </div>
            ))}
          </div>
        ) : products.length === 0 ? (
          <div className="flex flex-col items-center gap-3 rounded-2xl bg-subtle/40 px-6 py-12 text-center">
            <span className="grid size-12 place-items-center rounded-full bg-surface text-ink">
              <Heart className="size-5" aria-hidden />
            </span>
            <h3 className="text-h4 font-semibold text-ink">Nothing saved yet</h3>
            <p className="max-w-[38ch] text-body-sm leading-relaxed text-muted">
              Use the heart on any product to keep it here. Saving a board does not reserve stock or send anything to Plusmark.
            </p>
            <ButtonLink href="/shop" size="sm" className="mt-1 h-11 rounded-full px-5">Browse the catalogue</ButtonLink>
          </div>
        ) : (
          <>
            {!signedIn && (
              <div className="rounded-2xl bg-subtle/50 px-4 py-3 text-caption leading-relaxed text-muted">
                Saved in this browser only. Sign in and these boards move onto your account.
              </div>
            )}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {products.map((product) => (
                <article key={product.slug} className={`${CARD} group flex flex-col overflow-hidden`}>
                  <LinkCardImage product={product} />
                  <div className="flex flex-1 flex-col gap-1 px-4 pb-3 pt-3">
                    <LinkCardName product={product} />
                    <PriceRange product={product} className="mt-1" />
                  </div>
                  <div className="flex items-center justify-between gap-2 border-t border-line px-3 py-2.5">
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-10 rounded-full px-3 text-caption text-muted hover:text-danger"
                      onClick={() => wishlist.toggle(product.slug)}
                      aria-label={`Remove ${product.name} from saved boards`}
                    >
                      <Trash2 className="size-4" aria-hidden />
                      Remove
                    </Button>
                    <ButtonLink href={productPath(product)} variant="secondary" size="sm" className="h-10 rounded-full border-0 bg-surface px-4 hover:bg-hair">
                      View product <ArrowUpRight className="size-4" aria-hidden />
                    </ButtonLink>
                  </div>
                </article>
              ))}
            </div>
          </>
        )}
        <QuickView product={quick} open={quick !== null} onClose={() => setQuick(null)} />
      </div>
    );
  }

  return (
    <div className="pm-shell py-16 lg:py-20">
      <Breadcrumbs trail={[{ label: "Home", href: "/" }, { label: "Wishlist" }]} />
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-line pb-lg">
        <div>
          <h1 className="font-display text-h1 font-extrabold text-ink">Saved boards</h1>
          <p className="mt-2 max-w-reading text-body-sm text-muted">
            {signedIn
              ? "Saved to your account so you can compare sizes and series before you order."
              : "Saved in this browser so you can compare sizes and series before you order."}
          </p>
        </div>
        {wishlist.hydrated && <p className="tabular text-caption text-muted">{products.length} saved</p>}
      </header>

      {!wishlist.hydrated ? (
        <GridSkeleton count={4} />
      ) : products.length === 0 ? (
        <EmptyState
          title="Nothing saved yet"
          body="Use the heart on any product to keep it here. Saving a board does not reserve stock or send anything to Plusmark."
          action={{ label: "Browse the catalogue", href: "/shop" }}
          icon={<Heart className="size-6" aria-hidden />}
        />
      ) : (
        <>
          {!signedIn && (
            <Notice tone="info" title="Saved in this browser only">
              Sign in to keep this list on your account and open it on another device.{" "}
              <Link href="/login?next=/account/wishlist" className="underline decoration-line-strong underline-offset-4 hover:text-ink">
                Sign in
              </Link>
            </Notice>
          )}
          <div className="grid grid-cols-2 gap-x-3 gap-y-6 sm:gap-x-4 sm:gap-y-8 md:grid-cols-3 lg:grid-cols-5">
            {products.map((product) => (
              <ProductCard key={product.slug} product={product} onQuickView={setQuick} />
            ))}
          </div>
        </>
      )}
      <QuickView product={quick} open={quick !== null} onClose={() => setQuick(null)} />
    </div>
  );
}

function LinkCardImage({ product }: { product: Product }) {
  return (
    <Link href={productPath(product)} className="relative block aspect-[4/3] overflow-hidden bg-surface p-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-inset" aria-label={`${product.name} — view product`}>
      <ProductImage
        asset={product.media[0] ?? null}
        name={product.name}
        categoryId={product.categoryId}
        sizes="(max-width: 639px) 90vw, (max-width: 1023px) 45vw, 30vw"
        className="h-full w-full object-contain"
      />
    </Link>
  );
}

function LinkCardName({ product }: { product: Product }) {
  return (
    <Link href={productPath(product)} className="line-clamp-2 text-body-sm font-semibold text-ink underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
      {product.name}
    </Link>
  );
}
