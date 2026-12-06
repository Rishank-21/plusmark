"use client";

import { useMemo } from "react";
import Link from "next/link";
import { useStorefrontTheme } from "@/components/layout/StorefrontThemeProvider";
import { formatInr } from "@/lib/format";
import { couponSummary, useCouponCopy, useOfferSummary } from "@/lib/use-offer-summary";

interface OfferPill {
  id: string;
  label: string;
  code?: string;
  href?: string;
}

export function OfferTickerStrip() {
  const { offerStrip } = useStorefrontTheme();
  const { settings, activeCoupons } = useOfferSummary();
  const { copiedCode, copyCoupon: copyCode } = useCouponCopy();

  const items: OfferPill[] = useMemo(() => {
    const list: OfferPill[] = [];

    if (settings === null) {
      list.push({
        id: "free-delivery",
        label: "Free Delivery on orders above ₹999 across India",
        href: "/shop"
      });
    } else if (settings.freeShippingOverInr === 0) {
      list.push({
        id: "free-delivery",
        label: "Free Pan-India Delivery on all orders",
        href: "/shop"
      });
    } else if (settings.freeShippingOverInr && settings.freeShippingOverInr > 0) {
      list.push({
        id: "free-delivery",
        label: `Free Delivery on orders above ${formatInr(settings.freeShippingOverInr)}`,
        href: "/shop"
      });
    } else {
      list.push({
        id: "flat-delivery",
        label: `Pan-India Dispatch from ${formatInr(settings.shippingFlatInr)} · Ahmedabad Pickup Free`,
        href: "/shop"
      });
    }

    for (const c of activeCoupons.slice(0, 3)) {
      list.push({
        id: `coupon-${c.code}`,
        code: c.code,
        label: couponSummary(c)
      });
    }

    list.push(
      {
        id: "whiteboard-sale",
        label: "Whiteboard Collection — Factory Direct Pricing",
        href: "/shop/white-boards"
      },
      {
        id: "ahmedabad-pickup",
        label: "Free Self-Pickup at Ahmedabad Works",
        href: "/contact"
      },
      {
        id: "gst-invoice",
        label: "100% GST Tax Invoice with HSN on Every Order",
        href: "/shop"
      },
      {
        id: "bulk-quotes",
        label: "Schools, Coaching & Office Bulk Quotes",
        href: "/contact"
      }
    );

    return list;
  }, [settings, activeCoupons]);

  if (!offerStrip.enabled) return null;

  const renderGroup = (clone = false) => (
    <div className="flex shrink-0 items-center" aria-hidden={clone || undefined}>
      {items.map((item) => (
        <div
          key={`${clone ? "clone" : "live"}-${item.id}`}
          className="flex shrink-0 items-center whitespace-nowrap px-4 sm:px-6"
        >
          {item.code ? (
            <button
              type="button"
              tabIndex={clone ? -1 : undefined}
              onClick={() => void copyCode(item.code!)}
              aria-label={`Copy discount code ${item.code}: ${item.label}`}
              className="group inline-flex items-center gap-2 text-[0.75rem] font-semibold tracking-[0.015em] transition-opacity hover:opacity-85"
            >
              <span>{item.label}</span>
              <span
                className="inline-flex items-center rounded border border-dashed px-2 py-0.5 font-mono text-[0.6875rem] font-bold tracking-wider transition-transform group-hover:scale-[1.03]"
                style={{
                  backgroundColor: "var(--pm-offer-accent)",
                  color: "var(--pm-offer-on-accent)",
                  borderColor: "var(--pm-offer-border)"
                }}
              >
                {copiedCode === item.code ? "COPIED" : item.code}
              </span>
            </button>
          ) : item.href ? (
            <Link
              href={item.href}
              prefetch={false}
              tabIndex={clone ? -1 : undefined}
              className="text-[0.75rem] font-semibold tracking-[0.015em] underline-offset-4 hover:underline"
            >
              {item.label}
            </Link>
          ) : (
            <span className="text-[0.75rem] font-semibold tracking-[0.015em]">{item.label}</span>
          )}
          <span
            className="ml-6 select-none font-mono text-[0.6875rem] opacity-45 sm:ml-8"
            aria-hidden
          >
            |
          </span>
        </div>
      ))}
    </div>
  );

  return (
    <div
      className={offerStrip.paperCut ? "pm-offer-paper-cut-wrap relative z-20 -mb-[7px] w-full" : "relative z-20 w-full"}
      role="region"
      aria-label="Current delivery and discount offers"
    >
      <div
        className="pm-offer-strip relative w-full overflow-hidden"
        style={!offerStrip.paperCut ? { borderBottom: "1px dashed var(--pm-offer-border)" } : undefined}
      >
        <div className="pm-offer-track flex h-9 items-center">
          {renderGroup(false)}
          {renderGroup(true)}
        </div>
      </div>
      {offerStrip.paperCut && <div className="pm-offer-paper-cut pointer-events-none" aria-hidden />}
    </div>
  );
}
