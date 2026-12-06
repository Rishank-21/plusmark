"use client";

import { useCallback, useMemo, useState } from "react";
import { fetchPublicCoupons, fetchPublicSettings, type PublicSettings } from "@/lib/backend/storefront";
import { formatInr } from "@/lib/format";
import { useTabResync } from "@/lib/useTabResync";
import { useToast } from "@/state/toast";
import type { Coupon } from "@/types";

const DEFAULT_FALLBACK_COUPON: Coupon = {
  id: "default-flat100",
  code: "FLAT100",
  description: "₹100 OFF orders above ₹999",
  kind: "flat",
  value: 100,
  minimumOrderInr: 999,
  active: true,
  startsAt: "",
  endsAt: "",
  usageLimit: null,
  usedCount: 0
};

export function couponSummary(coupon: Coupon): string {
  if (coupon.description?.trim()) return coupon.description.trim();
  const minNote = coupon.minimumOrderInr > 0 ? ` on orders over ${formatInr(coupon.minimumOrderInr)}` : "";
  if (coupon.kind === "percent") return `${coupon.value}% OFF${minNote}`;
  if (coupon.kind === "flat") return `${formatInr(coupon.value)} OFF${minNote}`;
  return `Free Delivery${minNote}`;
}

export function couponBenefitShort(coupon: Coupon): string {
  if (coupon.kind === "percent") return `${coupon.value}% extra off`;
  if (coupon.kind === "flat") return `${formatInr(coupon.value)} extra off`;
  return "Free delivery";
}

export function useCouponCopy() {
  const toast = useToast();
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  const copyCoupon = useCallback(
    async (code: string, message?: string) => {
      try {
        await navigator.clipboard.writeText(code);
      } catch {
        /* ignore clipboard denial in insecure contexts */
      }
      setCopiedCode(code);
      toast.push(message ?? `Coupon code ${code} copied — apply it in cart or checkout.`, "success");
      window.setTimeout(() => {
        setCopiedCode((cur) => (cur === code ? null : cur));
      }, 2400);
    },
    [toast]
  );

  return { copiedCode, copyCoupon };
}

export function useOfferSummary() {
  const [settings, setSettings] = useState<PublicSettings | null>(null);
  const [coupons, setCoupons] = useState<Coupon[] | null>(null);

  useTabResync((isAlive) => {
    void fetchPublicSettings()
      .then((res) => {
        if (isAlive()) setSettings(res);
      })
      .catch(() => {});
    void fetchPublicCoupons()
      .then((rows) => {
        if (isAlive()) setCoupons(rows);
      })
      .catch(() => {});
  });

  const activeCoupons = useMemo(
    () => (coupons ? coupons.filter((c) => c.active) : [DEFAULT_FALLBACK_COUPON]),
    [coupons]
  );

  const freeShippingThreshold = settings === null ? 999 : settings.freeShippingOverInr;
  const leadCoupon = activeCoupons[0] ?? null;

  return {
    settings,
    coupons,
    activeCoupons,
    leadCoupon,
    freeShippingThreshold
  };
}
