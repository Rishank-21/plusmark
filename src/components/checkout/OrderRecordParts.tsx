"use client";

import Link from "next/link";
import { Banknote, ExternalLink, MapPin, PackageCheck } from "lucide-react";
import { DemoBadge, StatusBadge } from "@/components/ui/Badge";
import { paymentMethodLabel, paymentWording } from "@/components/checkout/order-display";
import { classNames, formatInr } from "@/lib/format";
import { DEMO_PRICING_LABEL, PRICES_ARE_LIVE, PRICES_INCLUDE_GST } from "@/lib/config";
import type { AddressBookEntry, Order } from "@/types";

/** Shared read-only blocks for a recorded order: totals, addresses, lines. */

export function TotalsTable({ order, showDemoFlag = true }: { order: Order; showDemoFlag?: boolean }) {
  const rows: { label: string; value: React.ReactNode }[] = [
    {
      label: "Subtotal",
      value: order.totals.subtotalInr === null ? "On request" : formatInr(order.totals.subtotalInr)
    },
    ...(order.totals.discountInr > 0
      ? [{ label: "Discount", value: `− ${formatInr(order.totals.discountInr)}` }]
      : []),
    { label: "GST", value: formatInr(order.totals.gstInr) },
    {
      label: "Shipping",
      value:
        order.totals.shippingInr === null ? (
          <span className="text-warning">To be confirmed</span>
        ) : order.totals.shippingInr === 0 ? (
          "Free"
        ) : (
          formatInr(order.totals.shippingInr)
        )
    },
    {
      label: "Total",
      value:
        order.totals.totalInr === null ? (
          <span className="text-muted">Confirmed with freight</span>
        ) : (
          <span className="tabular text-price font-medium text-ink">{formatInr(order.totals.totalInr)}</span>
        )
    }
  ];

  return (
    <div className="flex flex-col">
      <table className="w-full text-body-sm">
        <caption className="sr-only">Order totals</caption>
        <tbody className="divide-y divide-line">
          {rows.map((row) => (
            <tr key={row.label}>
              <th scope="row" className="py-2.5 text-left font-normal text-muted">
                {row.label}
              </th>
              <td className="tabular py-2.5 text-right text-ink">{row.value}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {showDemoFlag && !PRICES_ARE_LIVE && !PRICES_INCLUDE_GST && (
        <p className="mt-2 text-caption leading-relaxed text-muted">
          <DemoBadge label="Demo" className="mr-1.5 align-middle" />
          {DEMO_PRICING_LABEL}.
        </p>
      )}
      {order.totals.shippingInr === null && (
        <p className="mt-2 text-caption leading-relaxed text-warning">
          Freight will be confirmed separately for your delivery PIN code.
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
    <div className="flex flex-col gap-1 rounded-sm border border-line bg-page p-4">
      <h3 className="pm-eyebrow flex items-center gap-1.5">
        <MapPin className="size-3.5" aria-hidden />
        {title}
      </h3>
      <p className="text-body-sm font-medium text-ink">{address.recipientName}</p>
      <p className="text-caption leading-relaxed text-muted">
        {address.line1}
        {address.line2 ? `, ${address.line2}` : ""}
      </p>
      <p className="text-caption text-muted">
        {address.city}, {address.state} {address.pincode}
      </p>
      <p className="tabular text-caption text-muted">{address.phone}</p>
      {note && <p className="pt-1 text-caption text-muted/80">{note}</p>}
    </div>
  );
}

export function OrderLinesTable({ order }: { order: Order }) {
  return (
    <div className="w-full min-w-0 overflow-x-auto rounded-sm border border-line">
      <table className="w-full min-w-[26rem] text-body-sm sm:min-w-[32rem]">
        <caption className="sr-only">Items in this order</caption>
        <thead>
          <tr className="border-b border-line bg-subtle/40 text-left text-caption text-muted">
            <th scope="col" className="px-3.5 py-2.5 font-medium">
              Item
            </th>
            <th scope="col" className="px-3.5 py-2.5 font-medium">
              Size
            </th>
            <th scope="col" className="px-3.5 py-2.5 text-right font-medium">
              Qty
            </th>
            <th scope="col" className="px-3.5 py-2.5 text-right font-medium">
              Unit
            </th>
            <th scope="col" className="px-3.5 py-2.5 text-right font-medium">
              Total
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {order.lines.map((line) => (
            <tr key={line.id}>
              <td className="px-3.5 py-3">
                <Link
                  href={`/product/${line.slug}`}
                  className="font-medium text-ink transition-colors hover:underline hover:decoration-line-strong hover:underline-offset-4"
                >
                  {line.name}
                </Link>
                <p className="tabular text-caption text-muted">{line.sku}</p>
              </td>
              <td className="px-3.5 py-3 text-muted">{line.variantLabel}</td>
              <td className="tabular px-3.5 py-3 text-right text-ink">{line.quantity}</td>
              <td className="tabular px-3.5 py-3 text-right text-muted">{formatInr(line.unitPriceInr)}</td>
              <td className="tabular px-3.5 py-3 text-right font-medium text-ink">{formatInr(line.lineTotalInr)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {order.lines.length === 0 && (
        <p className="border-t border-line px-3.5 py-3 text-caption text-muted">No items recorded on this order.</p>
      )}
    </div>
  );
}

export function PaymentStateNote({ order, settled }: { order: Order; settled: boolean }) {
  const showDetail = !settled && order.paymentStatus !== "unpaid";
  return (
    <div
      className={classNames(
        "flex items-start gap-3 rounded-sm border p-4",
        settled ? "border-line bg-page" : "border-warning/30 bg-warning-wash"
      )}
    >
      <Banknote className="mt-0.5 size-4 shrink-0 text-muted" aria-hidden />
      <div className="flex flex-col gap-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="pm-eyebrow">Payment</span>
          <StatusBadge status={order.paymentStatus} demo={!PRICES_ARE_LIVE} />
        </div>
        <p className="text-body-sm font-medium text-ink">{paymentMethodLabel(order.paymentMethod)}</p>
        {showDetail && <p className="text-caption leading-relaxed text-muted">{paymentWording(order.paymentStatus)}</p>}
      </div>
    </div>
  );
}

export function DispatchBlock({ order }: { order: Order }) {
  const shipment = order.shipment;
  return (
    <div className="flex items-start gap-3 rounded-sm border border-line bg-page p-4">
      <PackageCheck className="mt-0.5 size-4 shrink-0 text-muted" aria-hidden />
      <div className="flex flex-col gap-1">
        <h3 className="pm-eyebrow">Dispatch</h3>
        <p className="text-body-sm font-medium text-ink">
          {shipment?.carrier ? shipment.carrier : "Preparing for dispatch"}
        </p>
        {shipment?.awb ? (
          <p className="tabular text-caption text-muted">AWB: {shipment.awb}</p>
        ) : (
          <p className="text-caption text-muted">Tracking details will be emailed once dispatched.</p>
        )}
        {order.trackingUrl && (
          <a
            href={order.trackingUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-0.5 inline-flex w-fit items-center gap-1.5 text-caption font-medium text-brand underline decoration-brand/30 underline-offset-4 hover:decoration-brand"
          >
            Track shipment
            <ExternalLink className="size-3.5" aria-hidden />
          </a>
        )}
        {shipment?.etaTo && (
          <p className="text-caption text-muted">
            Estimated delivery: {new Date(shipment.etaFrom ?? shipment.etaTo).toLocaleDateString("en-IN")} –{" "}
            {new Date(shipment.etaTo).toLocaleDateString("en-IN")}
          </p>
        )}
      </div>
    </div>
  );
}
