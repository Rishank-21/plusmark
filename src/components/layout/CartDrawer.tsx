"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";
import { X, Trash2, Ticket, Copy } from "lucide-react";
import { ButtonLink } from "@/components/ui/Button";
import { QuantityStepper } from "@/components/ui/QuantityStepper";
import { ProductImage } from "@/components/ui/ProductImage";
import { allLinesPriced } from "@/components/checkout/cart-support";
import { EmptyState } from "@/components/ui/States";
import { formatInr, variantLabel } from "@/lib/format";
import { productPath } from "@/lib/product-urls";
import { couponBenefitShort, useCouponCopy, useOfferSummary } from "@/lib/use-offer-summary";
import { useCart } from "@/state/cart";

export function CartDrawer() {
  const cart = useCart();
  const { leadCoupon, freeShippingThreshold } = useOfferSummary();
  const { copiedCode, copyCoupon } = useCouponCopy();
  const panelRef = useRef<HTMLElement | null>(null);
  const open = cart.drawerOpen;
  const closeDrawer = cart.closeDrawer;

  useEffect(() => {
    if (!open) return;
    const previousFocus = document.activeElement as HTMLElement | null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    panelRef.current?.querySelector<HTMLElement>("button, a[href]")?.focus();

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        closeDrawer();
        return;
      }
      if (event.key !== "Tab" || !panelRef.current) return;
      const focusable = Array.from(
        panelRef.current.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
        )
      ).filter((element) => element.getClientRects().length > 0);
      if (focusable.length === 0) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = previousOverflow;
      previousFocus?.focus();
    };
  }, [open, closeDrawer]);

  if (!cart.drawerOpen) return null;

  const showSubtotal = cart.totals.subtotalInr !== null;

  return (
    <div className="fixed inset-0 z-[700]">
      <div className="absolute inset-0 bg-scrim/50" onClick={cart.closeDrawer} aria-hidden />
      <aside
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label="Shopping cart"
        className="absolute inset-y-0 right-0 flex w-[min(26rem,92vw)] flex-col bg-surface shadow-drawer animate-slide-in-right"
      >
        <header className="flex items-center justify-between px-5 pb-2 pt-5">
          <h2 className="font-display text-h3 font-bold text-ink">
            Your cart{cart.count > 0 && <span className="ml-2 tabular text-body-sm text-muted">({cart.count})</span>}
          </h2>
          <button
            type="button"
            onClick={cart.closeDrawer}
            aria-label="Close cart"
            className="-mr-2 flex size-10 items-center justify-center rounded-xs text-muted transition-colors hover:bg-subtle hover:text-ink"
          >
            <X className="size-5" aria-hidden />
          </button>
        </header>

        <div className="flex-1 overflow-y-auto px-5 py-4">
          {cart.hydrated && cart.views.length > 0 && showSubtotal && (leadCoupon || (freeShippingThreshold !== null && freeShippingThreshold > 0)) && (() => {
            const subtotal = cart.totals.subtotalInr ?? 0;
            const threshold = Math.max(leadCoupon?.minimumOrderInr ?? 0, freeShippingThreshold ?? 0) || 999;
            const remaining = Math.max(0, threshold - subtotal);
            const pct = Math.min(100, Math.round((subtotal / threshold) * 100));
            const unlocked = remaining === 0;
            const copied = Boolean(leadCoupon && copiedCode === leadCoupon.code);

            return (
              <div
                className="pm-paper-slip mb-4 rounded-xl px-3.5 py-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="flex items-center gap-1.5 text-[0.75rem] font-semibold leading-snug">
                    <Ticket className="size-3.5 shrink-0" style={{ color: "var(--pm-paper-accent)" }} aria-hidden />
                    <span>
                      {unlocked
                        ? leadCoupon
                          ? `Free delivery & ${couponBenefitShort(leadCoupon)} unlocked!`
                          : "Qualifies for Free Pan-India Delivery!"
                        : `Add ${formatInr(remaining)} more for ${
                            leadCoupon ? `${couponBenefitShort(leadCoupon)} & Free Delivery` : "Free Delivery"
                          }`}
                    </span>
                  </p>
                  {leadCoupon && unlocked && (
                    <button
                      type="button"
                      onClick={() => void copyCoupon(leadCoupon.code)}
                      className="inline-flex shrink-0 items-center gap-1 rounded border-0 px-2 py-0.5 font-mono text-[0.6875rem] font-bold tracking-wider"
                      style={{
                        backgroundColor: "var(--pm-offer-accent)",
                        color: "var(--pm-offer-on-accent)"
                      }}
                    >
                      <span>{copied ? "COPIED" : leadCoupon.code}</span>
                      {!copied && <Copy className="size-2.5" aria-hidden />}
                    </button>
                  )}
                </div>
                <div
                  className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-surface/80"
                  role="progressbar"
                  aria-valuenow={pct}
                  aria-valuemin={0}
                  aria-valuemax={100}
                >
                  <div
                    className="h-full rounded-full transition-all duration-300"
                    style={{
                      width: `${pct}%`,
                      backgroundColor: "var(--pm-paper-accent)"
                    }}
                  />
                </div>
              </div>
            );
          })()}

          {!cart.hydrated ? (
            <div className="flex flex-col gap-4">
              {[0, 1].map((i) => (
                <div key={i} className="flex gap-3">
                  <div className="pm-skeleton size-20 shrink-0 rounded-xs" />
                  <div className="flex flex-1 flex-col gap-2 py-1">
                    <div className="pm-skeleton h-4 w-3/4 rounded-xs" />
                    <div className="pm-skeleton h-3 w-1/3 rounded-xs" />
                  </div>
                </div>
              ))}
            </div>
          ) : cart.views.length === 0 ? (
            <EmptyState
              compact
              title="Nothing in your cart yet"
              body="Boards are made to order in Ahmedabad and dispatched across India. Add a size to your cart to order online."
              action={{ label: "Browse the catalogue", href: "/shop" }}
            />
          ) : (
            <ul className="flex flex-col gap-1">
              {cart.views.map((line) => (
                <li key={line.id} className="flex gap-3.5 rounded-xl px-2 py-3 transition-colors hover:bg-subtle/50">
                  <Link href={productPath(line.product)} onClick={cart.closeDrawer} className="size-[4.5rem] shrink-0 overflow-hidden rounded-md bg-white lg:size-20 lg:rounded-lg">
                    <ProductImage
                      asset={line.product.media[0] ?? null}
                      name={line.product.name}
                      categoryId={line.product.categoryId}
                      preset="thumb"
                      sizes="72px"
                      className="size-full object-contain"
                    />
                  </Link>
                  <div className="flex min-w-0 flex-1 flex-col gap-1">
                    <div className="flex items-start justify-between gap-2">
                      <Link
                        href={productPath(line.product)}
                        onClick={cart.closeDrawer}
                        className="line-clamp-2 text-[0.9375rem] font-semibold leading-5 text-ink hover:text-ink lg:text-body-sm lg:font-medium lg:leading-snug"
                      >
                        {line.product.name}
                      </Link>
                      <button
                        type="button"
                        onClick={() => cart.remove(line.id)}
                        aria-label={`Remove ${line.product.name} from cart`}
                        className="-mr-1 flex size-11 shrink-0 items-center justify-center rounded-xs text-muted transition-colors hover:bg-subtle hover:text-danger lg:size-10"
                      >
                        <Trash2 className="size-4" aria-hidden />
                      </button>
                    </div>
                    <p className="flex flex-wrap items-center gap-1.5 text-[0.75rem] text-muted lg:text-caption">
                      <span>
                        {line.variant ? variantLabel(line.variant) : "Size no longer offered"}
                        {line.colour ? ` · ${line.colour}` : ""}
                      </span>
                      <span className="tabular">· {line.variant?.sku}</span>
                    </p>
                    {line.problem && (
                      <p className="text-caption font-medium text-danger">
                        {line.problem === "unavailable"
                          ? "This size is not available. Choose another size on the product page."
                          : "This size was removed from the catalogue."}
                      </p>
                    )}
                    <div className="mt-1 flex items-center justify-between gap-3">
                      <QuantityStepper
                        value={line.quantity}
                        onChange={(q) => cart.setQuantity(line.id, q)}
                        size="sm"
                        min={line.product.minimumOrderQuantity}
                        disabled={Boolean(line.problem)}
                      />
                      <span className="tabular text-body-sm font-medium text-ink">
                        {line.lineTotalInr === null ? "On request" : formatInr(line.lineTotalInr)}
                      </span>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        {cart.views.length > 0 && (
          <footer className="border-t border-line bg-subtle/60 px-5 pb-[max(1rem,env(safe-area-inset-bottom))] pt-4 lg:border-t-0">
            <div className="flex items-baseline justify-between">
              <p className="text-body-sm text-muted">Subtotal</p>
              <p className="tabular font-display text-price font-bold text-ink">
                {showSubtotal ? formatInr(cart.totals.subtotalInr ?? 0) : "Price on request"}
              </p>
            </div>
            <p className="mt-1 text-caption text-muted">
              {showSubtotal
                ? "GST and delivery charges are confirmed at checkout for your state."
                : "Plusmark confirms the price for made-to-order sizes."}
            </p>
            <div className="mt-4 flex flex-col gap-2">
              <ButtonLink href="/checkout" onClick={cart.closeDrawer} fullWidth disabled={!allLinesPriced(cart.views)}>
                Proceed to checkout
              </ButtonLink>
              <ButtonLink href="/cart" variant="secondary" onClick={cart.closeDrawer} fullWidth>
                View full cart
              </ButtonLink>
              <button
                type="button"
                onClick={cart.closeDrawer}
                className="mt-1 min-h-11 text-[0.875rem] text-muted underline decoration-line-strong underline-offset-4 hover:text-ink lg:min-h-0 lg:text-caption"
              >
                Continue shopping
              </button>
            </div>
          </footer>
        )}
      </aside>
    </div>
  );
}
