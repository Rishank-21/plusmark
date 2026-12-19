"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { findProductForOrderLine, getProduct, variantOf } from "@/lib/catalog";
import { DEMO_PRICING_ENABLED, STORAGE_KEYS } from "@/lib/config";
import { variantLabel } from "@/lib/format";
import { computeTotals, defaultShippingMethod, findCoupon, SHIPPING_METHODS } from "@/lib/pricing";
import { useLiveShipping } from "@/components/checkout/shipping-store";
import { getRemoteCart, saveRemoteCart } from "@/lib/supabase/account";
import { syncGuestCartSnapshot, trackStoreEvent } from "@/lib/analytics";
import { readJson, writeJson } from "@/lib/storage";
import { useSession } from "@/state/session";
import type { CartLine, CartLineView, Coupon, Order, ShippingMethod } from "@/types";

interface CartContextValue {
  lines: CartLine[];
  views: CartLineView[];
  count: number;
  hydrated: boolean;
  drawerOpen: boolean;
  add: (input: { productId: string; variantId: string; colour?: string | null; quantity?: number }) => { ok: boolean; message: string };
  setQuantity: (lineId: string, quantity: number) => void;
  remove: (lineId: string) => void;
  clear: () => void;
  rememberPlacedOrder: (orderId: string) => void;
  restoreOrderLines: (order: Order, options?: { force?: boolean }) => number;
  openDrawer: () => void;
  closeDrawer: () => void;
  couponCode: string | null;
  applyCoupon: (code: string, coupons: Coupon[]) => { ok: boolean; message: string };
  /** Stores a code the server has already accepted for this cart. */
  setCoupon: (code: string) => void;
  clearCoupon: () => void;
  shippingMethod: ShippingMethod;
  setShippingMethod: (method: ShippingMethod) => void;
  totals: ReturnType<typeof computeTotals>;
}

const CartContext = createContext<CartContextValue | null>(null);

/** Used only when the live table has no method to offer. */
const UNSET_SHIPPING: ShippingMethod = {
  id: "unset",
  name: "Shipping to be confirmed",
  description: "No dispatch method is currently available. Plusmark will confirm freight with the order.",
  priceInr: null,
  etaMinDays: null,
  etaMaxDays: null,
  available: false,
  configured: false
};

type StoredCartShape = { lines: CartLine[]; couponCode: string | null; shippingMethodId: string };
const CART_OWNER_KEY = "plusmark.cart.owner.v1";
const PLACED_AWAITING_KEY = "plusmark.placed-awaiting.v1";
const RESTORED_CANCELLED_KEY = "plusmark.restored-cancelled.v1";

function readIdList(key: string): string[] {
  const raw = readJson<unknown>(key, []);
  return Array.isArray(raw) ? raw.filter((v): v is string => typeof v === "string" && v.length > 0) : [];
}

function writeIdList(key: string, ids: string[], limit: number): void {
  writeJson(key, ids.slice(0, limit));
}

function isPreDeliveryCancelled(order: Order): boolean {
  if (order.status !== "cancelled") return false;
  if (order.shipment?.awb) return false;
  return !(order.shipment?.events ?? []).some((e) => e.status === "dispatched" || e.status === "delivered");
}

function resolveCartLinesFromOrder(order: Order): CartLine[] {
  const restored: CartLine[] = [];
  for (const line of order.lines) {
    const product = findProductForOrderLine({ slug: line.slug, productId: line.productId, sku: line.sku });
    if (!product) continue;

    const labelSize = line.variantLabel.split("·")[0]?.trim().toLowerCase() ?? "";
    const variant =
      (line.variantId ? variantOf(product, line.variantId) : undefined) ??
      (line.sku ? product.variants.find((v) => v.sku === line.sku) : undefined) ??
      (labelSize
        ? product.variants.find(
            (v) => v.size.label.toLowerCase() === labelSize || variantLabel(v).toLowerCase() === labelSize
          )
        : undefined) ??
      product.variants.find((v) => v.available && v.priceMode !== "on_request" && v.priceInr !== null) ??
      product.variants[0];
    if (!variant || !variant.available || variant.priceMode === "on_request" || variant.priceInr === null || !DEMO_PRICING_ENABLED) {
      continue;
    }

    const labelColour = line.variantLabel.includes("·") ? line.variantLabel.split("·").slice(1).join("·").trim() : "";
    const resolvedColour = line.colour ?? (labelColour || null);
    const qty = Math.min(999, Math.max(product.minimumOrderQuantity, Number(line.quantity) || 1));

    const existing = restored.find((r) => r.variantId === variant.id && (r.colour ?? null) === (resolvedColour ?? null));
    if (existing) {
      existing.quantity = Math.min(999, existing.quantity + qty);
    } else {
      restored.push({
        id: `${variant.id}-${resolvedColour ? resolvedColour.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") : "default"}-${Date.now().toString(36)}-${restored.length}`,
        productId: product.slug,
        variantId: variant.id,
        colour: resolvedColour,
        quantity: qty,
        addedAt: new Date().toISOString()
      });
    }
  }
  return restored;
}

function mergeCartLines(local: CartLine[], remote: CartLine[], sumDuplicates: boolean): CartLine[] {
  const validRemote = remote.filter((l) => getProduct(l.productId));
  if (local.length === 0) return validRemote;
  if (validRemote.length === 0) return local;

  const result = validRemote.map((item) => ({ ...item }));
  for (const item of local) {
    const matchIdx = result.findIndex(
      (r) => r.variantId === item.variantId && (r.colour ?? null) === (item.colour ?? null)
    );
    if (matchIdx >= 0) {
      const existing = result[matchIdx];
      result[matchIdx] = {
        ...existing,
        quantity: sumDuplicates
          ? Math.min(999, existing.quantity + item.quantity)
          : Math.max(existing.quantity, item.quantity)
      };
    } else {
      result.push(item);
    }
  }
  return result;
}

export function CartProvider({ children }: { children: React.ReactNode }) {
  const session = useSession();
  const [lines, setLines] = useState<CartLine[]>([]);
  const [couponCode, setCouponCode] = useState<string | null>(null);
  const [shippingMethodId, setShippingMethodId] = useState<string>(defaultShippingMethod().id);
  const shippingFeed = useLiveShipping();
  const [hydrated, setHydrated] = useState(false);
  const [remoteReadyFor, setRemoteReadyFor] = useState<string | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const lastFocus = useRef<HTMLElement | null>(null);
  const previousUser = useRef<string | null>(null);
  const userIdRef = useRef<string | null>(null);
  const mutationEpochRef = useRef(0);
  const syncTimerRef = useRef<number | null>(null);
  const linesRef = useRef<CartLine[]>([]);
  const guestCartSyncedRef = useRef(false);
  const couponRef = useRef<string | null>(null);
  const shippingIdRef = useRef<string>(shippingMethodId);

  userIdRef.current = session.user?.id ?? null;
  linesRef.current = lines;
  couponRef.current = couponCode;
  shippingIdRef.current = shippingMethodId;

  useEffect(() => {
    const stored = readJson<StoredCartShape | null>(STORAGE_KEYS.cart, null);
    if (stored?.lines) {
      setLines(stored.lines.filter((l) => getProduct(l.productId)));
      setCouponCode(stored.couponCode ?? null);
      if (stored.shippingMethodId) setShippingMethodId(stored.shippingMethodId);
    }
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    writeJson(STORAGE_KEYS.cart, { lines, couponCode, shippingMethodId } satisfies StoredCartShape);
  }, [lines, couponCode, shippingMethodId, hydrated]);

  // Anonymous guest cart snapshot sync so admins see real cart demand across guests + signed-in users.
  // Skips the RPC when a guest has never added items in this browser session (keeps Supabase Free Tier quiet).
  useEffect(() => {
    if (!hydrated || !session.hydrated || session.user) return;
    if (lines.length === 0 && !guestCartSyncedRef.current) return;
    const timer = window.setTimeout(() => {
      guestCartSyncedRef.current = lines.length > 0;
      syncGuestCartSnapshot(lines);
    }, 1500);
    return () => window.clearTimeout(timer);
  }, [lines, hydrated, session.hydrated, session.user]);

  /* Sync cart across guest -> account creation / login, and across devices when signed in. */
  useEffect(() => {
    if (!hydrated || !session.hydrated) return;
    const userId = session.user?.id ?? null;

    if (!userId) {
      if (previousUser.current) {
        previousUser.current = null;
        setRemoteReadyFor(null);
        setLines([]);
        setCouponCode(null);
        try {
          window.localStorage.removeItem(CART_OWNER_KEY);
          window.localStorage.removeItem(STORAGE_KEYS.cart);
        } catch {
          /* ignore */
        }
      }
      return;
    }

    if (previousUser.current === userId) return;
    previousUser.current = userId;

    let alive = true;
    const startEpoch = mutationEpochRef.current;
    const localOwner = (() => {
      try {
        return window.localStorage.getItem(CART_OWNER_KEY);
      } catch {
        return null;
      }
    })();
    const isGuestMerge = localOwner !== userId;

    void getRemoteCart()
      .then(async (remote) => {
        if (!alive) return;
        const mutatedWhileFetching = mutationEpochRef.current !== startEpoch;
        const mergedLines = mutatedWhileFetching
          ? linesRef.current
          : mergeCartLines(linesRef.current, remote?.items ?? [], isGuestMerge);
        const mergedCoupon = mutatedWhileFetching ? couponRef.current : (couponRef.current ?? remote?.couponCode ?? null);
        const mergedShip = shippingIdRef.current || remote?.shippingMethodId || defaultShippingMethod().id;

        if (!mutatedWhileFetching) {
          linesRef.current = mergedLines;
          couponRef.current = mergedCoupon;
          setLines(mergedLines);
          setCouponCode(mergedCoupon);
          if (mergedShip) setShippingMethodId(mergedShip);
        }
        try {
          window.localStorage.setItem(CART_OWNER_KEY, userId);
        } catch {
          /* ignore */
        }

        await saveRemoteCart({
          items: mergedLines,
          couponCode: mergedCoupon,
          shippingMethodId: mergedShip
        });
        if (alive) setRemoteReadyFor(userId);
      })
      .catch(() => {
        if (alive) setRemoteReadyFor(userId);
      });

    return () => {
      alive = false;
    };
  }, [hydrated, session.hydrated, session.user]);

  useEffect(() => {
    const userId = session.user?.id ?? null;
    if (!hydrated || !userId || remoteReadyFor !== userId) return;
    const timer = window.setTimeout(() => {
      syncTimerRef.current = null;
      void saveRemoteCart({
        items: lines,
        couponCode,
        shippingMethodId
      });
    }, 450);
    syncTimerRef.current = timer;
    return () => {
      window.clearTimeout(timer);
      if (syncTimerRef.current === timer) syncTimerRef.current = null;
    };
  }, [lines, couponCode, shippingMethodId, hydrated, session.user, remoteReadyFor]);

  useEffect(() => {
    if (!drawerOpen) return;
    lastFocus.current = document.activeElement as HTMLElement;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setDrawerOpen(false);
    };
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
      lastFocus.current?.focus?.();
    };
  }, [drawerOpen]);

  const add = useCallback<CartContextValue["add"]>(({ productId, variantId, colour = null, quantity = 1 }) => {
    const product = getProduct(productId);
    if (!product) return { ok: false, message: "That product is no longer listed." };
    const variant = variantOf(product, variantId);
    if (!variant) return { ok: false, message: "Choose an available size before adding to the cart." };
    if (!variant.available) return { ok: false, message: `${variantLabel(variant)} is not available right now.` };
    if (variant.priceMode === "on_request" || variant.priceInr === null || !DEMO_PRICING_ENABLED) {
      return { ok: false, message: "This size is quoted on request. Use Send an enquiry or WhatsApp instead." };
    }

    const colourSuffix = colour ? ` · ${colour}` : "";
    let message = `Added ${product.name} — ${variantLabel(variant)}${colourSuffix} to your cart.`;
    setLines((current) => {
      const matchIndex = current.findIndex((l) => l.variantId === variantId && (l.colour ?? null) === (colour ?? null));
      if (matchIndex >= 0) {
        const next = [...current];
        const existing = next[matchIndex];
        next[matchIndex] = { ...existing, quantity: Math.min(existing.quantity + quantity, 999) };
        message = `Updated ${product.name} — ${variantLabel(variant)}${colourSuffix} to ${next[matchIndex].quantity}.`;
        return next;
      }
      return [
        ...current,
        {
          id: `${variantId}-${colour ? colour.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") : "default"}-${Date.now().toString(36)}`,
          productId,
          variantId,
          colour: colour ?? null,
          quantity: Math.max(product.minimumOrderQuantity, quantity),
          addedAt: new Date().toISOString()
        }
      ];
    });
    trackStoreEvent({
      eventType: "add_to_cart",
      productSlug: product.slug,
      variantId,
      quantity: Math.max(product.minimumOrderQuantity, quantity)
    });
    return { ok: true, message };
  }, []);

  const setQuantity = useCallback((lineId: string, quantity: number) => {
    setLines((current) =>
      current.flatMap((l) => (l.id === lineId ? (quantity < 1 ? [] : [{ ...l, quantity: Math.min(quantity, 999) }]) : [l]))
    );
  }, []);

  const remove = useCallback((lineId: string) => {
    setLines((current) => current.filter((l) => l.id !== lineId));
  }, []);

  const clear = useCallback(() => {
    mutationEpochRef.current += 1;
    if (syncTimerRef.current !== null) {
      window.clearTimeout(syncTimerRef.current);
      syncTimerRef.current = null;
    }
    linesRef.current = [];
    couponRef.current = null;
    setLines([]);
    setCouponCode(null);
    writeJson(STORAGE_KEYS.cart, {
      lines: [],
      couponCode: null,
      shippingMethodId: shippingIdRef.current
    } satisfies StoredCartShape);
    try {
      window.localStorage.removeItem(STORAGE_KEYS.savedCheckout);
    } catch {
      /* ignore */
    }
    if (userIdRef.current) {
      void saveRemoteCart({
        items: [],
        couponCode: null,
        shippingMethodId: shippingIdRef.current
      });
    }
  }, []);

  const rememberPlacedOrder = useCallback((orderId: string) => {
    if (!orderId) return;
    const current = readIdList(PLACED_AWAITING_KEY).filter((id) => id !== orderId);
    writeIdList(PLACED_AWAITING_KEY, [orderId, ...current], 25);
  }, []);

  const restoreOrderLines = useCallback((order: Order, options?: { force?: boolean }): number => {
    if (!isPreDeliveryCancelled(order)) return 0;
    const restoredSet = new Set(readIdList(RESTORED_CANCELLED_KEY));
    if (!options?.force && restoredSet.has(order.id)) return 0;

    const toRestore = resolveCartLinesFromOrder(order);
    const nextAwaiting = readIdList(PLACED_AWAITING_KEY).filter((id) => id !== order.id);
    writeIdList(PLACED_AWAITING_KEY, nextAwaiting, 25);
    writeIdList(RESTORED_CANCELLED_KEY, [order.id, ...[...restoredSet].filter((id) => id !== order.id)], 50);

    if (toRestore.length === 0) return 0;

    mutationEpochRef.current += 1;
    if (syncTimerRef.current !== null) {
      window.clearTimeout(syncTimerRef.current);
      syncTimerRef.current = null;
    }
    const merged = mergeCartLines(toRestore, linesRef.current, true);
    linesRef.current = merged;
    setLines(merged);
    writeJson(STORAGE_KEYS.cart, {
      lines: merged,
      couponCode: couponRef.current,
      shippingMethodId: shippingIdRef.current
    } satisfies StoredCartShape);
    if (userIdRef.current) {
      void saveRemoteCart({
        items: merged,
        couponCode: couponRef.current,
        shippingMethodId: shippingIdRef.current
      });
    }
    return toRestore.length;
  }, []);

  /* If a recently placed order is cancelled before delivery (e.g. by admin or on another tab), restore its items automatically. */
  useEffect(() => {
    if (!hydrated || !session.hydrated || session.orders.length === 0) return;
    const awaiting = readIdList(PLACED_AWAITING_KEY);
    if (awaiting.length === 0) return;

    let remaining = [...awaiting];
    for (const order of session.orders) {
      if (!remaining.includes(order.id)) continue;
      if (order.status === "dispatched" || order.status === "delivered" || order.status === "return_requested" || order.status === "refund_processing" || order.status === "refunded") {
        remaining = remaining.filter((id) => id !== order.id);
        continue;
      }
      if (isPreDeliveryCancelled(order)) {
        restoreOrderLines(order);
        remaining = remaining.filter((id) => id !== order.id);
      }
    }
    if (remaining.length !== awaiting.length) {
      writeIdList(PLACED_AWAITING_KEY, remaining, 25);
    }
  }, [hydrated, session.hydrated, session.orders, restoreOrderLines]);

  const views = useMemo<CartLineView[]>(() => {
    return lines.flatMap<CartLineView>((line) => {
      const product = getProduct(line.productId);
      if (!product) return [];
      const variant = variantOf(product, line.variantId);
      if (!variant) {
        return [{ ...line, product, variant: null, lineTotalInr: null, problem: "unknown_variant" as const }];
      }
      return [
        {
          ...line,
          product,
          variant,
          lineTotalInr: variant.priceInr === null ? null : variant.priceInr * line.quantity,
          problem: !variant.available ? ("unavailable" as const) : null
        }
      ];
    });
  }, [lines]);

  const shippingMethod = useMemo<ShippingMethod>(() => {
    const list = shippingFeed.state === "loading" || shippingFeed.state === "idle" ? SHIPPING_METHODS : shippingFeed.methods;
    return list.find((m) => m.id === shippingMethodId) ?? list.find((m) => m.available) ?? list[0] ?? UNSET_SHIPPING;
  }, [shippingMethodId, shippingFeed.state, shippingFeed.methods]);

  const totals = useMemo(
    () => computeTotals({ lines: views, shippingMethod, coupon: null }),
    [views, shippingMethod]
  );

  const applyCoupon = useCallback<CartContextValue["applyCoupon"]>((code, coupons) => {
    const match = findCoupon(code, coupons);
    if (!match) return { ok: false, message: "That code is not valid or has expired." };
    setCouponCode(match.code);
    return { ok: true, message: `${match.code} applied.` };
  }, []);

  const value = useMemo<CartContextValue>(
    () => ({
      lines,
      views,
      count: lines.reduce((s, l) => s + l.quantity, 0),
      hydrated,
      drawerOpen,
      add,
      setQuantity,
      remove,
      clear,
      rememberPlacedOrder,
      restoreOrderLines,
      openDrawer: () => setDrawerOpen(true),
      closeDrawer: () => setDrawerOpen(false),
      couponCode,
      applyCoupon,
      setCoupon: (code) => setCouponCode(code.trim().toUpperCase()),
      clearCoupon: () => setCouponCode(null),
      shippingMethod,
      setShippingMethod: (m) => setShippingMethodId(m.id),
      totals
    }),
    [lines, views, hydrated, drawerOpen, add, setQuantity, remove, clear, rememberPlacedOrder, restoreOrderLines, couponCode, applyCoupon, shippingMethod, totals]
  );

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart(): CartContextValue {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error("useCart must be used inside CartProvider");
  return ctx;
}
