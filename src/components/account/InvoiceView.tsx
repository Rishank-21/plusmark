"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Ban, Download, Printer } from "lucide-react";
import { BrandMark } from "@/components/layout/BrandMark";
import { CopyCodePill } from "@/components/checkout/OrderRecordParts";
import { paymentMethodLabel } from "@/components/checkout/order-display";
import { brand } from "@/lib/catalog";
import { demoOrders } from "@/lib/demo-data";
import { classNames, formatDate, formatInr } from "@/lib/format";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Badge, StatusBadge } from "@/components/ui/Badge";
import { Notice, Skeleton } from "@/components/ui/States";
import { orderDetailHref } from "@/lib/order-links";
import { getOrderByReference, listOrders, openInvoicePdf } from "@/lib/supabase/account";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { useSession } from "@/state/session";
import { useToast } from "@/state/toast";
import type { Order } from "@/types";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function InvoiceView({
  orderId,
  orderReference = "",
  guestToken = ""
}: {
  orderId: string;
  orderReference?: string;
  guestToken?: string;
}) {
  const session = useSession();
  const toast = useToast();
  const [order, setOrder] = useState<Order | null>(null);
  const [loading, setLoading] = useState(true);
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const matchOrder = (entry: Order) =>
      (orderId && entry.id === orderId) ||
      (orderReference && entry.reference.toUpperCase() === orderReference.toUpperCase());

    const local = session.orders.find(matchOrder) ?? demoOrders.find(matchOrder) ?? null;
    if (local) {
      setOrder(local);
      setLoading(false);
    }

    if (!isSupabaseConfigured) {
      setLoading(false);
      return;
    }

    let alive = true;
    if (!local) setLoading(true);
    const loadRemote = async () => {
      const refToLoad = orderReference || local?.reference || "";
      if (refToLoad) {
        const byRef = await getOrderByReference(refToLoad, local?.email, guestToken || undefined).catch(() => null);
        if (byRef) return byRef;
      }
      if (session.user) {
        const rows = await listOrders();
        const found = rows.find(matchOrder) ?? null;
        if (found) return found;
      }
      return null;
    };

    loadRemote()
      .then((found) => {
        if (alive && found) {
          setOrder(found);
          session.placeOrder(found);
        }
      })
      .catch((cause) => {
        if (alive && !local) setError(cause instanceof Error ? cause.message : "The bill could not be loaded.");
      })
      .finally(() => {
        if (alive) setLoading(false);
      });

    return () => {
      alive = false;
    };
  }, [orderId, orderReference, guestToken, session.user?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  if (loading) {
    return (
      <div className="mx-auto w-full max-w-4xl px-4 py-10" role="status" aria-live="polite">
        <span className="sr-only">Loading bill</span>
        <Skeleton className="h-24 w-full rounded-2xl" />
        <Skeleton className="mt-4 h-96 w-full rounded-2xl" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="mx-auto w-full max-w-4xl px-4 py-10">
        <Notice tone="danger" title="Bill could not be loaded">
          {error}
        </Notice>
      </div>
    );
  }

  if (!order) {
    return (
      <div className="mx-auto w-full max-w-4xl px-4 py-10">
        <Notice tone="warning" title="Bill not available">
          Sign in with your account email or open from{" "}
          <Link href="/track-order" className="underline decoration-line-strong underline-offset-4">
            Track order
          </Link>
          .
        </Notice>
      </div>
    );
  }

  const paid = order.paymentStatus === "paid";
  const cancelled = order.status === "cancelled";
  const refunded = order.status === "refunded" || order.paymentStatus === "refunded" || (order.refundedInr ?? 0) > 0;
  const originalTotal = order.totals.totalInr ?? 0;
  const refundAmount = order.refundedInr && order.refundedInr > 0 ? order.refundedInr : originalTotal;
  const hasServerPdf = isSupabaseConfigured && UUID.test(order.id) && (Boolean(order.invoiceNumber) || cancelled);

  const downloadOfficialPdf = async () => {
    setDownloadingPdf(true);
    try {
      await openInvoicePdf(order);
    } catch (err) {
      toast.push(err instanceof Error ? err.message : "Official GST PDF is not available yet — use Print / Save PDF.", "info");
    } finally {
      setDownloadingPdf(false);
    }
  };

  return (
    <div className="mx-auto w-full max-w-4xl px-4 py-8 sm:px-6 sm:py-10">
      <div className="pm-print-hide mb-5 flex flex-wrap items-center justify-between gap-3">
        <ButtonLink
          href={session.user ? orderDetailHref(order.id) : `/track-order?ref=${encodeURIComponent(order.reference)}`}
          variant="secondary"
          size="sm"
          className="h-10 rounded-full !border-0 !bg-subtle px-4 text-ink hover:!bg-hair"
        >
          <ArrowLeft className="size-4" aria-hidden />
          Back to order
        </ButtonLink>

        <div className="flex flex-wrap items-center gap-2">
          {hasServerPdf && (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              loading={downloadingPdf}
              disabled={downloadingPdf}
              onClick={() => void downloadOfficialPdf()}
              className={classNames(
                "h-10 rounded-full !border-0 px-4 font-semibold hover:opacity-90",
                cancelled
                  ? "!bg-danger-wash !text-danger"
                  : "!bg-[var(--pm-paper-tint)] !text-[var(--pm-paper-ink)]"
              )}
            >
              <Download className="size-4" aria-hidden />
              {cancelled ? "Cancelled Bill (PDF)" : "Official GST PDF"}
            </Button>
          )}
          <Button
            type="button"
            size="sm"
            className={classNames("h-10 rounded-full px-5", cancelled && "!bg-danger hover:!bg-danger/90")}
            onClick={() => window.print()}
          >
            <Printer className="size-4" aria-hidden />
            {cancelled ? "Print Cancelled Bill" : "Print / Save PDF"}
          </Button>
        </div>
      </div>

      <article className="pm-invoice relative overflow-hidden rounded-2xl bg-surface shadow-card">
        {cancelled && (
          <div
            aria-hidden
            className="pointer-events-none absolute inset-0 z-10 flex select-none items-center justify-center overflow-hidden"
          >
            <span className="-rotate-12 rounded-2xl border-4 border-danger/20 px-8 py-3 font-display text-[2.75rem] font-black uppercase tracking-[0.22em] text-danger/12 sm:text-[4.5rem]">
              CANCELLED
            </span>
          </div>
        )}

        {/* Receipt Header (Sky-Blue active / Crimson-tinted void for cancelled orders) */}
        <div
          className={classNames(
            "px-6 py-6 sm:px-9",
            cancelled ? "border-b-2 border-dashed border-danger/35 bg-danger-wash/75 text-ink" : "pm-paper-slip"
          )}
        >
          <div className="flex flex-wrap items-start justify-between gap-6">
            <div className="flex flex-col gap-1.5">
              <BrandMark surface="surface" sizes="168px" className="h-7 w-auto mix-blend-multiply sm:h-8" />
              <p className="text-caption font-semibold opacity-90">{brand.legalName}</p>
              <p className="text-caption opacity-80">
                Writing &amp; display boards · Ahmedabad, Gujarat
              </p>
            </div>

            <div className="flex flex-col items-start gap-1.5 sm:items-end">
              <div className="flex flex-wrap items-center gap-2">
                <span className={classNames("text-[0.6875rem] font-bold uppercase tracking-[0.1em]", cancelled ? "text-danger" : "opacity-75")}>
                  {cancelled
                    ? order.invoiceNumber
                      ? "Cancelled Tax Invoice · Void"
                      : "Cancelled Order Bill"
                    : order.invoiceNumber
                      ? "Tax Invoice"
                      : "Order Bill"}
                </span>
                {cancelled ? (
                  <>
                    <StatusBadge status="cancelled" />
                    {refunded ? (
                      <StatusBadge status="refunded" />
                    ) : paid ? (
                      <Badge tone="warning">Refund pending</Badge>
                    ) : null}
                  </>
                ) : (
                  <StatusBadge status={paid ? "paid" : order.paymentStatus} />
                )}
              </div>
              <p className={classNames("tabular text-body font-extrabold", cancelled && "text-danger")}>
                {cancelled ? (
                  <>
                    <span className="line-through opacity-75">{order.invoiceNumber ?? order.reference}</span>
                    <span className="ml-2 text-caption font-bold uppercase tracking-wider">· VOID</span>
                  </>
                ) : (
                  order.invoiceNumber ?? order.reference
                )}
              </p>
              <div className="flex flex-wrap items-center gap-2 text-caption opacity-85">
                <span className="pm-print-hide">
                  <CopyCodePill code={order.reference} size="sm" prefix="Order" />
                </span>
                <span className="hidden print:inline font-medium">Order {order.reference}</span>
                <span>· {formatDate(order.placedAt)}</span>
                {cancelled && order.cancelledAt && (
                  <span className="font-semibold text-danger">· Cancelled {formatDate(order.cancelledAt)}</span>
                )}
              </div>
            </div>
          </div>
        </div>
        {!cancelled && <div className="pm-paper-edge-soft pointer-events-none" aria-hidden />}

        <div className="relative z-20 p-6 sm:p-9">
          {cancelled && (
            <div className="mb-6 flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-danger-wash px-4 py-3 text-body-sm text-danger">
              <div className="flex items-center gap-2 font-semibold">
                <Ban className="size-4 shrink-0" aria-hidden />
                <span>
                  Order Cancelled{order.cancelledAt ? ` on ${formatDate(order.cancelledAt)}` : ""} — This bill is void
                  {order.invoiceNumber ? " and not valid for GST Input Tax Credit." : " with zero balance due."}
                </span>
              </div>
              {order.cancellationNote && (
                <span className="text-caption font-medium text-danger/90">{order.cancellationNote}</span>
              )}
            </div>
          )}

          {/* Minimal 2-Column Party Details */}
          <div className="grid gap-4 rounded-2xl bg-subtle/40 p-5 sm:grid-cols-2">
            <div>
              <p className="text-[0.6875rem] font-semibold uppercase tracking-[0.08em] text-muted">Billed to</p>
              <address className="mt-1.5 text-body-sm not-italic leading-relaxed text-ink">
                <strong className="font-semibold">{order.billingAddress.recipientName}</strong>
                {(order.billingAddress.businessName || order.billingAddress.gstin) && (
                  <>
                    <br />
                    <span className="font-semibold text-[var(--pm-paper-ink)]">
                      {order.billingAddress.businessName ? order.billingAddress.businessName : ""}
                      {order.billingAddress.businessName && order.billingAddress.gstin ? " · " : ""}
                      {order.billingAddress.gstin ? `GSTIN: ${order.billingAddress.gstin}` : ""}
                    </span>
                  </>
                )}
                <br />
                {order.billingAddress.line1}
                {order.billingAddress.line2 ? `, ${order.billingAddress.line2}` : ""}
                <br />
                {order.billingAddress.city}, {order.billingAddress.state} {order.billingAddress.pincode}
                <br />
                {order.billingAddress.phone} · {order.email}
              </address>
            </div>
            <div>
              <p className="text-[0.6875rem] font-semibold uppercase tracking-[0.08em] text-muted">
                {cancelled ? "Original delivery address (Cancelled)" : "Delivered to"}
              </p>
              <address className="mt-1.5 text-body-sm not-italic leading-relaxed text-ink">
                <strong className="font-semibold">{order.shippingAddress.recipientName}</strong>
                <br />
                {order.shippingAddress.line1}
                {order.shippingAddress.line2 ? `, ${order.shippingAddress.line2}` : ""}
                <br />
                {order.shippingAddress.city}, {order.shippingAddress.state} {order.shippingAddress.pincode}
              </address>
            </div>
          </div>

          {/* Itemized Bill */}
          <div className="mt-6 overflow-x-auto rounded-2xl bg-subtle/25">
            <table className="w-full min-w-[30rem] border-collapse text-left">
              <thead>
                <tr className="border-b border-line/70 text-[0.6875rem] font-semibold uppercase tracking-[0.08em] text-muted">
                  {["Item", "SKU", "Qty", "Rate", "Amount"].map((label, index) => (
                    <th key={label} scope="col" className={`px-4 py-3 ${index > 2 ? "text-right" : ""}`}>
                      {label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-line/50">
                {order.lines.map((line) => (
                  <tr key={line.id} className={cancelled ? "opacity-75" : undefined}>
                    <th scope="row" className="px-4 py-3 text-body-sm font-medium text-ink">
                      {line.name}
                      <span className="block text-caption font-normal text-muted">{line.variantLabel}</span>
                    </th>
                    <td className="tabular px-4 py-3 text-caption text-muted">{line.sku}</td>
                    <td className="tabular px-4 py-3 text-body-sm text-ink">{line.quantity}</td>
                    <td className={classNames("tabular px-4 py-3 text-right text-body-sm text-muted", cancelled && "line-through")}>
                      {formatInr(line.unitPriceInr)}
                    </td>
                    <td className={classNames("tabular px-4 py-3 text-right text-body-sm font-semibold", cancelled ? "text-muted line-through" : "text-ink")}>
                      {formatInr(line.lineTotalInr)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Summary Box */}
          <div className="mt-6 flex flex-col justify-between gap-6 sm:flex-row sm:items-end">
            <p className="text-caption text-muted">
              {cancelled ? (
                <>
                  {refunded
                    ? originalTotal > refundAmount
                      ? `Refunded ${formatInr(refundAmount)} (Cancellation charge retained: ${formatInr(Math.round((originalTotal - refundAmount) * 100) / 100)}) · ${paymentMethodLabel(order.paymentMethod)}`
                      : `Refunded ${formatInr(refundAmount)} · ${paymentMethodLabel(order.paymentMethod)}`
                    : paid
                      ? `Cancelled — refund queued for confirmation (${paymentMethodLabel(order.paymentMethod)})`
                      : `${paymentMethodLabel(order.paymentMethod)} · Cancelled before dispatch (no payment due)`}
                  <br />
                  {order.invoiceNumber
                    ? `Cancelled Invoice: ${order.invoiceNumber} — VOID (not valid for GST credit).`
                    : "Cancelled Order Bill — void summary for your records."}
                </>
              ) : (
                <>
                  {paymentMethodLabel(order.paymentMethod)} · {paid ? "Paid" : "Payment pending"}
                  <br />
                  {order.invoiceNumber
                    ? `Official Tax Invoice: ${order.invoiceNumber}`
                    : "Official GST invoice with HSN & GSTIN assigns on payment / dispatch."}
                </>
              )}
            </p>

            <div className="flex w-full max-w-xs flex-col gap-1.5 rounded-2xl bg-subtle/40 p-4 text-body-sm">
              <div className="flex justify-between gap-4">
                <span className="text-muted">Subtotal</span>
                <span className={classNames("tabular", cancelled && "text-muted line-through")}>
                  {order.totals.subtotalInr === null ? "—" : formatInr(order.totals.subtotalInr)}
                </span>
              </div>
              {order.totals.discountInr > 0 && (
                <div className="flex justify-between gap-4">
                  <span className="text-muted">Discount{order.couponCode ? ` (${order.couponCode})` : ""}</span>
                  <span className={classNames("tabular", cancelled && "text-muted line-through")}>
                    − {formatInr(order.totals.discountInr)}
                  </span>
                </div>
              )}
              <div className="flex justify-between gap-4">
                <span className="text-muted">GST</span>
                <span className={classNames("tabular", cancelled && "text-muted line-through")}>
                  {formatInr(order.totals.gstInr)}
                </span>
              </div>
              <div className="flex justify-between gap-4">
                <span className="text-muted">Shipping</span>
                <span className={classNames("tabular", cancelled && "text-muted line-through")}>
                  {order.totals.shippingInr === null
                    ? "To confirm"
                    : order.totals.shippingInr === 0
                      ? "Free"
                      : formatInr(order.totals.shippingInr)}
                </span>
              </div>
              {cancelled && order.totals.totalInr !== null && (
                <>
                  <div className="flex justify-between gap-4 border-t border-line/50 pt-1.5">
                    <span className="text-muted">Original Order Value</span>
                    <span className="tabular text-muted line-through">{formatInr(order.totals.totalInr)}</span>
                  </div>
                  {refunded && originalTotal > refundAmount ? (
                    <>
                      <div className="flex justify-between gap-4 text-amber-800">
                        <span>Cancellation Charge Retained</span>
                        <span className="tabular font-medium">{formatInr(Math.round((originalTotal - refundAmount) * 100) / 100)}</span>
                      </div>
                      <div className="flex justify-between gap-4 text-success">
                        <span>Refunded to Customer</span>
                        <span className="tabular font-semibold">{formatInr(refundAmount)}</span>
                      </div>
                    </>
                  ) : (
                    <div className="flex justify-between gap-4 text-danger">
                      <span>{refunded ? "Refunded / Cancelled" : "Cancellation Reversal"}</span>
                      <span className="tabular font-medium">− {formatInr(refunded ? refundAmount : order.totals.totalInr)}</span>
                    </div>
                  )}
                </>
              )}
              {cancelled ? (
                <div className="mt-1.5 flex justify-between gap-4 rounded-xl bg-danger-wash px-3 py-2 font-bold text-danger">
                  <span>Cancelled Total (Void)</span>
                  <span className="tabular">{formatInr(0)}</span>
                </div>
              ) : (
                <div
                  className="mt-1.5 flex justify-between gap-4 rounded-xl px-3 py-2 font-bold"
                  style={{ backgroundColor: "var(--pm-paper-tint)", color: "var(--pm-paper-ink)" }}
                >
                  <span>Grand Total</span>
                  <span className="tabular">{order.totals.totalInr === null ? "To confirm" : formatInr(order.totals.totalInr)}</span>
                </div>
              )}
            </div>
          </div>

          <p className="mt-8 border-t border-line/60 pt-4 text-center text-caption text-muted">
            {cancelled
              ? `Cancelled order statement from ${brand.legalName} — void, not valid for supply or GST credit.`
              : `Computer-generated bill from ${brand.legalName} — no signature required.`}
          </p>
        </div>
      </article>
    </div>
  );
}
