"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { ArrowRight, Ban, Check, Clock, PartyPopper, Search, TriangleAlert } from "lucide-react";
import { OrderActions, OrderBillButton } from "@/components/account/OrderActions";
import {
  AddressBlock,
  DispatchBlock,
  OrderLinesTable,
  PaperTicketHeader,
  PaymentStateNote,
  TotalsTable
} from "@/components/checkout/OrderRecordParts";
import { buildTimeline, paymentMethodLabel } from "@/components/checkout/order-display";
import { StatusBadge } from "@/components/ui/Badge";
import { ButtonLink } from "@/components/ui/Button";
import { Breadcrumbs } from "@/components/ui/Nav";
import { ErrorState, Skeleton } from "@/components/ui/States";
import { demoOrders } from "@/lib/demo-data";
import { classNames, formatDate, formatInr } from "@/lib/format";
import { orderDetailHref } from "@/lib/order-links";
import { getOrderByReference } from "@/lib/supabase/account";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { useSession } from "@/state/session";
import type { AddressBookEntry, Order } from "@/types";

function sameAddress(a: AddressBookEntry, b: AddressBookEntry): boolean {
  const norm = (v: string | null | undefined) => (v ?? "").trim().toLowerCase();
  return (
    norm(a.recipientName) === norm(b.recipientName) &&
    norm(a.line1) === norm(b.line1) &&
    norm(a.pincode) === norm(b.pincode) &&
    norm(a.phone) === norm(b.phone)
  );
}

function headingCopy(order: Order, storedOnline: boolean) {
  const firstName = order.shippingAddress.recipientName.trim().split(/\s+/)[0] || "";
  if (order.status === "cancelled") {
    return {
      title: `Order ${order.reference} cancelled`,
      subtitle: order.cancelledAt ? `Cancelled on ${formatDate(order.cancelledAt)}.` : "This order is cancelled and void.",
      icon: Ban
    };
  }
  if (!storedOnline) {
    return {
      title: `Order ${order.reference} recorded`,
      subtitle: `Preview saved for ${order.email}.`,
      icon: PartyPopper
    };
  }
  if (order.status === "payment_failed") {
    return {
      title: `Payment pending for ${order.reference}`,
      subtitle: "Retry payment below to confirm your order.",
      icon: TriangleAlert
    };
  }
  if (order.status === "payment_pending") {
    return {
      title: `Order ${order.reference} received`,
      subtitle: `Awaiting payment confirmation · ${order.email}`,
      icon: Clock
    };
  }
  if (order.status === "ready_to_pack" || order.status === "packed" || order.status === "processing") {
    const label =
      order.status === "ready_to_pack"
        ? "ready to pack"
        : order.status === "packed"
          ? "packed"
          : "being packed";
    return {
      title: `Order ${order.reference} ${label}`,
      subtitle: `Updates sent to ${order.email}.`,
      icon: Check
    };
  }
  if (order.status === "ready_to_dispatch") {
    return {
      title: `Order ${order.reference} ready to dispatch`,
      subtitle: `Packed and awaiting courier pickup · ${order.email}.`,
      icon: Check
    };
  }
  if (order.status === "dispatched") {
    return {
      title: `Order ${order.reference} dispatched`,
      subtitle: `Handed to courier · ${order.email}.`,
      icon: Check
    };
  }
  if (order.status === "delivered") {
    return {
      title: `Order ${order.reference} delivered`,
      subtitle: `Delivered · ${order.email}.`,
      icon: Check
    };
  }
  return {
    title: firstName ? `Confirmed! Thanks, ${firstName}` : `Order ${order.reference} confirmed`,
    subtitle: `Bill & tracking updates sent to ${order.email}.`,
    icon: PartyPopper
  };
}

/**
 * Post-purchase confirmation screen in Plusmark's light-blue paper-cut receipt style,
 * surfacing only the essential status, items, totals, bill download, and tracking actions.
 */
export function OrderConfirmationPanel({ reference = null }: { reference?: string | null }) {
  return (
    <Suspense fallback={<OrderConfirmationBody reference={reference} />}>
      <OrderConfirmationWithParams fallbackReference={reference} />
    </Suspense>
  );
}

function OrderConfirmationWithParams({ fallbackReference }: { fallbackReference: string | null }) {
  const searchParams = useSearchParams();
  const resolved = searchParams.get("ref") ?? fallbackReference;
  return <OrderConfirmationBody reference={resolved} />;
}

function OrderConfirmationBody({ reference }: { reference: string | null }) {
  const session = useSession();
  const needle = reference?.trim().toUpperCase() ?? "";
  const [liveOrder, setLiveOrder] = useState<Order | null>(null);
  const [liveLoading, setLiveLoading] = useState(false);

  useEffect(() => {
    if (!session.hydrated || !needle || !isSupabaseConfigured) return;
    const cached = session.orders.find((o) => o.reference.toUpperCase() === needle) ?? null;
    const lookupEmail = cached?.email || session.user?.email || undefined;
    let alive = true;
    setLiveLoading(true);
    getOrderByReference(needle, lookupEmail)
      .then((fresh) => {
        if (!alive || !fresh) return;
        setLiveOrder(fresh);
        session.placeOrder(fresh);
      })
      .catch(() => undefined)
      .finally(() => {
        if (alive) setLiveLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [session.hydrated, session.user?.email, needle]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!session.hydrated || (liveLoading && !liveOrder && !session.orders.some((o) => o.reference.toUpperCase() === needle))) {
    return (
      <div className="pm-shell py-2xl lg:py-3xl" role="status" aria-live="polite">
        <span className="sr-only">Loading your order</span>
        <Skeleton className="h-36 w-full rounded-2xl" />
        <Skeleton className="mt-xl h-56 w-full rounded-2xl" />
      </div>
    );
  }

  if (!needle) {
    return (
      <div className="pm-shell py-2xl lg:py-3xl">
        <Breadcrumbs trail={[{ label: "Home", href: "/" }, { label: "Order confirmation" }]} />
        <div className="mt-md max-w-2xl">
          <PaperTicketHeader
            title="Find your order"
            subtitle="Enter your order reference on Track Order or open Account Orders."
            actions={
              <div className="flex flex-wrap gap-2">
                <ButtonLink href="/track-order" size="sm" className="rounded-full px-5">
                  <Search className="size-4" aria-hidden />
                  Track order
                </ButtonLink>
                <ButtonLink href="/account/orders" variant="secondary" size="sm" className="rounded-full !border-0 !bg-surface px-4 text-ink">
                  My orders
                </ButtonLink>
              </div>
            }
          />
        </div>
      </div>
    );
  }

  const order =
    (liveOrder && liveOrder.reference.toUpperCase() === needle ? liveOrder : null) ??
    session.orders.find((o) => o.reference.toUpperCase() === needle) ??
    demoOrders.find((o) => o.reference.toUpperCase() === needle) ??
    null;

  if (!order) {
    return (
      <div className="pm-shell py-2xl lg:py-3xl">
        <Breadcrumbs trail={[{ label: "Home", href: "/" }, { label: "Order confirmation" }]} />
        <h1 className="mt-md font-display text-display-sm">No local copy of {needle}</h1>
        <div className="mt-xl">
          <ErrorState
            title="Order not cached in this browser"
            body="Use your order reference and email to look up live status."
            detail={`Reference: ${needle}`}
          />
          <div className="mt-lg flex flex-wrap gap-2">
            <ButtonLink href={`/track-order?ref=${encodeURIComponent(needle)}`} className="rounded-full px-5">
              Track with email
            </ButtonLink>
            <ButtonLink href="/shop" variant="secondary" className="rounded-full !border-0 !bg-subtle px-5 text-ink">
              Continue shopping
            </ButtonLink>
          </div>
        </div>
      </div>
    );
  }

  const storedOnline = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(order.id);
  const totals = order.totals;
  const copy = headingCopy(order, storedOnline);
  const HeadingIcon = copy.icon;
  const billingDiffers = !sameAddress(order.shippingAddress, order.billingAddress);
  const steps = buildTimeline(order);

  return (
    <div className="pm-shell py-xl lg:py-2xl">
      <Breadcrumbs
        trail={[{ label: "Home", href: "/" }, { label: `Order ${order.reference}` }]}
      />

      <div className="mt-md">
        <PaperTicketHeader
          icon={<HeadingIcon className="size-5" />}
          title={copy.title}
          subtitle={copy.subtitle}
          tone={order.status === "cancelled" ? "cancelled" : "paper"}
          badge={<StatusBadge status={order.status} />}
          copyCode={order.reference}
          copyLabel="Order"
          metrics={[
            { label: "Placed", value: formatDate(order.placedAt) },
            {
              label: order.status === "cancelled" ? "Cancelled total" : "Total",
              value:
                order.status === "cancelled"
                  ? `${formatInr(0)} (Void)`
                  : totals.totalInr === null
                    ? "With freight"
                    : formatInr(totals.totalInr)
            },
            { label: "Payment", value: paymentMethodLabel(order.paymentMethod) }
          ]}
        >
          <ol className="flex flex-wrap items-center gap-x-5 gap-y-2" aria-label="Order progress">
            {steps.map((step) => {
              const done = step.state === "complete";
              const current = step.state === "current";
              const halted = step.state === "halted";
              return (
                <li key={step.key} className="flex items-center gap-2 text-caption">
                  <span
                    aria-hidden
                    className={classNames(
                      "flex size-5 shrink-0 items-center justify-center rounded-full",
                      done || current
                        ? "bg-[var(--pm-offer-accent)] text-[var(--pm-offer-on-accent)]"
                        : halted
                          ? "bg-danger text-onprimary"
                          : "bg-surface/80 text-muted"
                    )}
                  >
                    {(done || current) && <Check className="size-3" strokeWidth={2.5} />}
                  </span>
                  <span className={classNames(done || current ? "font-semibold" : halted ? "font-semibold text-danger" : "opacity-65")}>
                    {step.label}
                  </span>
                </li>
              );
            })}
          </ol>
        </PaperTicketHeader>
      </div>

      <div className="mt-xl grid grid-cols-1 items-start gap-xl lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="flex min-w-0 flex-col gap-xl">
          <section aria-labelledby="confirm-items">
            <h2 id="confirm-items" className="mb-sm font-display text-h3 font-bold text-ink">
              Items ({order.lines.reduce((acc, l) => acc + l.quantity, 0)})
            </h2>
            <OrderLinesTable order={order} />
          </section>

          <section aria-labelledby="confirm-details">
            <h2 id="confirm-details" className="mb-sm font-display text-h3 font-bold text-ink">
              Delivery &amp; payment
            </h2>
            <div className="grid grid-cols-1 gap-md sm:grid-cols-2">
              <AddressBlock
                title="Delivery address"
                address={order.shippingAddress}
                note={!billingDiffers ? "Same as billing" : undefined}
              />
              {billingDiffers && <AddressBlock title="Billing address" address={order.billingAddress} />}
              {billingDiffers ? (
                <>
                  <PaymentStateNote order={order} settled={order.paymentStatus === "paid"} />
                  <DispatchBlock order={order} />
                </>
              ) : (
                <div className="flex flex-col gap-md">
                  <PaymentStateNote order={order} settled={order.paymentStatus === "paid"} />
                  <DispatchBlock order={order} />
                </div>
              )}
            </div>
          </section>
        </div>

        <aside className="flex min-w-0 flex-col gap-md lg:sticky lg:top-[calc(var(--header-h)+1.5rem)]">
          <div className="rounded-2xl bg-subtle/45 p-5">
            <h2 className="mb-sm font-display text-h4 font-bold text-ink">Bill summary</h2>
            <TotalsTable order={order} />
          </div>

          <nav aria-label="Order actions" className="flex flex-col gap-2.5">
            <ButtonLink href={`/track-order?ref=${encodeURIComponent(order.reference)}`} fullWidth className="h-11 rounded-full">
              Track order
              <ArrowRight className="size-4" aria-hidden />
            </ButtonLink>
            <OrderBillButton
              order={order}
              size="md"
              className={
                order.status === "cancelled"
                  ? "h-11 w-full rounded-full !border-0 !bg-danger-wash font-semibold !text-danger hover:opacity-90"
                  : "h-11 w-full rounded-full !border-0 !bg-[var(--pm-paper-tint)] font-semibold !text-[var(--pm-paper-ink)] hover:opacity-90"
              }
            />
            {storedOnline && (
              <OrderActions
                order={order}
                onUpdated={() => {
                  void getOrderByReference(order.reference, order.email)
                    .then((fresh) => {
                      if (fresh) session.placeOrder(fresh);
                    })
                    .catch(() => undefined);
                }}
              />
            )}
            <ButtonLink href="/shop" variant="secondary" fullWidth className="h-10 rounded-full !border-0 !bg-subtle text-ink hover:!bg-hair">
              Continue shopping
            </ButtonLink>
            {session.user ? (
              <ButtonLink href={orderDetailHref(order.id)} variant="quiet" size="sm" className="justify-center">
                View in my account
              </ButtonLink>
            ) : (
              <ButtonLink
                href={`/register?next=${encodeURIComponent(orderDetailHref(order.id))}&email=${encodeURIComponent(order.email)}`}
                variant="quiet"
                size="sm"
                className="justify-center underline decoration-line-strong underline-offset-4"
              >
                Create account to save orders
              </ButtonLink>
            )}
          </nav>
        </aside>
      </div>
    </div>
  );
}
