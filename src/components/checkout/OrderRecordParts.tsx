"use client";

import { useState } from "react";
import Link from "next/link";
import { Banknote, Check, Copy, ExternalLink, MapPin, PackageCheck } from "lucide-react";
import { DemoBadge, StatusBadge } from "@/components/ui/Badge";
import { ProductImage } from "@/components/ui/ProductImage";
import { paymentMethodLabel, paymentWording } from "@/components/checkout/order-display";
import { getProduct } from "@/lib/catalog";
import { productPath } from "@/lib/product-urls";
import { classNames, formatInr } from "@/lib/format";
import { DEMO_PRICING_LABEL, PRICES_ARE_LIVE, PRICES_INCLUDE_GST } from "@/lib/config";
import { useToast } from "@/state/toast";
import type { AddressBookEntry, Order } from "@/types";

/** Reusable copy pill matching the PDP coupon copy button (reference, tracking AWB, code). */
export function CopyCodePill({
  code,
  prefix,
  copiedToast,
  size = "md"
}: {
  code: string;
  prefix?: string;
  copiedToast?: string;
  size?: "sm" | "md";
}) {
  const toast = useToast();
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard?.writeText(code);
    } catch {
      /* ignore clipboard denial in non-HTTPS contexts */
    }
    setCopied(true);
    toast.push(copiedToast ?? `${code} copied.`, "success");
    window.setTimeout(() => setCopied(false), 1800);
  };

  return (
    <button
      type="button"
      onClick={() => void handleCopy()}
      aria-label={`Copy ${prefix ? `${prefix} ` : ""}${code}`}
      className={classNames(
        "inline-flex shrink-0 items-center gap-1.5 rounded-md border-0 font-mono font-bold tracking-wider transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2",
        size === "sm" ? "px-2 py-0.5 text-[0.6875rem]" : "px-2.5 py-1 text-[0.75rem]"
      )}
      style={{
        backgroundColor: "var(--pm-offer-accent)",
        color: "var(--pm-offer-on-accent)"
      }}
    >
      {prefix && <span className="font-sans font-semibold opacity-85">{prefix}</span>}
      <span>{copied ? "COPIED" : code}</span>
      {copied ? <Check className="size-3" aria-hidden /> : <Copy className="size-3" aria-hidden />}
    </button>
  );
}

/** Shared light-blue sky paper ticket header with subtle zig-zag cut edge. */
export function PaperTicketHeader({
  icon,
  title,
  subtitle,
  badge,
  copyCode,
  copyLabel,
  metrics,
  actions,
  tone = "paper",
  children
}: {
  icon?: React.ReactNode;
  title: string;
  subtitle?: string;
  badge?: React.ReactNode;
  copyCode?: string;
  copyLabel?: string;
  metrics?: { label: string; value: React.ReactNode }[];
  actions?: React.ReactNode;
  tone?: "paper" | "cancelled";
  children?: React.ReactNode;
}) {
  const isCancelled = tone === "cancelled";
  return (
    <div className="pm-offer-paper-cut-wrap">
      <div
        className={classNames(
          "rounded-t-2xl px-5 py-5 sm:px-7 sm:py-6",
          isCancelled ? "border-b-2 border-dashed border-danger/35 bg-danger-wash/75 text-ink" : "pm-paper-slip"
        )}
      >
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2.5">
              {icon && (
                <span
                  className={classNames(
                    "inline-flex size-9 shrink-0 items-center justify-center rounded-full",
                    isCancelled && "bg-danger/12 text-danger"
                  )}
                  style={isCancelled ? undefined : { backgroundColor: "var(--pm-paper-tint)", color: "var(--pm-paper-ink)" }}
                  aria-hidden
                >
                  {icon}
                </span>
              )}
              <h1 className="font-display text-[1.375rem] font-extrabold leading-tight tracking-tight sm:text-[1.75rem]">
                {title}
              </h1>
              {badge}
            </div>
            {subtitle && (
              <p className="mt-1.5 text-body-sm font-medium opacity-85">{subtitle}</p>
            )}
          </div>

          {(copyCode || actions) && (
            <div className="flex shrink-0 flex-wrap items-center gap-2">
              {copyCode && (
                <CopyCodePill
                  code={copyCode}
                  prefix={copyLabel}
                  copiedToast={`${copyCode} copied.`}
                />
              )}
              {actions}
            </div>
          )}
        </div>

        {metrics && metrics.length > 0 && (
          <dl
            className={classNames(
              "mt-4 flex flex-wrap gap-x-8 gap-y-2 border-t border-dashed pt-4 text-caption",
              isCancelled ? "border-danger/30" : "pm-paper-dashed"
            )}
          >
            {metrics.map((m) => (
              <div key={m.label}>
                <dt className="font-medium opacity-70">{m.label}</dt>
                <dd className="tabular mt-0.5 text-body-sm font-bold">{m.value}</dd>
              </div>
            ))}
          </dl>
        )}

        {children && (
          <div className={classNames("mt-4 border-t border-dashed pt-4", isCancelled ? "border-danger/30" : "pm-paper-dashed")}>
            {children}
          </div>
        )}
      </div>
      {!isCancelled && <div className="pm-paper-edge-soft pointer-events-none" aria-hidden />}
    </div>
  );
}

/** Shared read-only blocks for a recorded order: totals, addresses, lines. */
export function TotalsTable({ order, showDemoFlag = true }: { order: Order; showDemoFlag?: boolean }) {
  const cancelled = order.status === "cancelled";
  const rows: { label: string; value: React.ReactNode }[] = [
    {
      label: "Subtotal",
      value: order.totals.subtotalInr === null ? "On request" : formatInr(order.totals.subtotalInr)
    },
    ...(order.totals.discountInr > 0
      ? [{ label: order.couponCode ? `Discount (${order.couponCode})` : "Discount", value: `− ${formatInr(order.totals.discountInr)}` }]
      : []),
    { label: "GST", value: formatInr(order.totals.gstInr) },
    {
      label: "Shipping",
      value:
        order.totals.shippingInr === null ? (
          <span className="text-warning">To confirm</span>
        ) : order.totals.shippingInr === 0 ? (
          "Free"
        ) : (
          formatInr(order.totals.shippingInr)
        )
    }
  ];

  return (
    <div className="flex flex-col">
      <table className="w-full text-body-sm">
        <caption className="sr-only">Order totals</caption>
        <tbody className="divide-y divide-line/60">
          {rows.map((row) => (
            <tr key={row.label}>
              <th scope="row" className="py-2 text-left font-normal text-muted">
                {row.label}
              </th>
              <td className={classNames("tabular py-2 text-right font-medium", cancelled ? "text-muted line-through" : "text-ink")}>
                {row.value}
              </td>
            </tr>
          ))}
          {cancelled && order.totals.totalInr !== null && (
            <tr>
              <th scope="row" className="py-2 text-left font-normal text-muted">
                Original bill
              </th>
              <td className="tabular py-2 text-right font-medium text-muted line-through">
                {formatInr(order.totals.totalInr)}
              </td>
            </tr>
          )}
        </tbody>
      </table>

      {cancelled ? (
        <div className="mt-2 flex items-center justify-between gap-4 rounded-xl bg-danger-wash px-3.5 py-2.5 text-danger">
          <span className="text-body-sm font-semibold">Cancelled (Void)</span>
          <span className="tabular text-price font-extrabold">{formatInr(0)}</span>
        </div>
      ) : (
        <div
          className="mt-2 flex items-center justify-between gap-4 rounded-xl px-3.5 py-2.5"
          style={{ backgroundColor: "var(--pm-paper-tint)", color: "var(--pm-paper-ink)" }}
        >
          <span className="text-body-sm font-semibold">Total</span>
          <span className="tabular text-price font-extrabold">
            {order.totals.totalInr === null ? "With freight" : formatInr(order.totals.totalInr)}
          </span>
        </div>
      )}

      {showDemoFlag && !PRICES_ARE_LIVE && !PRICES_INCLUDE_GST && (
        <p className="mt-2.5 text-caption leading-relaxed text-muted">
          <DemoBadge label="Demo" className="mr-1.5 align-middle" />
          {DEMO_PRICING_LABEL}.
        </p>
      )}
      {order.totals.shippingInr === null && (
        <p className="mt-2 text-caption text-warning">
          Freight confirmed separately for your PIN code.
        </p>
      )}
    </div>
  );
}

export function AddressBlock({
  title,
  address,
  note
}: {
  title: string;
  address: AddressBookEntry;
  note?: string;
}) {
  return (
    <div className="flex flex-col gap-1 rounded-2xl bg-subtle/45 p-5">
      <h3 className="pm-eyebrow flex items-center gap-1.5">
        <MapPin className="size-3.5" aria-hidden />
        {title}
      </h3>
      <p className="mt-1 text-body-sm font-semibold text-ink">{address.recipientName}</p>
      {(address.businessName || address.gstin) && (
        <p className="text-caption font-semibold text-ink">
          {address.businessName ? `${address.businessName}` : ""}
          {address.businessName && address.gstin ? " · " : ""}
          {address.gstin ? `GSTIN ${address.gstin}` : ""}
        </p>
      )}
      <p className="text-caption leading-relaxed text-muted">
        {address.line1}
        {address.line2 ? `, ${address.line2}` : ""}
      </p>
      <p className="text-caption text-muted">
        {address.city}, {address.state} {address.pincode}
      </p>
      <p className="tabular text-caption text-muted">{address.phone}</p>
      {note && <p className="pt-1 text-caption text-muted/85">{note}</p>}
    </div>
  );
}

export function OrderLinesTable({ order }: { order: Order }) {
  return (
    <div className="w-full min-w-0 overflow-x-auto rounded-2xl bg-subtle/45">
      <table className="w-full min-w-[26rem] text-body-sm sm:min-w-[32rem]">
        <caption className="sr-only">Items in this order</caption>
        <thead>
          <tr className="border-b border-line/60 text-left text-caption text-muted">
            <th scope="col" className="px-4 py-3 font-medium">
              Item
            </th>
            <th scope="col" className="px-3.5 py-3 font-medium">
              Size
            </th>
            <th scope="col" className="px-3.5 py-3 text-right font-medium">
              Qty
            </th>
            <th scope="col" className="px-3.5 py-3 text-right font-medium">
              Rate
            </th>
            <th scope="col" className="px-4 py-3 text-right font-medium">
              Total
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line/50">
          {order.lines.map((line) => {
            const product = getProduct(line.slug);
            return (
              <tr key={line.id}>
                <td className="px-4 py-3">
                  <div className="flex items-center gap-3">
                    <Link
                      href={productPath(line.slug)}
                      className="grid size-11 shrink-0 place-items-center overflow-hidden rounded-xl bg-surface p-1"
                      aria-label={line.name}
                    >
                      <ProductImage
                        asset={product?.media[0] ?? null}
                        name={line.name}
                        categoryId={product?.categoryId}
                        preset="thumb"
                        sizes="44px"
                        className="h-full w-full object-contain"
                      />
                    </Link>
                    <div className="min-w-0">
                      <Link
                        href={productPath(line.slug)}
                        className="font-medium text-ink transition-colors hover:underline hover:decoration-line-strong hover:underline-offset-4"
                      >
                        {line.name}
                      </Link>
                      {line.sku && <p className="tabular text-[0.6875rem] text-muted">{line.sku}</p>}
                    </div>
                  </div>
                </td>
                <td className="px-3.5 py-3 text-muted">{line.variantLabel}</td>
                <td className="tabular px-3.5 py-3 text-right text-ink">{line.quantity}</td>
                <td className="tabular px-3.5 py-3 text-right text-muted">{formatInr(line.unitPriceInr)}</td>
                <td className="tabular px-4 py-3 text-right font-semibold text-ink">{formatInr(line.lineTotalInr)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {order.lines.length === 0 && (
        <p className="px-4 py-4 text-caption text-muted">No items on this order.</p>
      )}
    </div>
  );
}

export function PaymentStateNote({ order, settled }: { order: Order; settled: boolean }) {
  const cancelled = order.status === "cancelled";
  const refundedAmt = order.refundedInr ?? 0;
  const refunded = order.paymentStatus === "refunded" || refundedAmt > 0;
  const paidTotal = order.totals.totalInr ?? 0;
  const retainedFee = cancelled && refundedAmt > 0 && paidTotal > refundedAmt ? Math.round((paidTotal - refundedAmt) * 100) / 100 : 0;
  const showDetail = cancelled || (!settled && order.paymentStatus !== "unpaid");
  return (
    <div
      className={classNames(
        "flex items-start gap-3 rounded-2xl p-5",
        cancelled ? "bg-danger-wash/75" : settled ? "pm-paper-slip" : "bg-warning-wash"
      )}
    >
      <Banknote className="mt-0.5 size-4 shrink-0 opacity-75" aria-hidden />
      <div className="flex flex-col gap-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="pm-eyebrow">Payment</span>
          <StatusBadge status={cancelled && refunded ? "refunded" : order.paymentStatus} demo={!PRICES_ARE_LIVE} />
        </div>
        <p className="text-body-sm font-semibold text-ink">{paymentMethodLabel(order.paymentMethod)}</p>
        {showDetail && (
          <p className="text-caption leading-relaxed text-muted">
            {cancelled
              ? refunded
                ? retainedFee > 0
                  ? `Order cancelled — refunded ${formatInr(refundedAmt)} (${formatInr(retainedFee)} cancellation fee retained).`
                  : `Order cancelled — refund of ${formatInr(refundedAmt > 0 ? refundedAmt : paidTotal)} issued.`
                : settled
                  ? "Order cancelled — prepaid refund queued for confirmation."
                  : "Order cancelled — no payment due."
              : paymentWording(order.paymentStatus)}
          </p>
        )}
      </div>
    </div>
  );
}

export function DispatchBlock({ order }: { order: Order }) {
  const shipment = order.shipment;
  const cancelled = order.status === "cancelled";
  return (
    <div className="flex items-start gap-3 rounded-2xl bg-subtle/45 p-5">
      <PackageCheck className="mt-0.5 size-4 shrink-0 text-muted" aria-hidden />
      <div className="flex min-w-0 flex-col gap-1.5">
        <h3 className="pm-eyebrow">Dispatch</h3>
        <p className="text-body-sm font-semibold text-ink">
          {cancelled
            ? "Dispatch cancelled"
            : shipment?.carrier
              ? `${shipment.carrier}${shipment.serviceName ? ` · ${shipment.serviceName}` : ""}`
              : "Preparing at Ahmedabad Works"}
        </p>
        {cancelled ? (
          <p className="text-caption text-muted">Nothing will be manufactured or dispatched for this order.</p>
        ) : shipment?.awb ? (
          <div className="flex flex-wrap items-center gap-2">
            <CopyCodePill code={shipment.awb} prefix="AWB" size="sm" copiedToast={`AWB ${shipment.awb} copied.`} />
          </div>
        ) : (
          <p className="text-caption text-muted">Tracking ID emailed once dispatched.</p>
        )}
        {order.trackingUrl && (
          <a
            href={order.trackingUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-0.5 inline-flex w-fit items-center gap-1.5 text-caption font-semibold text-brand underline decoration-brand/35 underline-offset-4 hover:decoration-brand"
          >
            Track courier
            <ExternalLink className="size-3.5" aria-hidden />
          </a>
        )}
        {shipment?.etaTo && (
          <p className="text-caption text-muted">
            ETA: {new Date(shipment.etaFrom ?? shipment.etaTo).toLocaleDateString("en-IN")} –{" "}
            {new Date(shipment.etaTo).toLocaleDateString("en-IN")}
          </p>
        )}
        {!cancelled && shipment?.checkpoints && shipment.checkpoints.length > 0 && (
          <ul className="mt-1.5 space-y-1.5 border-t border-line/60 pt-2 text-caption">
            {shipment.checkpoints.slice(0, 4).map((cp, idx) => (
              <li key={`${cp.at}-${idx}`} className="flex flex-col">
                <span className={classNames("font-medium", idx === 0 ? "text-ink" : "text-ink-soft")}>
                  {cp.activity}
                  {cp.location ? <span className="text-muted"> · {cp.location}</span> : null}
                </span>
                <span className="text-[0.6875rem] text-muted">
                  {new Date(cp.at).toLocaleString("en-IN")}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
