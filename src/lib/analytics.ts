"use client";

import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import type { CartLine } from "@/types";

export type StoreAnalyticsEventType =
  | "page_view"
  | "product_view"
  | "add_to_cart"
  | "begin_checkout";

const SESSION_KEY = "plusmark.sid.v1";
const BOT_RE = /bot|crawl|spider|slurp|mediapartners|lighthouse|headlesschrome/i;

function makeId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `pm_${crypto.randomUUID().replace(/-/g, "")}`;
  }
  return `pm_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 12)}`;
}

/** Persistent anonymous browser session ID used for guest + logged-in traffic stats (no IP / no 3rd-party cookies). */
export function getAnalyticsSessionId(): string | null {
  if (typeof window === "undefined") return null;
  try {
    const existing = window.localStorage.getItem(SESSION_KEY);
    if (existing && existing.length >= 8 && existing.length <= 64) return existing;
    const next = makeId().slice(0, 64);
    window.localStorage.setItem(SESSION_KEY, next);
    return next;
  } catch {
    return null;
  }
}

export function isLikelyBot(): boolean {
  if (typeof navigator === "undefined") return true;
  return BOT_RE.test(navigator.userAgent || "");
}

export function detectDevice(): "mobile" | "tablet" | "desktop" {
  if (typeof window === "undefined") return "desktop";
  const w = window.innerWidth;
  if (w < 768) return "mobile";
  if (w < 1024) return "tablet";
  return "desktop";
}

export function getExternalReferrerHost(): string {
  if (typeof document === "undefined" || !document.referrer) return "direct";
  try {
    const refUrl = new URL(document.referrer);
    const host = refUrl.hostname.toLowerCase().replace(/^www\./, "");
    const selfHost = typeof window !== "undefined" ? window.location.hostname.toLowerCase().replace(/^www\./, "") : "";
    if (!host || host === selfHost || host === "localhost" || host === "127.0.0.1") {
      return "direct";
    }
    return host.slice(0, 100);
  } catch {
    return "direct";
  }
}

export function trackStoreEvent(input: {
  eventType: StoreAnalyticsEventType;
  path?: string | null;
  productSlug?: string | null;
  variantId?: string | null;
  quantity?: number | null;
}): void {
  if (typeof window === "undefined" || isLikelyBot()) return;
  const path = (input.path ?? window.location.pathname ?? "").split("?")[0].split("#")[0];
  if (path === "/admin" || path.startsWith("/admin/")) return;

  const sessionId = getAnalyticsSessionId();
  if (!sessionId) return;

  const client = getSupabaseBrowserClient();
  if (!client) return;

  const qty =
    typeof input.quantity === "number" && Number.isFinite(input.quantity)
      ? Math.max(1, Math.min(999, Math.round(input.quantity)))
      : null;

  void Promise.resolve(
    (client.rpc as unknown as (fn: string, args: Record<string, unknown>) => Promise<unknown>)("track_store_event", {
      p_session_id: sessionId,
      p_event_type: input.eventType,
      p_path: path || "/",
      p_product_slug: input.productSlug ?? null,
      p_variant_id: input.variantId ?? null,
      p_quantity: qty,
      p_device: detectDevice(),
      p_referrer_host: getExternalReferrerHost()
    })
  ).catch(() => {
    /* analytics is strictly non-blocking */
  });
}

export function syncGuestCartSnapshot(items: CartLine[]): void {
  if (typeof window === "undefined" || isLikelyBot()) return;
  const sessionId = getAnalyticsSessionId();
  if (!sessionId) return;

  const client = getSupabaseBrowserClient();
  if (!client) return;

  const payload = items.slice(0, 30).map((l) => ({
    productId: l.productId,
    variantId: l.variantId,
    colour: l.colour ?? null,
    quantity: l.quantity,
    addedAt: l.addedAt
  }));

  void Promise.resolve(
    (client.rpc as unknown as (fn: string, args: Record<string, unknown>) => Promise<unknown>)(
      "sync_guest_cart_snapshot",
      {
        p_session_id: sessionId,
        p_items: payload
      }
    )
  ).catch(() => {
    /* non-fatal */
  });
}
