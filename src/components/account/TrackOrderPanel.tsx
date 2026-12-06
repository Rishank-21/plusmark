"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Search } from "lucide-react";
import { AddressBlock, DispatchBlock, OrderLinesTable, PaymentStateNote, TotalsTable } from "@/components/checkout/OrderRecordParts";
import { OrderTimeline, timelineSummary } from "@/components/checkout/OrderTimeline";
import { Badge, StatusBadge } from "@/components/ui/Badge";
import { Button, ButtonLink } from "@/components/ui/Button";
import { TextField } from "@/components/ui/Field";
import { Breadcrumbs } from "@/components/ui/Nav";
import { EmptyState, Notice } from "@/components/ui/States";
import { demoOrders } from "@/lib/demo-data";
import { OrderActions } from "@/components/account/OrderActions";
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

  useEffect(() => {
    if (initialReference) setReference(initialReference);
  }, [initialReference]);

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
          setError("That link is no longer valid. Enter the order reference and email instead.");
        }
      })
      .catch(() => setError("The order could not be loaded right now. Try again shortly."))
      .finally(() => setChecking(false));
  }, [initialReference, initialToken]);

  const lookup = async (event: React.FormEvent) => {
    event.preventDefault();
    const emailError = validateEmail(email);
    if (!reference.trim() || emailError) {
      setError(!reference.trim() ? "Enter the order reference." : emailError);
      setOrder(null);
      return;
    }
    if (isSupabaseConfigured) {
      setChecking(true);
      try {
        const found = await getOrderByReference(reference.trim(), email.trim());
        if (found) {
          setError(null);
          setOrder(found);
          return;
        }
        setOrder(null);
        setError("No order matches that reference and email. Check both and try again.");
        return;
      } catch {
        setOrder(null);
        setError("The order could not be looked up right now. Try again shortly.");
        return;
      } finally {
        setChecking(false);
      }
    }
    const needle = reference.trim().toUpperCase();
    const match = [...session.orders, ...demoOrders].find(
      (candidate) => candidate.reference.toUpperCase() === needle && candidate.email.toLowerCase() === email.trim().toLowerCase()
    );
    if (!match) {
      setOrder(null);
      setError("No order matches that reference and email. Check both and try again.");
      return;
    }
    setError(null);
    setOrder(match);
  };

  return (
    <div className="pm-shell py-16 lg:py-20">
      <Breadcrumbs trail={[{ label: "Home", href: "/" }, { label: "Track an order" }]} />
      <div className="mt-md grid items-start gap-2xl lg:grid-cols-[minmax(0,0.7fr)_minmax(0,1fr)]">
        <div className="flex flex-col gap-4">
          <h1 className="font-display text-h1 font-extrabold text-ink">Track an order</h1>
          <p className="max-w-reading text-body-sm leading-relaxed text-muted">
            Enter the order reference and email used at checkout to check production, payment and dispatch status.
          </p>
          {!isSupabaseConfigured && (
            <Notice tone="info" title="Offline browser-local mode">
              Live order lookup is offline; showing orders recorded in this browser only.
            </Notice>
          )}
        </div>
        <form onSubmit={lookup} noValidate className="flex flex-col gap-md rounded-sm border border-line bg-surface p-lg">
          <TextField
            id="track-reference"
            label="Order reference"
            required
            value={reference}
            onChange={(event) => setReference(event.target.value)}
            placeholder="PM-26-1001"
            autoCapitalize="characters"
          />
          <TextField
            id="track-email"
            label="Email on the order"
            required
            type="email"
            autoComplete="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
          />
          {error && <p role="alert" className="text-body-sm font-medium text-danger">{error}</p>}
          <Button type="submit" loading={checking} disabled={checking}>
            <Search className="size-4" aria-hidden />
            Find this order
          </Button>
        </form>
      </div>

      {order && (
        <section aria-labelledby="tracking-result" className="mt-3xl border-t border-line pt-2xl">
          <p className="sr-only" aria-live="polite">{timelineSummary(order)}</p>
          <div className="flex flex-wrap items-center gap-3">
            <h2 id="tracking-result" className="font-display text-h2 font-extrabold text-ink">Order {order.reference}</h2>
            <StatusBadge status={order.status} demo={!isSupabaseConfigured} />
            <Badge tone="neutral">{order.shipment?.awb ? "Updated by Plusmark" : "Awaiting dispatch"}</Badge>
          </div>
          <div className="mt-xl grid items-start gap-xl lg:grid-cols-[minmax(0,1fr)_20rem]">
            <div className="flex flex-col gap-xl">
              <OrderTimeline order={order} />
              <OrderLinesTable order={order} />
              <div className="grid gap-md md:grid-cols-2">
                <DispatchBlock order={order} />
                <PaymentStateNote order={order} settled={order.paymentStatus === "paid"} />
              </div>
              <AddressBlock title="Delivery address" address={order.shippingAddress} />
            </div>
            <aside className="rounded-sm border border-line bg-surface p-md">
              <TotalsTable order={order} />
              <div className="mt-md">
                <OrderActions
                  order={order}
                  onUpdated={() => {
                    void getOrderByReference(order.reference, order.email, initialToken || undefined)
                      .then((fresh) => fresh && setOrder(fresh))
                      .catch(() => undefined);
                  }}
                />
              </div>
              <ButtonLink href={`/order-confirmation?ref=${encodeURIComponent(order.reference)}`} variant="secondary" fullWidth className="mt-md">
                Open full order record
              </ButtonLink>
            </aside>
          </div>
        </section>
      )}

      {session.hydrated && session.orders.length === 0 && !order && (
        <div className="mt-2xl">
          <EmptyState
            compact
            title="Need help locating an order?"
            body="Enter any Plusmark order reference and checkout email above to check its status, or browse our boards."
            action={{ label: "Browse boards", href: "/shop" }}
          />
        </div>
      )}
    </div>
  );
}
