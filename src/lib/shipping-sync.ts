import {
  normalizeStorefrontPolicies,
  type PolicySectionData,
  type StorefrontPoliciesMap
} from "@/lib/storefront-policies";

export interface ShippingConfig {
  shippingFlatInr: number;
  freeShippingOverInr: number | null;
}

export type ShippingModeKind = "free" | "threshold" | "flat";

export interface ShippingModeDescription {
  mode: ShippingModeKind;
  badgeLabel: string;
  tickerLabel: string;
  policySummary: string;
  policyConfirmedBullet: string;
  policyFeeParagraph: string;
  /** Returns exact Google Merchant `<g:price>` string (e.g. "0.00 INR" or "60.00 INR") for an item price. */
  merchantShippingPrice: (itemPriceInr: number) => string;
}

function inrPlain(amount: number): string {
  const rounded = Math.round(amount);
  return `₹${rounded.toLocaleString("en-IN")}`;
}

function safeNonNeg(value: number | null | undefined): number {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

export function normalizeShippingConfig(raw: {
  shippingFlatInr?: number | null;
  freeShippingOverInr?: number | null;
}): ShippingConfig {
  const flat = safeNonNeg(raw.shippingFlatInr);
  const rawFree = raw.freeShippingOverInr;
  const freeOver =
    rawFree === null || rawFree === undefined || Number.isNaN(Number(rawFree))
      ? null
      : Math.max(0, Number(rawFree));
  return { shippingFlatInr: flat, freeShippingOverInr: freeOver };
}

export function isSameShippingConfig(a: ShippingConfig, b: ShippingConfig): boolean {
  return a.shippingFlatInr === b.shippingFlatInr && a.freeShippingOverInr === b.freeShippingOverInr;
}

export function describeShippingMode(input: {
  shippingFlatInr?: number | null;
  freeShippingOverInr?: number | null;
}): ShippingModeDescription {
  const cfg = normalizeShippingConfig(input);
  const flat = cfg.shippingFlatInr;
  const freeOver = cfg.freeShippingOverInr;

  // free_shipping_over_inr === 0 makes compute_cart return 0 for every order in every state.
  if (freeOver === 0 || (flat === 0 && (freeOver === null || freeOver <= 0))) {
    return {
      mode: "free",
      badgeLabel: "FREE DELIVERY (₹0)",
      tickerLabel: "Free Delivery across India",
      policySummary: "Free delivery across India with working-day dispatch timelines from our Narolgam, Ahmedabad workshop.",
      policyConfirmedBullet: "Standard delivery across India is free on all online orders.",
      policyFeeParagraph:
        "Delivery charges are free across India on online orders placed through our storefront. Factory pickup from Ahmedabad is also free.",
      merchantShippingPrice: () => "0.00 INR"
    };
  }

  if (freeOver !== null && freeOver > 0 && flat > 0) {
    const flatLabel = inrPlain(flat);
    const overLabel = inrPlain(freeOver);
    return {
      mode: "threshold",
      badgeLabel: `FREE ABOVE ${overLabel} · FLAT ${flatLabel}`,
      tickerLabel: `Free Delivery on orders above ${overLabel}`,
      policySummary: `Pan-India delivery from our Narolgam, Ahmedabad workshop (${flatLabel} standard delivery; free on orders of ${overLabel} and above).`,
      policyConfirmedBullet: `Delivery is ${flatLabel} standard (${overLabel}+ orders qualify for free delivery; state-wise rates apply where configured).`,
      policyFeeParagraph: `Standard delivery is ${flatLabel} on orders below ${overLabel}, and free on orders of ${overLabel} or above (state-wise courier rates may apply at checkout where configured). Factory pickup from Ahmedabad is always free.`,
      merchantShippingPrice: (itemPriceInr: number) =>
        itemPriceInr >= freeOver ? "0.00 INR" : `${flat.toFixed(2)} INR`
    };
  }

  if (flat > 0) {
    const flatLabel = inrPlain(flat);
    return {
      mode: "flat",
      badgeLabel: `PAID DELIVERY (${flatLabel} FLAT)`,
      tickerLabel: `Pan-India Delivery · ${flatLabel} flat shipping`,
      policySummary: `Pan-India delivery from our Narolgam, Ahmedabad workshop (${flatLabel} standard delivery; free factory pickup).`,
      policyConfirmedBullet: `Standard delivery is ${flatLabel} across India (state-wise rates apply where configured).`,
      policyFeeParagraph: `Standard delivery is ${flatLabel} on online orders (state-wise courier rates may apply at checkout where configured). Factory pickup from Ahmedabad is free.`,
      merchantShippingPrice: () => `${flat.toFixed(2)} INR`
    };
  }

  // Fallback when flat === 0 and freeOver > 0 (e.g. zones only below threshold)
  const overLabel = inrPlain(freeOver ?? 0);
  return {
    mode: "threshold",
    badgeLabel: `FREE ABOVE ${overLabel}`,
    tickerLabel: `Free Delivery on orders above ${overLabel}`,
    policySummary: `Pan-India delivery from our Narolgam, Ahmedabad workshop (free on orders of ${overLabel} and above).`,
    policyConfirmedBullet: `Free delivery on orders of ${overLabel} and above; delivery charges apply below ${overLabel} at checkout.`,
    policyFeeParagraph: `Delivery is free on orders of ${overLabel} and above. For orders below ${overLabel}, applicable delivery charges are shown clearly at checkout. Factory pickup from Ahmedabad is always free.`,
    merchantShippingPrice: (itemPriceInr: number) => (itemPriceInr >= (freeOver ?? 0) ? "0.00 INR" : "0.00 INR")
  };
}

/**
 * Updates the `shipping` policy text cleanly to match live store_settings shipping mode
 * without wiping unrelated custom sections written by Admin.
 */
export function syncPoliciesForShipping(
  rawPolicies: unknown,
  shipping: ShippingConfig,
  updatedAtIso = new Date().toISOString()
): StorefrontPoliciesMap {
  const map = normalizeStorefrontPolicies(rawPolicies);
  const desc = describeShippingMode(shipping);
  const current = map.shipping;

  // Replace the first confirmed bullet if it mentions delivery/free/shipping; otherwise prepend it.
  const otherBullets = current.confirmed.filter(
    (b) => !/(standard delivery|delivery is|free delivery on orders)/i.test(b)
  );
  const nextConfirmed = [desc.policyConfirmedBullet, ...otherBullets];

  let updatedFeeSection = false;
  const nextSections: PolicySectionData[] = current.sections.map((sec) => {
    if (!/shipping fee|delivery charge|freight/i.test(sec.title)) return sec;
    updatedFeeSection = true;
    const paras = sec.paragraphs ?? [];
    const keptParas = paras.length > 1 ? paras.slice(1) : [];
    return {
      ...sec,
      title: "Shipping fees",
      paragraphs: [desc.policyFeeParagraph, ...keptParas]
    };
  });

  if (!updatedFeeSection) {
    nextSections.push({
      title: "Shipping fees",
      paragraphs: [desc.policyFeeParagraph]
    });
  }

  return {
    ...map,
    shipping: {
      ...current,
      summary: desc.policySummary,
      confirmed: nextConfirmed,
      sections: nextSections,
      updatedAt: updatedAtIso
    }
  };
}
