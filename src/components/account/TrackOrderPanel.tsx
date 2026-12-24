"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { ArrowRight, Package, Search, Truck } from "lucide-react";
import {
  AddressBlock,
  DispatchBlock,
  OrderLinesTable,
  PaperTicketHeader,
  PaymentStateNote,
  TotalsTable
} from "@/components/checkout/OrderRecordParts";
import { OrderTimeline, timelineSummary } from "@/components/checkout/OrderTimeline";
import { paymentMethodLabel } from "@/components/checkout/order-display";
import { Badge, StatusBadge } from "@/components/ui/Badge";
import { Button, ButtonLink } from "@/components/ui/Button";
import { TextField } from "@/components/ui/Field";
import { Breadcrumbs } from "@/components/ui/Nav";
import { EmptyState, Notice } from "@/components/ui/States";
import { demoOrders } from "@/lib/demo-data";
import { formatDate, formatInr } from "@/lib/format";
import { OrderActions, OrderBillButton } from "@/components/account/OrderActions";
import { getOrderByReference } from "@/lib/supabase/account";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { validateEmail } from "@/lib/validation";
import { useSession } from "@/state/session";
import type { Order } from "@/types";

export function TrackOrderPanel({ initialReference = "", initialToken = "" }: { initialReference?: string; initialToken?: string }) {
  return (
    <Suspense fallback={<TrackOrderBody initialReference={initialReference} initialToken={initialToken} />}>
      <TrackOrderWithParams fallbackReference={initialReference} fallbackToken={initialToken} />
    </Suspense>
  );
}

function TrackOrderWithParams({ fallbackReference, fallbackToken }: { fallbackReference: string; fallbackToken: string }) {
  const searchParams = useSearchParams();
  const ref = searchParams.get("order") ?? searchParams.get("ref") ?? fallbackReference;
  const token = searchParams.get("token") ?? fallbackToken;
  return <TrackOrderBody initialReference={ref} initialToken={token} />;
}

function TrackOrderBody({ initialReference, initialToken = "" }: { initialReference: string; initialToken?: string }) {
  const session = useSession();
  const [reference, setReference] = useState(initialReference);
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [order, setOrder] = useState<Order | null>(null);
  const [checking, setChecking] = useState(false);
  const autoFetchedKeyRef = useRef("");

  useEffect(() => {
    if (initialReference) setReference(initialReference);
  }, [initialReference]);

  // Pre-fill email cleanly from signed-in session, show cached preview briefly, and always refresh live status from Supabase.
  useEffect(() => {
    if (!session.hydrated) return;
    if (!email && session.user?.email) {
      setEmail(session.user.email);
    }
    if (!initialReference || initialToken) return;

    const needle = initialReference.trim().toUpperCase();
    const cached =
      session.orders.find((c) => c.reference.toUpperCase() === needle) ??
      demoOrders.find((c) => c.reference.toUpperCase() === needle) ??
      null;
    if (cached && !order) setOrder(cached);

    if (!isSupabaseConfigured) return;
    const lookupEmail = (cached?.email || session.user?.email || email || "").trim();
    const fetchKey = `${needle}|${lookupEmail.toLowerCase()}`;
    if (autoFetchedKeyRef.current === fetchKey) return;
    autoFetchedKeyRef.current = fetchKey;

    let alive = true;
    setChecking(true);
    getOrderByReference(needle, lookupEmail || undefined)
      .then((found) => {
        if (!alive || !found) return;
        setOrder(found);
        setError(null);
        session.placeOrder(found);
      })
      .catch(() => undefined)
      .finally(() => {
        if (alive) setChecking(false);
      });
    return () => {
      alive = false;
    };
  }, [session.hydrated, session.user?.email, initialReference, initialToken]); // eslint-disable-line react-hooks/exhaustive-deps

  // Links in order emails carry a private token, so the order opens without asking for the email.
  useEffect(() => {
    if (!initialReference || !initialToken || !isSupabaseConfigured) return;
    setChecking(true);
    getOrderByReference(initialReference, undefined, initialToken)
      .then((found) => {
        if (found) {
          setOrder(found);
          setError(null);
        } else {
          setError("That tracking link expired. Enter order number and email below.");
        }
      })
      .catch(() => setError("Order could not be loaded right now."))
      .finally(() => setChecking(false));
  }, [initialReference, initialToken]);

  const lookupByValues = async (refVal: string, emailVal: string) => {
    const emailError = validateEmail(emailVal);
    if (!refVal.trim() || emailError) {
      setError(!refVal.trim() ? "Enter the order reference." : emailError);
      setOrder(null);
      return;
    }
    if (isSupabaseConfigured) {
      setChecking(true);
      try {
        const found = await getOrderByReference(refVal.trim(), emailVal.trim());
        if (found) {
          setError(null);
          setOrder(found);
          session.placeOrder(found);
          return;
        }
        setOrder(null);
        setError("No order matches that reference and email.");
        return;
      } catch {
        setOrder(null);
        setError("Could not look up that order right now.");
        return;
      } finally {
        setChecking(false);
      }
    }
    const needle = refVal.trim().toUpperCase();
    const match = [...session.orders, ...demoOrders].find(
      (candidate) => candidate.reference.toUpperCase() === needle && candidate.email.toLowerCase() === emailVal.trim().toLowerCase()
    );
    if (!match) {
      setOrder(null);
      setError("No order matches that reference and email.");
      return;
    }
    setError(null);
    setOrder(match);
  };

  const lookup = (event: React.FormEvent) => {
    event.preventDefault();
    void lookupByValues(reference, email);
  };

  return (
    <div className="pm-shell py-12 lg:py-16">
      <Breadcrumbs trail={[{ label: "Home", href: "/" }, { label: "Track order" }]} />

      <div className="mt-md grid items-start gap-8 lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1fr)]">
        <div className="pm-offer-paper-cut-wrap">
          <div className="pm-paper-slip rounded-t-2xl px-6 py-6 sm:px-7">
            <div className="flex items-center gap-2.5">
              <span
                className="grid size-9 place-items-center rounded-full"
                style={{ backgroundColor: "var(--pm-paper-tint)", color: "var(--pm-paper-ink)" }}
                aria-hidden
              >
                <Truck className="size-4" />
              </span>
              <h1 className="font-display text-h1 font-extrabold tracking-tight">Track order</h1>
            </div>
            <p className="mt-2 text-body-sm opacity-85">
              Enter your order code and email for live status, AWB &amp; bill download.
            </p>

            {session.hydrated && session.orders.length > 0 && (
              <div className="mt-4 border-t border-dashed pm-paper-dashed pt-4">
                <p className="text-[0.6875rem] font-semibold uppercase tracking-[0.07em] opacity-75">
                  Recent orders
                </p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {session.orders.slice(0, 4).map((o) => (
                    <button
                      key={o.id}
                      type="button"
                      onClick={() => {
                        setReference(o.reference);
                        setEmail(o.email);
                        setOrder(o);
                        setError(null);
                        void lookupByValues(o.reference, o.email);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-full bg-surface px-3 py-1.5 text-caption font-semibold text-ink transition-colors hover:bg-subtle"
                    >
                      <Package className="size-3.5 text-muted" aria-hidden />
                      {o.reference}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
          <div className="pm-paper-edge-soft pointer-events-none" aria-hidden />
        </div>

        <form onSubmit={lookup} noValidate className="flex flex-col gap-md rounded-2xl bg-subtle/45 p-6">
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField
              id="track-reference"
              label="Order number"
              required
              value={reference}
              onChange={(event) => setReference(event.target.value)}
              placeholder="PM-26-1001"
              autoCapitalize="characters"
            />
            <TextField
              id="track-email"
              label="Checkout email"
              required
              type="email"
              autoComplete="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="you@example.com"
            />
          </div>
          {error && <p role="alert" className="text-body-sm font-medium text-danger">{error}</p>}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Button type="submit" loading={checking} disabled={checking} className="h-11 rounded-full px-6">
              <Search className="size-4" aria-hidden />
              Track status
            </Button>
            {!isSupabaseConfigured && (
              <span className="text-caption text-muted">Showing orders saved in this browser</span>
            )}
          </div>
        </form>
      </div>

      {order && (
        <section aria-labelledby="tracking-result" className="mt-2xl">
          <p className="sr-only" aria-live="polite">{timelineSummary(order)}</p>

          <PaperTicketHeader
            icon={<Package className="size-5" />}
            title={`Order ${order.reference}`}
            subtitle={
              order.status === "cancelled"
                ? order.cancelledAt
                  ? `Cancelled on ${formatDate(order.cancelledAt)}`
                  : "Order cancelled"
                : order.shipment?.awb
                  ? `Courier: ${order.shipment.carrier ?? "Plusmark dispatch"}`
                  : "Being prepared for dispatch"
            }
            tone={order.status === "cancelled" ? "cancelled" : "paper"}
            badge={
              <div className="flex flex-wrap items-center gap-2">
                <StatusBadge status={order.status} demo={!isSupabaseConfigured} />
                {order.status !== "cancelled" && (
                  <Badge tone="neutral">{order.shipment?.awb ? "Shipped" : "Awaiting dispatch"}</Badge>
                )}
              </div>
            }
            copyCode={order.reference}
            actions={<OrderBillButton order={order} token={initialToken || undefined} />}
            metrics={[
              { label: "Placed", value: formatDate(order.placedAt) },
              {
                label: order.status === "cancelled" ? "Cancelled total" : "Total",
                value:
                  order.status === "cancelled"
                    ? `${formatInr(0)} (Void)`
                    : order.totals.totalInr === null
                      ? "With freight"
                      : formatInr(order.totals.totalInr)
              },
              { label: "Payment", value: paymentMethodLabel(order.paymentMethod) }
            ]}
          />

          <div className="mt-xl grid items-start gap-xl lg:grid-cols-[minmax(0,1fr)_20rem]">
            <div className="flex min-w-0 flex-col gap-xl">
              <div className="rounded-2xl bg-subtle/40 p-5 sm:p-6">
                <h2 id="tracking-result" className="mb-4 font-display text-h4 font-bold text-ink">
                  Timeline
                </h2>
                <OrderTimeline order={order} />
              </div>

              <OrderLinesTable order={order} />

              <div className="grid gap-md md:grid-cols-2">
                <DispatchBlock order={order} />
                <PaymentStateNote order={order} settled={order.paymentStatus === "paid"} />
              </div>
              <AddressBlock title="Delivery address" address={order.shippingAddress} />
            </div>

            <aside className="flex flex-col gap-md rounded-2xl bg-subtle/45 p-5 lg:sticky lg:top-[calc(var(--header-h)+1.5rem)]">
              <TotalsTable order={order} />
              <OrderActions
                order={order}
                onUpdated={() => {
                  void getOrderByReference(order.reference, order.email, initialToken || undefined)
                    .then((fresh) => fresh && setOrder(fresh))
                    .catch(() => undefined);
                }}
              />
              <ButtonLink
                href={`/order-confirmation?ref=${encodeURIComponent(order.reference)}`}
                variant="secondary"
                fullWidth
                className="h-10 rounded-full !border-0 !bg-surface text-ink hover:!bg-hair"
              >
                Full receipt view
                <ArrowRight className="size-4" aria-hidden />
              </ButtonLink>
            </aside>
          </div>
        </section>
      )}

      {!isSupabaseConfigured && (
        <div className="mt-xl">
          <Notice tone="info" title="Browser-local orders mode">
            Offline mode active — only orders placed in this browser or demo orders can be looked up.
          </Notice>
        </div>
      )}

      {session.hydrated && session.orders.length === 0 && !order && (
        <div className="mt-xl">
          <EmptyState
            compact
            title="Need help locating an order?"
            body="Enter your order reference (e.g. PM-26-1001) and email above."
            action={{ label: "Browse boards", href: "/shop" }}
          />
        </div>
      )}
    </div>
  );
}
