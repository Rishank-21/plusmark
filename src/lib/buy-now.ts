import { getProduct, variantOf } from "@/lib/catalog";
import { DEMO_PRICING_ENABLED } from "@/lib/config";
import { variantLabel } from "@/lib/format";
import type { CartLine, CartLineView } from "@/types";

export const BUY_NOW_STORAGE_KEY = "plusmark.buy-now.v1";

/**
 * Stores a single Buy Now item separately from the persistent shopping cart
 * (sessionStorage only) so `/checkout?mode=buy-now` bills only that item and
 * leaves any existing cart items completely untouched.
 */
export function setBuyNowItem(input: {
  productId: string;
  variantId: string;
  colour?: string | null;
  quantity?: number;
}): { ok: boolean; message: string; line?: CartLine } {
  const product = getProduct(input.productId);
  if (!product) return { ok: false, message: "That product is no longer listed." };
  const variant = variantOf(product, input.variantId);
  if (!variant) return { ok: false, message: "Choose an available size before continuing." };
  if (!variant.available) return { ok: false, message: `${variantLabel(variant)} is not available right now.` };
  if (variant.priceMode === "on_request" || variant.priceInr === null || !DEMO_PRICING_ENABLED) {
    return { ok: false, message: "This size is quoted on request. Use Send an enquiry or WhatsApp instead." };
  }

  const colour = input.colour ?? null;
  const qty = Math.min(999, Math.max(product.minimumOrderQuantity, Math.floor(Number(input.quantity) || 1)));
  const slugColour = colour ? colour.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") : "default";
  const line: CartLine = {
    id: `buynow-${variant.id}-${slugColour}-${Date.now().toString(36)}`,
    productId: product.slug,
    variantId: variant.id,
    colour,
    quantity: qty,
    addedAt: new Date().toISOString()
  };

  if (typeof window !== "undefined") {
    try {
      window.sessionStorage.setItem(BUY_NOW_STORAGE_KEY, JSON.stringify(line));
    } catch {
      return { ok: false, message: "Could not start Buy Now in this browser session. Please try Add to cart." };
    }
  }

  return { ok: true, message: `Checking out ${product.name} — ${variantLabel(variant)}.`, line };
}

export function readBuyNowItem(): CartLine | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.sessionStorage.getItem(BUY_NOW_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<CartLine> | null;
    if (
      !parsed ||
      typeof parsed.productId !== "string" ||
      typeof parsed.variantId !== "string" ||
      typeof parsed.quantity !== "number" ||
      !Number.isFinite(parsed.quantity) ||
      parsed.quantity < 1
    ) {
      return null;
    }
    return {
      id: typeof parsed.id === "string" && parsed.id ? parsed.id : `buynow-${parsed.variantId}`,
      productId: parsed.productId,
      variantId: parsed.variantId,
      colour: typeof parsed.colour === "string" ? parsed.colour : null,
      quantity: Math.min(999, Math.max(1, Math.floor(parsed.quantity))),
      addedAt: typeof parsed.addedAt === "string" ? parsed.addedAt : new Date().toISOString()
    };
  } catch {
    return null;
  }
}

export function clearBuyNowItem(): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.removeItem(BUY_NOW_STORAGE_KEY);
  } catch {
    /* ignore */
  }
}

export function resolveBuyNowView(line: CartLine | null): CartLineView | null {
  if (!line) return null;
  const product = getProduct(line.productId);
  if (!product) return null;
  const variant = variantOf(product, line.variantId);
  if (!variant) {
    return { ...line, product, variant: null, lineTotalInr: null, problem: "unknown_variant" };
  }
  return {
    ...line,
    product,
    variant,
    lineTotalInr: variant.priceInr === null ? null : variant.priceInr * line.quantity,
    problem: !variant.available ? "unavailable" : null
  };
}
