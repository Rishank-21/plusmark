"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { ArrowRight, Check, CheckCircle2, Clock, Search, TriangleAlert } from "lucide-react";
import { OrderActions } from "@/components/account/OrderActions";
import { AddressBlock, DispatchBlock, OrderLinesTable, PaymentStateNote, TotalsTable } from "@/components/checkout/OrderRecordParts";
import { buildTimeline } from "@/components/checkout/order-display";
import { StatusBadge } from "@/components/ui/Badge";
import { ButtonLink } from "@/components/ui/Button";
import { ErrorState, Skeleton } from "@/components/ui/States";
import { Breadcrumbs } from "@/components/ui/Nav";
import { demoOrders } from "@/lib/demo-data";
import { classNames, formatDate, formatInr } from "@/lib/format";
import { orderDetailHref } from "@/lib/order-links";
import { getOrderByReference } from "@/lib/supabase/account";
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
  if (!storedOnline) {
    return {
      title: `Order ${order.reference} recorded`,
      subtitle: `Local preview copy saved for ${order.email}.`,
      icon: CheckCircle2
    };
  }
  if (order.status === "payment_failed") {
    return {
      title: `Order ${order.reference} needs payment`,
      subtitle: `Your payment did not complete. Retry payment from this page or place a new order.`,
      icon: TriangleAlert
    };
  }
  if (order.status === "payment_pending") {
    return {
      title: `Order ${order.reference} saved`,
      subtitle: `Waiting for payment confirmation. We will update ${order.email} once confirmed.`,
      icon: Clock
    };
  }
  return {
    title: `Order ${order.reference} confirmed`,
    subtitle: `Order details sent to ${order.email}.`,
    icon: CheckCircle2
  };
}

/**
 * Focused post-purchase confirmation screen showing verified status, items,
 * delivery & payment summary, and clear next actions without cluttered filler.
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

  if (!session.hydrated) {
    return (
      <div className="pm-shell py-2xl lg:py-3xl" role="status" aria-live="polite">
        <span className="sr-only">Loading your order</span>
        <Skeleton className="h-10 w-72" />
        <Skeleton className="mt-xl h-56 w-full" />
      </div>
    );
  }

  if (!reference || !reference.trim()) {
    return (
      <div className="pm-shell py-2xl lg:py-3xl">
        <Breadcrumbs trail={[{ label: "Home", href: "/" }, { label: "Order confirmation" }]} />
        <h1 className="mt-md font-display text-display-sm">Which order?</h1>
        <p className="mt-sm max-w-reading text-body-sm text-muted">
          Enter your order reference to look up its status, or open your account history.
        </p>
        <div className="mt-lg flex flex-wrap gap-2">
          <ButtonLink href="/track-order">
            <Search className="size-4" aria-hidden />
            Track an order
          </ButtonLink>
          <ButtonLink href="/account/orders" variant="secondary">
            Order history
          </ButtonLink>
        </div>
      </div>
    );
  }

  const needle = reference.trim().toUpperCase();
  const order =
    session.orders.find((o) => o.reference.toUpperCase() === needle) ??
    demoOrders.find((o) => o.reference.toUpperCase() === needle) ??
    null;

  if (!order) {
    return (
      <div className="pm-shell py-2xl lg:py-3xl">
        <Breadcrumbs trail={[{ label: "Home", href: "/" }, { label: "Order confirmation" }]} />
        <h1 className="mt-md font-display text-display-sm">No record of {needle}</h1>
        <div className="mt-xl">
          <ErrorState
            title="Order not found in this browser"
            body="Look up this order using your order reference and checkout email."
            detail={`Reference: ${needle}`}
          />
          <div className="mt-lg flex flex-wrap gap-2">
            <ButtonLink href={`/track-order?ref=${encodeURIComponent(needle)}`} variant="secondary">
              Track with email
            </ButtonLink>
            <ButtonLink href="/shop" variant="quiet">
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

      <header className="mt-md flex flex-col gap-3 border-b border-line pb-xl">
        <div className="flex flex-wrap items-center gap-3">
          <HeadingIcon className="size-6 text-primary" aria-hidden />
          <h1 className="font-display text-display-sm">{copy.title}</h1>
          <StatusBadge status={order.status} />
        </div>
        <p className="max-w-reading text-body-sm text-muted">{copy.subtitle}</p>
        <dl className="mt-1 flex flex-wrap gap-x-xl gap-y-2 text-caption">
          <div>
            <dt className="text-muted">Placed</dt>
            <dd className="tabular mt-0.5 font-medium text-ink">{formatDate(order.placedAt)}</dd>
          </div>
          <div>
            <dt className="text-muted">Email</dt>
            <dd className="mt-0.5 font-medium text-ink">{order.email}</dd>
          </div>
          <div>
            <dt className="text-muted">Total</dt>
            <dd className="tabular mt-0.5 font-medium text-ink">
              {totals.totalInr === null ? "Confirmed with freight" : formatInr(totals.totalInr)}
            </dd>
          </div>
        </dl>

        <ol className="mt-3 flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-line pt-4" aria-label="Order progress">
          {steps.map((step) => {
            const done = step.state === "complete";
            const current = step.state === "current";
            const halted = step.state === "halted";
            return (
              <li key={step.key} className="flex items-center gap-2 text-caption">
                <span
                  aria-hidden
                  className={classNames(
                    "flex size-5 shrink-0 items-center justify-center rounded-full border",
                    done || current
                      ? "border-primary bg-primary text-onprimary"
                      : halted
                        ? "border-danger bg-danger text-onprimary"
                        : "border-line-strong bg-page text-muted"
                  )}
                >
                  {(done || current) && <Check className="size-3" strokeWidth={2.5} />}
                </span>
                <span className={classNames(done || current ? "font-medium text-ink" : halted ? "font-medium text-danger" : "text-muted")}>
                  {step.label}
                </span>
              </li>
            );
          })}
        </ol>
      </header>

      <div className="mt-xl grid grid-cols-1 items-start gap-xl lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="flex min-w-0 flex-col gap-xl">
          <section aria-labelledby="confirm-items">
            <h2 id="confirm-items" className="mb-sm font-display text-h3">
              Items ordered
            </h2>
            <OrderLinesTable order={order} />
          </section>

          <section aria-labelledby="confirm-details">
            <h2 id="confirm-details" className="mb-sm font-display text-h3">
              Delivery &amp; payment
            </h2>
            <div className="grid grid-cols-1 gap-md sm:grid-cols-2">
              <AddressBlock
                title="Delivery address"
                address={order.shippingAddress}
                note={!billingDiffers ? "Billing address same as delivery" : undefined}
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
          <div className="rounded-sm border border-line bg-surface p-md">
            <h2 className="mb-sm font-display text-h4">Order summary</h2>
            <TotalsTable order={order} />
          </div>

          <nav aria-label="Order actions" className="flex flex-col gap-2">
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
            <ButtonLink href={`/track-order?ref=${encodeURIComponent(order.reference)}`} fullWidth>
              Track order
              <ArrowRight className="size-4" aria-hidden />
            </ButtonLink>
            <ButtonLink href="/shop" variant="secondary" fullWidth>
              Continue shopping
            </ButtonLink>
            {session.user ? (
              <ButtonLink href={orderDetailHref(order.id)} variant="quiet" size="sm" className="justify-center">
                View in my account
              </ButtonLink>
            ) : (
              <div className="flex flex-col gap-2 pt-1 text-center">
                <ButtonLink
                  href={`/register?next=${encodeURIComponent(orderDetailHref(order.id))}&email=${encodeURIComponent(order.email)}`}
                  variant="quiet"
                  size="sm"
                  className="justify-center underline decoration-line-strong underline-offset-4"
                >
                  Create account to save order &amp; address
                </ButtonLink>
                <p className="text-caption text-muted">
                  Track anytime using reference {order.reference} &amp; {order.email}.
                </p>
              </div>
            )}
          </nav>
        </aside>
      </div>
    </div>
  );
}
