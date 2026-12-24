"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { AdminPageHeader } from "@/components/admin/Metrics";
import { Order3plDispatchPanel, type ShipmentRowLite } from "@/components/admin/Order3plDispatchPanel";
import { OrderFulfilmentModeCard } from "@/components/admin/OrderFulfilmentModeCard";
import { adminFetchJson } from "@/components/admin/logistics-client";
import { AdminRefundDialog, RefundRulesInfoBox, type RefundOrderContext, type RefundRowItem } from "@/components/admin/AdminRefundControls";
import { StorefrontLink } from "@/components/admin/StorefrontLink";
import {
  LOGISTICS_SETTINGS_KEY,
  normalizeLogisticsSettings,
  normalizeShiprocketOrderSync,
  shiprocketOrderSyncKey
} from "@/lib/logistics/types";
import {
  OrderItemSpecBadges,
  resolveOrderItemSpecs,
  type OrderItemLineData,
  type OrderProductMetaData
} from "@/components/admin/OrderItemSpecs";
import { Area, Check, ErrorLine, Input, Loading, Pick, Pill, Section, SimpleTable, statusTone } from "@/components/admin/kit";
import { useAdminQuery } from "@/components/admin/useAdminQuery";
import { Button } from "@/components/ui/Button";
import { callFunction, db, inr, openInvoiceAsAdmin, rpc, when, type Json } from "@/lib/backend/admin";
import {
  PREPAID_CANCEL_POLICY_KEY,
  computePrepaidCancellationQuote,
  normalizePrepaidCancellationPolicy
} from "@/lib/storefront-flags";
import { useToast } from "@/state/toast";

const NEXT: Record<string, string[]> = {
  placed: ["confirmed", "ready_to_pack", "packed", "ready_to_dispatch", "cancelled"],
  payment_pending: ["cancelled"],
  payment_failed: ["cancelled"],
  confirmed: ["ready_to_pack", "packed", "ready_to_dispatch", "cancelled"],
  ready_to_pack: ["packed", "ready_to_dispatch", "cancelled"],
  packed: ["ready_to_dispatch", "cancelled"],
  processing: ["packed", "ready_to_dispatch", "dispatched", "cancelled"],
  ready_to_dispatch: ["cancelled"],
  dispatched: ["cancelled"],
  delivered: [],
  return_requested: ["delivered"],
  refund_processing: ["delivered"]
};
const SHIP_STATUS = ["dispatched", "in_transit", "out_for_delivery", "delivered", "failed", "returned"];

const blank = { id: "", carrier_id: "delhivery", carrier_name: "", tracking_number: "", tracking_url: "", status: "dispatched", eta_from: "", eta_to: "", note: "" };

export default function AdminOrderPage() {
  const { id } = useParams<{ id: string }>();
  const toast = useToast();
  const q = useAdminQuery(() => rpc<Json>("admin_get_order", { p_order_id: id }));
  const policyAndLogQ = useAdminQuery(async () => {
    const [{ data }, { data: storeRow }] = await Promise.all([
      db()
        .from("site_content")
        .select("key,value")
        .in("key", [PREPAID_CANCEL_POLICY_KEY, LOGISTICS_SETTINGS_KEY, shiprocketOrderSyncKey(id)]),
      db().from("store_settings").select("return_window_days").single()
    ]);
    const map = new Map<string, unknown>();
    for (const row of data ?? []) map.set(row.key, row.value);
    return {
      cancelPolicy: normalizePrepaidCancellationPolicy(map.get(PREPAID_CANCEL_POLICY_KEY)),
      logisticsSettings: normalizeLogisticsSettings(map.get(LOGISTICS_SETTINGS_KEY)),
      orderSync: normalizeShiprocketOrderSync(map.get(shiprocketOrderSyncKey(id))),
      returnWindowDays: Math.max(0, Number(storeRow?.return_window_days ?? 7))
    };
  });
  const carriers = useAdminQuery(async () => {
    const { data } = await db().from("carriers").select("id,name").eq("active", true).order("name");
    return (data ?? []) as { id: string; name: string }[];
  });
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const [note, setNote] = useState("");
  const [notify, setNotify] = useState(true);
  const [ship, setShip] = useState({ ...blank });
  const [adminNotes, setAdminNotes] = useState("");
  const [refundDialog, setRefundDialog] = useState<{ mode: "process" | "create"; pendingRefund?: RefundRowItem | null } | null>(null);
  const [openPickerSignal, setOpenPickerSignal] = useState(0);
  const [cancelChargeName, setCancelChargeName] = useState("Cancellation & Handling Charge");
  const [cancelDeduction, setCancelDeduction] = useState("0");
  const [cancelDecisionNote, setCancelDecisionNote] = useState("");
  const [showCustomFeeInFree, setShowCustomFeeInFree] = useState(false);
  const [manual, setManual] = useState({ amount: "", method: "cod", reference: "" });
  const [metaByProduct, setMetaByProduct] = useState<Map<string, OrderProductMetaData>>(() => new Map());

  const d = q.data;
  const o = d?.order;
  const cancelPolicy = policyAndLogQ.data?.cancelPolicy ?? normalizePrepaidCancellationPolicy(null);
  const logisticsSettings = policyAndLogQ.data?.logisticsSettings;
  const globalDefaultMode = logisticsSettings?.defaultFulfilmentMode ?? "manual";
  const returnWindowDays = policyAndLogQ.data?.returnWindowDays ?? 7;
  useEffect(() => {
    if (o) setAdminNotes(o.admin_notes ?? "");
  }, [o?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!o) return;
    const refundableAmt = Math.max(0, Number(o.total_inr) - Number(o.refunded_inr ?? 0));
    const pendingRef = ((d?.refunds as Json[]) ?? []).find((r) => r.status === "pending" || r.status === "failed");
    const wasPost = detectPostDispatchCancelled(o, d);
    const quote = computePrepaidCancellationQuote(cancelPolicy, {
      paidAt: o.paid_at,
      placedAt: o.placed_at,
      cancelledAt: o.cancelled_at,
      paidAmountInr: refundableAmt,
      orderStatus: o.status === "cancelled" && wasPost ? "dispatched" : o.status
    });
    setCancelChargeName(quote.chargeName);
    setShowCustomFeeInFree(false);
    if (pendingRef && Number(pendingRef.amount_inr) >= 0 && Number(pendingRef.amount_inr) <= refundableAmt) {
      const currentDed = Math.max(0, Math.round((refundableAmt - Number(pendingRef.amount_inr)) * 100) / 100);
      setCancelDeduction(String(currentDed));
      const matchName = String(pendingRef.reason ?? "").match(/Order cancelled - ([^:]+):/i);
      if (matchName?.[1]) setCancelChargeName(matchName[1].trim());
    } else {
      setCancelDeduction(String(quote.deductionInr));
    }
  }, [o?.id, o?.status, o?.cancelled_at, policyAndLogQ.data]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const items = (d?.items ?? []) as OrderItemLineData[];
    const prodIds = Array.from(new Set(items.map((i) => i.product_id).filter((x): x is string => Boolean(x))));
    if (prodIds.length === 0) return;
    let alive = true;
    void (async () => {
      try {
        const client = db();
        const [{ data: prods }, { data: sers }] = await Promise.all([
          client.from("products").select("id,slug,frame,surface,corners,board_type,magnetic,double_sided,series_id,tags").in("id", prodIds),
          client.from("series").select("id,name")
        ]);
        if (!alive) return;
        const serMap = new Map(((sers ?? []) as { id: string; name: string }[]).map((s) => [s.id, s.name]));
        const map = new Map<string, OrderProductMetaData>();
        for (const p of (prods ?? []) as unknown as OrderProductMetaData[]) {
          const enriched = { ...p, series_name: p.series_id ? serMap.get(p.series_id) ?? null : null };
          map.set(p.id, enriched);
          if (p.slug) map.set(p.slug, enriched);
        }
        setMetaByProduct(map);
      } catch {
        /* fallback cleanly to local catalog metadata */
      }
    })();
    return () => {
      alive = false;
    };
  }, [d?.items]);

  const run = async (label: string, work: () => Promise<unknown>) => {
    setBusy(true);
    try {
      await work();
      toast.push(label, "success");
      q.reload();
    } catch (e) {
      toast.push((e as Error).message, "error");
    } finally {
      setBusy(false);
    }
  };

  if (q.error) return <ErrorLine message={q.error} onRetry={q.reload} />;
  if (!d || !o) return <Loading what="Loading order" />;

  const nextStatuses = NEXT[o.status] ?? [];
  const paid = ["paid", "partially_refunded"].includes(o.payment_status);
  const refundable = Math.max(0, Math.round((Number(o.total_inr) - Number(o.refunded_inr)) * 100) / 100);
  const allRefunds = (d.refunds as Json[]) ?? [];
  const pendingRefundTotal = Math.round(
    allRefunds.filter((r) => r.status === "pending").reduce((s, r) => s + Number(r.amount_inr || 0), 0) * 100
  ) / 100;
  const availableToCreate = Math.max(0, Math.round((refundable - pendingRefundTotal) * 100) / 100);
  const isRazorpayOrder = ((d.payments as Json[]) ?? []).some((p) => p.provider === "razorpay" && p.provider_payment_id);
  const pendingOrFailedRefund = allRefunds.find((r) => r.status === "pending" || r.status === "failed") ?? null;
  const refundOrderCtx: RefundOrderContext = {
    id: o.id,
    order_number: o.order_number,
    email: o.email,
    status: o.status,
    payment_method: o.payment_method,
    payment_status: o.payment_status,
    placed_at: o.placed_at,
    paid_at: o.paid_at,
    cancelled_at: o.cancelled_at,
    delivered_at: o.delivered_at,
    total_inr: Number(o.total_inr),
    refunded_inr: Number(o.refunded_inr ?? 0),
    pendingRefundInr: pendingRefundTotal
  };
  const activeShipmentsList = ((d.shipments as Json[]) ?? []).filter(
    (s) => !["delivered", "failed", "returned"].includes(String(s.status ?? ""))
  );
  const wasPostDispatchCancelled = detectPostDispatchCancelled(o, d);
  const policyQuote = computePrepaidCancellationQuote(cancelPolicy, {
    paidAt: o.paid_at,
    placedAt: o.placed_at,
    cancelledAt: o.cancelled_at,
    paidAmountInr: refundable,
    orderStatus: o.status === "cancelled" && wasPostDispatchCancelled ? "dispatched" : o.status
  });
  const parsedDeduction = Math.min(refundable, Math.max(0, Math.round((Number(cancelDeduction) || 0) * 100) / 100));
  const netRefundInr = Math.max(0, Math.round((refundable - parsedDeduction) * 100) / 100);
  const decisionReason =
    parsedDeduction > 0
      ? `Order cancelled - ${(cancelChargeName.trim() || "Cancellation & Handling Charge")}: Rs ${parsedDeduction.toFixed(2)}`
      : "Order cancelled (Full refund - no charge)";

  const saveRefundDecision = async (overrideDeduction?: number, overrideName?: string) => {
    const ded = overrideDeduction !== undefined ? overrideDeduction : parsedDeduction;
    const chName = (overrideName ?? cancelChargeName).trim() || "Cancellation & Handling Charge";
    const { data: sess } = await db().auth.getSession();
    const token = sess.session?.access_token;
    const res = await fetch("/api/admin/refunds/decide", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {})
      },
      body: JSON.stringify({
        orderId: o.id,
        deductionInr: ded,
        chargeName: chName,
        note: cancelDecisionNote || null
      })
    });
    const out = (await res.json().catch(() => ({}))) as { ok?: boolean; refund_id?: string | null; amount_inr?: number; reason?: string; error?: string };
    if (!res.ok || !out.ok) {
      throw new Error(out.error || "Could not save refund decision.");
    }
    return out;
  };

  return (
    <>
      <AdminPageHeader
        title={`Order ${o.order_number}`}
        crumbs={[{ label: "Admin", href: "/admin" }, { label: "Orders", href: "/admin/orders" }, { label: o.order_number }]}
        actions={
          <>
            <Pill tone={statusTone(o.status)}>{o.status.replace(/_/g, " ")}</Pill>
            <Pill tone={statusTone(o.payment_status)}>{o.payment_status.replace(/_/g, " ")}</Pill>
            {(o.invoice_number || o.status === "cancelled") && (
              <Button
                variant="secondary"
                size="sm"
                className={
                  o.status === "cancelled"
                    ? "rounded-full !border-0 !bg-danger-wash !text-danger hover:opacity-90"
                    : "rounded-full !border-0 !bg-subtle !text-ink hover:!bg-hair"
                }
                onClick={() => void openInvoiceAsAdmin(o.id).catch((e: Error) => toast.push(e.message, "error"))}
              >
                {o.status === "cancelled" ? "Cancelled Bill PDF" : "GST invoice PDF"}
              </Button>
            )}
          </>
        }
      />
      {(o.status !== "cancelled" && o.status !== "payment_pending" && o.status !== "payment_failed") && (
        <div className="mb-4 flex flex-wrap items-center gap-1.5 rounded-2xl bg-surface p-2.5 ring-1 ring-line/70">
          {(
            [
              ["placed", "Placed"],
              ["confirmed", "Confirmed"],
              ["ready_to_pack", "To pack"],
              ["packed", "Packed"],
              ["ready_to_dispatch", "Ready"],
              ["dispatched", "Dispatched"],
              ["delivered", "Delivered"]
            ] as const
          ).map(([stKey, stLabel], idx, arr) => {
            const currentIdx = arr.findIndex(([k]) => k === o.status);
            const isCurrent = o.status === stKey;
            const isPast = currentIdx >= 0 && idx < currentIdx;
            const allowed = nextStatuses.includes(stKey);
            return (
              <div key={stKey} className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={!allowed || busy}
                  onClick={() => {
                    void run(`Moved to ${stLabel}`, async () => {
                      await rpc("admin_update_order_status", {
                        p_order_id: o.id,
                        p_status: stKey,
                        p_note: null,
                        p_notify: stKey === "packed"
                      });
                      const isAuto =
                        o.fulfilment_mode !== "manual" &&
                        (o.fulfilment_mode === "auto_api" || globalDefaultMode !== "manual");
                      if ((stKey === "packed" || stKey === "ready_to_dispatch") && isAuto) {
                        await adminFetchJson("/api/admin/logistics/auto-dispatch", {
                          method: "POST",
                          body: JSON.stringify({ orderId: o.id, forceImmediate: true })
                        }).catch(() => null);
                      }
                    });
                  }}
                  className={
                    isCurrent
                      ? "rounded-full bg-ink px-3 py-1 text-caption font-semibold text-surface"
                      : isPast
                        ? "rounded-full bg-emerald-50 px-3 py-1 text-caption font-medium text-emerald-800"
                        : allowed
                          ? "rounded-full bg-subtle px-3 py-1 text-caption font-medium text-ink transition-colors hover:bg-hair"
                          : "rounded-full px-3 py-1 text-caption text-muted/70"
                  }
                >
                  {stLabel}
                </button>
                {idx < arr.length - 1 && <span className="text-[0.625rem] text-muted/60">→</span>}
              </div>
            );
          })}
        </div>
      )}

      {(o.needs_attention || (o.status === "cancelled" && (!o.stock_released || activeShipmentsList.length > 0))) && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-amber-50 px-4 py-3 text-body-sm text-amber-900">
          <span>
            ⚠ {o.needs_attention || "Cancelled in transit — send RTO signal to courier & restock once parcel returns."}
          </span>
          <div className="flex flex-wrap gap-2">
            {o.status === "cancelled" && activeShipmentsList.length > 0 && (
              <Button
                size="sm"
                className="rounded-full"
                disabled={busy}
                onClick={() =>
                  void run("RTO signal sent to courier", async () => {
                    await callFunction("logistics-rto", {
                      order_id: o.id,
                      reason: "Admin cancelled on the way — RTO requested"
                    });
                  })
                }
              >
                Send RTO Signal to Courier
              </Button>
            )}
            {o.status === "cancelled" && !o.stock_released && (
              <Button
                size="sm"
                variant="secondary"
                className="rounded-full !border-0 !bg-surface !text-ink"
                disabled={busy}
                onClick={() =>
                  void run("RTO parcel marked returned & inventory restocked", () =>
                    rpc("admin_confirm_rto_restock", { p_order_id: o.id, p_note: "Verified at warehouse" })
                  )
                }
              >
                Confirm RTO Returned &amp; Restock
              </Button>
            )}
            {o.needs_attention && (
              <Button
                size="sm"
                variant="secondary"
                className="rounded-full !border-0 !bg-surface !text-ink"
                disabled={busy}
                onClick={() => void run("Marked as handled", () => rpc("admin_resolve_attention", { p_order_id: o.id }))}
              >
                Mark handled
              </Button>
            )}
          </div>
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="flex flex-col gap-4">
          <Section title="Items">
            <SimpleTable
              head={["Product", "Frame · Size · Colour · SKU", "Qty", "Unit", "Discount", "GST", "Total"]}
              rows={(d.items as Json[]).map((i) => {
                const line = i as unknown as OrderItemLineData;
                const prodMeta =
                  (line.product_id ? metaByProduct.get(line.product_id) : undefined) ??
                  (line.slug ? metaByProduct.get(line.slug) : undefined);
                const specs = resolveOrderItemSpecs(line, prodMeta);
                return [
                  <div key="n" className="flex items-start gap-2.5">
                    {specs.thumbSrc && (
                      /* eslint-disable-next-line @next/next/no-img-element */
                      <img
                        src={specs.thumbSrc}
                        alt={line.name}
                        referrerPolicy="no-referrer"
                        className="size-11 shrink-0 rounded-xl bg-white object-contain p-1 ring-1 ring-line/60"
                      />
                    )}
                    <div className="min-w-0">
                      <div className="font-semibold text-ink">{i.name}</div>
                      <div className="mt-0.5 flex flex-wrap gap-2 text-[0.6875rem]">
                        {specs.editHref && (
                          <Link href={specs.editHref} className="font-medium text-primary hover:underline">
                            Edit product
                          </Link>
                        )}
                        {specs.viewHref && (
                          <StorefrontLink href={specs.viewHref} className="text-muted hover:text-ink hover:underline">
                            View on store
                          </StorefrontLink>
                        )}
                      </div>
                      {i.returned_qty ? (
                        <div className="mt-0.5 text-caption text-amber-800">{i.returned_qty} returned</div>
                      ) : null}
                    </div>
                  </div>,
                  <div key="spec" className="flex min-w-[14rem] flex-col gap-1">
                    <OrderItemSpecBadges specs={specs} compact />
                    <div className="text-[0.6875rem] text-muted">
                      SKU: <span className="font-mono text-ink">{i.sku}</span>
                      {i.hsn_code ? ` · HSN ${i.hsn_code}` : ""}
                      {specs.frameDetail ? ` · ${specs.frameDetail}` : ""}
                    </div>
                  </div>,
                  i.quantity,
                  inr(i.unit_price_inr),
                  Number(i.discount_inr) ? `− ${inr(i.discount_inr)}` : "",
                  `${inr(i.gst_inr)} (${Number(i.gst_rate)}%)`,
                  <span key="t" className="font-medium">{inr(i.line_total_inr)}</span>
                ];
              })}
            />
            <dl className="mt-3 ml-auto grid max-w-xs grid-cols-[1fr_auto] gap-x-6 gap-y-1 text-body-sm">
              <dt className="text-muted">Subtotal</dt><dd className="text-right">{inr(o.subtotal_inr)}</dd>
              {Number(o.discount_inr) > 0 && (<><dt className="text-muted">Discount {o.coupon_code ? `(${o.coupon_code})` : ""}</dt><dd className="text-right">− {inr(o.discount_inr)}</dd></>)}
              <dt className="text-muted">Shipping</dt><dd className="text-right">{inr(o.shipping_inr)}</dd>
              {Number(o.cod_fee_inr) > 0 && (<><dt className="text-muted">COD fee</dt><dd className="text-right">{inr(o.cod_fee_inr)}</dd></>)}
              <dt className="text-muted">Taxable value</dt><dd className="text-right">{inr(o.taxable_inr)}</dd>
              {Number(o.igst_inr) > 0 ? (<><dt className="text-muted">IGST</dt><dd className="text-right">{inr(o.igst_inr)}</dd></>) : (<><dt className="text-muted">CGST</dt><dd className="text-right">{inr(o.cgst_inr)}</dd><dt className="text-muted">SGST</dt><dd className="text-right">{inr(o.sgst_inr)}</dd></>)}
              <dt className="font-semibold">{o.status === "cancelled" ? "Original Total (Cancelled)" : "Total"}</dt>
              <dd className={o.status === "cancelled" ? "text-right font-semibold text-muted line-through" : "text-right font-semibold"}>
                {inr(o.total_inr)}
              </dd>
              {o.status === "cancelled" && (
                <>
                  <dt className="font-semibold text-danger">Net Payable (Void)</dt>
                  <dd className="text-right font-semibold text-danger">{inr(0)}</dd>
                </>
              )}
              {Number(o.refunded_inr) > 0 && (<><dt className="text-muted">Refunded</dt><dd className="text-right">{inr(o.refunded_inr)}</dd></>)}
            </dl>
          </Section>

          <Section title="Shipping and tracking">
            {(() => {
              const shipmentsList = (d.shipments as Json[]) ?? [];
              const hasActiveShipment = shipmentsList.some(
                (sh) => sh.status !== "failed" && !(sh.status === "pending" && !sh.tracking_number)
              );
              const hasPendingOrderSync =
                Boolean(policyAndLogQ.data?.orderSync) ||
                shipmentsList.some((sh) => sh.status === "pending" && !sh.tracking_number && sh.provider === "shiprocket");
              const effectiveMode: "manual" | "auto_api" =
                o.fulfilment_mode === "manual" ||
                  o.auto_dispatch_state === "skipped_manual" ||
                  (o.fulfilment_mode === "inherit" && globalDefaultMode === "manual")
                  ? "manual"
                  : "auto_api";
              const canEditManualForm =
                Boolean(ship.id) ||
                (effectiveMode === "manual" && ["packed", "ready_to_dispatch", "processing", "dispatched"].includes(o.status));
              return (
                <>
                  <OrderFulfilmentModeCard
                    orderId={o.id}
                    orderStatus={o.status}
                    fulfilmentMode={o.fulfilment_mode}
                    autoDispatchState={o.auto_dispatch_state}
                    autoDispatchEligibleAt={o.auto_dispatch_eligible_at}
                    autoDispatchError={o.auto_dispatch_error}
                    effectiveMode={effectiveMode}
                    autoDispatchAction={logisticsSettings?.autoDispatchAction ?? "book_awb"}
                    hasActiveShipment={hasActiveShipment}
                    hasPendingOrderSync={hasPendingOrderSync}
                    onOpenCourierPicker={() => setOpenPickerSignal((n) => n + 1)}
                    onReload={() => {
                      void q.reload();
                      void policyAndLogQ.reload();
                    }}
                  />
                  <Order3plDispatchPanel
                    orderId={o.id}
                    orderStatus={o.status}
                    deliveryPincode={o.shipping_address?.pincode}
                    shipments={shipmentsList as ShipmentRowLite[]}
                    initialOrderSync={policyAndLogQ.data?.orderSync ?? null}
                    showRatePicker={!hasActiveShipment && !ship.id}
                    openPickerSignal={openPickerSignal}
                    onEditShipment={(s) =>
                      setShip({
                        id: s.id,
                        carrier_id: s.carrier_id ?? "delhivery",
                        carrier_name: s.carrier_name ?? "",
                        tracking_number: s.tracking_number ?? "",
                        tracking_url: s.tracking_url ?? "",
                        status: s.status,
                        eta_from: s.eta_from ?? "",
                        eta_to: s.eta_to ?? "",
                        note: s.note ?? ""
                      })
                    }
                    onDeleteShipment={(shipmentId) =>
                      void run("Shipment removed", () => rpc("admin_delete_shipment", { p_shipment_id: shipmentId }))
                    }
                    onReload={() => {
                      void q.reload();
                      void policyAndLogQ.reload();
                    }}
                  />
                  {canEditManualForm && (
                    <form
                      className="mt-4 grid gap-3 rounded-2xl border border-line/80 bg-page/60 p-4 sm:grid-cols-2"
                      onSubmit={(e) => {
                        e.preventDefault();
                        void run(ship.id ? "Shipment updated" : "Shipment added and customer emailed", async () => {
                          await rpc("admin_set_shipment", {
                            p_order_id: o.id,
                            p_carrier_id: ship.carrier_id || null,
                            p_carrier_name: ship.carrier_name || null,
                            p_tracking_number: ship.tracking_number || null,
                            p_tracking_url: ship.tracking_url || null,
                            p_status: ship.status,
                            p_eta_from: ship.eta_from || null,
                            p_eta_to: ship.eta_to || null,
                            p_note: ship.note || null,
                            p_shipment_id: ship.id || null
                          });
                          setShip({ ...blank });
                        });
                      }}
                    >
                      <h3 className="text-body-sm font-semibold text-ink sm:col-span-2">
                        {ship.id ? "Edit shipment" : "Enter courier & tracking"}
                      </h3>
                      <Pick label="Courier" value={ship.carrier_id} onChange={(v) => setShip({ ...ship, carrier_id: v })} options={(carriers.data ?? []).map((c) => [c.id, c.name] as [string, string])} />
                      <Input label="Custom courier name" value={ship.carrier_name} onChange={(e) => setShip({ ...ship, carrier_name: e.target.value })} placeholder="Optional" />
                      <Input label="Tracking / AWB number" value={ship.tracking_number} onChange={(e) => setShip({ ...ship, tracking_number: e.target.value })} />
                      <Input label="Tracking link" value={ship.tracking_url} onChange={(e) => setShip({ ...ship, tracking_url: e.target.value })} placeholder="https://" />
                      <Pick label="Status" value={ship.status} onChange={(v) => setShip({ ...ship, status: v })} options={SHIP_STATUS.map((st) => [st, st.replace(/_/g, " ")] as [string, string])} />
                      <Input label="Note for customer" value={ship.note} onChange={(e) => setShip({ ...ship, note: e.target.value })} placeholder="Optional" />
                      <Input label="Expected from" type="date" value={ship.eta_from} onChange={(e) => setShip({ ...ship, eta_from: e.target.value })} />
                      <Input label="Expected by" type="date" value={ship.eta_to} onChange={(e) => setShip({ ...ship, eta_to: e.target.value })} />
                      <div className="flex gap-2 sm:col-span-2">
                        <Button type="submit" disabled={busy} className="rounded-full px-5">
                          {ship.id ? "Save changes" : "Save & Notify Customer"}
                        </Button>
                        {ship.id && (
                          <Button type="button" variant="secondary" className="rounded-full" onClick={() => setShip({ ...blank })}>
                            Cancel
                          </Button>
                        )}
                      </div>
                    </form>
                  )}
                </>
              );
            })()}
          </Section>

          {(d.returns as Json[]).length > 0 && (
            <Section title="Returns">
              <div className="flex flex-col gap-4">
                {(d.returns as Json[]).map((r) => (
                  <ReturnCard key={r.return.id} data={r} returnWindowDays={returnWindowDays} busy={busy} run={run} />
                ))}
              </div>
            </Section>
          )}

          <Section title="Payments and refunds">
            <div className="mb-4">
              <RefundRulesInfoBox
                cancelPolicy={cancelPolicy}
                returnWindowDays={returnWindowDays}
                orderContext={refundOrderCtx}
                compact
                actionSlot={
                  paid && availableToCreate > 0 && o.status !== "cancelled" ? (
                    <Button
                      size="sm"
                      className="h-8 rounded-full px-3.5 text-caption"
                      disabled={busy}
                      onClick={() => setRefundDialog({ mode: "create", pendingRefund: null })}
                    >
                      Issue Refund
                    </Button>
                  ) : null
                }
              />
            </div>

            <SimpleTable
              head={["When", "Provider", "Reference", "Method", "Amount", "Status"]}
              empty="No payment attempts yet."
              rows={(d.payments as Json[]).map((p) => [
                when(p.created_at),
                p.provider,
                <span key="r" className="break-all text-caption">{p.provider_payment_id || p.provider_order_id}</span>,
                p.method ?? "",
                inr(p.amount_inr),
                <Pill key="s" tone={statusTone(p.status)}>{p.status.replace(/_/g, " ")}</Pill>
              ])}
            />
            {(d.refunds as Json[]).length > 0 && (
              <div className="mt-4">
                <h3 className="pb-2 font-semibold text-ink">Refunds</h3>
                <SimpleTable
                  head={["Created", "Amount", "Reason", "Status", ""]}
                  rows={(d.refunds as Json[]).map((r) => [
                    when(r.created_at),
                    inr(r.amount_inr),
                    r.reason,
                    <div key="s"><Pill tone={statusTone(r.status)}>{r.status}</Pill>{r.error && <div className="text-caption text-red-700">{r.error}</div>}</div>,
                    r.status !== "processed" ? (
                      <div key="a" className="flex flex-wrap gap-2">
                        <Button
                          size="sm"
                          className="rounded-full"
                          disabled={busy}
                          onClick={() =>
                            setRefundDialog({
                              mode: "process",
                              pendingRefund: {
                                id: r.id,
                                amount_inr: Number(r.amount_inr),
                                reason: String(r.reason ?? ""),
                                status: r.status,
                                error: r.error
                              }
                            })
                          }
                        >
                          Process Refund
                        </Button>
                        {isRazorpayOrder && (
                          <Button
                            size="sm"
                            variant="secondary"
                            className="rounded-full !border-0 !bg-subtle !text-ink hover:!bg-hair"
                            disabled={busy}
                            onClick={() => void run("Refund sent to Razorpay", () => callFunction("admin-refund", { refund_id: r.id }))}
                          >
                            Quick Razorpay
                          </Button>
                        )}
                      </div>
                    ) : null
                  ])}
                />
              </div>
            )}
            {o.status === "cancelled" && paid && refundable > 0 && (
              <div className="mt-4 flex flex-col gap-3 rounded-2xl bg-[var(--pm-paper-soft)]/75 p-4">
                {(() => {
                  const showFeeEditor = policyQuote.chargeApplied || parsedDeduction > 0 || showCustomFeeInFree;
                  return (
                    <>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <h3 className="text-body-sm font-bold text-ink">Prepaid Cancellation Refund Decision</h3>
                          <p className="text-caption text-muted">
                            Paid {inr(o.total_inr)}
                            {Number(o.refunded_inr ?? 0) > 0 ? ` · Already refunded ${inr(o.refunded_inr)}` : ""}
                            {" · Mode: "}
                            {cancelPolicy.autoRefundOnCancel ? "Auto-refund (Razorpay)" : "Manual review"}
                          </p>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Pill tone={policyQuote.chargeApplied ? "warn" : "ok"}>
                            {policyQuote.chargeApplied
                              ? `Charges: ${policyQuote.chargeName} (−${inr(policyQuote.deductionInr)})`
                              : "No charge — 100% Full Refund"}
                          </Pill>
                          {(policyQuote.chargeApplied || parsedDeduction > 0) && (
                            <Button
                              size="sm"
                              variant="secondary"
                              className="rounded-full !border-0 !bg-surface !text-ink"
                              disabled={busy}
                              onClick={() => {
                                setCancelDeduction("0");
                                setCancelChargeName(policyQuote.chargeName || "Cancellation & Handling Charge");
                                setShowCustomFeeInFree(false);
                              }}
                            >
                              Full refund (₹0 charge)
                            </Button>
                          )}
                          {policyQuote.chargeApplied && policyQuote.deductionInr > 0 && (
                            <Button
                              size="sm"
                              variant="secondary"
                              className="rounded-full !border-0 !bg-surface !text-ink"
                              disabled={busy}
                              onClick={() => {
                                setCancelChargeName(policyQuote.chargeName);
                                setCancelDeduction(String(Math.min(refundable, policyQuote.deductionInr)));
                              }}
                            >
                              Apply policy fee ({inr(Math.min(refundable, policyQuote.deductionInr))})
                            </Button>
                          )}
                          {!policyQuote.chargeApplied && parsedDeduction === 0 && (
                            <button
                              type="button"
                              onClick={() => setShowCustomFeeInFree((v) => !v)}
                              className="text-caption text-muted underline underline-offset-4 hover:text-ink"
                            >
                              {showCustomFeeInFree ? "Hide manual fee" : "Manual deduction?"}
                            </button>
                          )}
                        </div>
                      </div>

                      {showFeeEditor && (
                        <div className="grid gap-3 sm:grid-cols-3">
                          <Input
                            label="Charge name"
                            value={cancelChargeName}
                            onChange={(e) => setCancelChargeName(e.target.value)}
                            placeholder="Cancellation & Handling Charge"
                          />
                          <Input
                            label={`Charge deducted (₹, max ${inr(refundable)})`}
                            type="number"
                            min="0"
                            max={refundable}
                            step="0.01"
                            value={cancelDeduction}
                            onChange={(e) => setCancelDeduction(e.target.value)}
                          />
                          <Input
                            label="Note (optional)"
                            value={cancelDecisionNote}
                            onChange={(e) => setCancelDecisionNote(e.target.value)}
                            placeholder="Waived / fee reason"
                          />
                        </div>
                      )}
                    </>
                  );
                })()}

                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-surface px-3.5 py-2.5 text-body-sm">
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                    <span className="text-muted">Paid: <strong className="text-ink">{inr(refundable)}</strong></span>
                    <span className="text-muted">
                      {parsedDeduction > 0 ? `${cancelChargeName || "Charge"}:` : "Charge:"}{" "}
                      <strong className={parsedDeduction > 0 ? "text-amber-700" : "text-success"}>− {inr(parsedDeduction)}</strong>
                    </span>
                    <span>
                      Net refund to customer: <strong className="text-ink">{inr(netRefundInr)}</strong>
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button
                      size="sm"
                      variant="secondary"
                      className="rounded-full !border-0 !bg-subtle !text-ink hover:!bg-hair"
                      disabled={busy}
                      onClick={() => void run(netRefundInr > 0 ? `Refund set to ${inr(netRefundInr)}` : "Zero-refund cancellation finalized", () => saveRefundDecision())}
                    >
                      {netRefundInr > 0 ? "Save refund amount" : "Finalize ₹0 refund"}
                    </Button>
                    {netRefundInr > 0 && (
                      <Button
                        size="sm"
                        variant="secondary"
                        className="rounded-full !border-0 !bg-subtle !text-ink hover:!bg-hair"
                        disabled={busy}
                        onClick={() =>
                          setRefundDialog({
                            mode: pendingOrFailedRefund ? "process" : "create",
                            pendingRefund: pendingOrFailedRefund
                              ? {
                                id: pendingOrFailedRefund.id,
                                amount_inr: netRefundInr,
                                reason: decisionReason,
                                status: pendingOrFailedRefund.status,
                                error: pendingOrFailedRefund.error
                              }
                              : null
                          })
                        }
                      >
                        Open Refund Dialog
                      </Button>
                    )}
                    {isRazorpayOrder && netRefundInr > 0 && (
                      <Button
                        size="sm"
                        className="rounded-full"
                        disabled={busy}
                        onClick={() =>
                          void run(`Refund of ${inr(netRefundInr)} sent via Razorpay`, async () => {
                            let targetRefundId = pendingOrFailedRefund?.id ?? null;
                            let targetReason = decisionReason;
                            try {
                              const saved = await saveRefundDecision();
                              targetRefundId = saved.refund_id ?? targetRefundId;
                              targetReason = saved.reason ?? targetReason;
                            } catch (err) {
                              if (!targetRefundId) throw err;
                            }
                            if (!targetRefundId) throw new Error("Refund record could not be created.");
                            await callFunction("admin-refund", {
                              refund_id: targetRefundId,
                              amount_inr: netRefundInr,
                              reason: targetReason
                            });
                          })
                        }
                      >
                        Save &amp; Refund {inr(netRefundInr)} via Razorpay
                      </Button>
                    )}
                  </div>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line/60 pt-2.5 text-caption">
                  <span className="text-muted">
                    Mode: {cancelPolicy.autoRefundOnCancel ? "Auto-refund ON (Razorpay)" : "Manual review"} ·{" "}
                    {cancelPolicy.charges.filter((c) => c.enabled && c.amountInr > 0).length > 0
                      ? `${cancelPolicy.charges.filter((c) => c.enabled && c.amountInr > 0).length} admin charge rule(s)`
                      : "100% full refund"}.
                  </span>
                  <Link href="/admin/settings?tab=cancel" className="font-medium text-ink underline underline-offset-4 hover:opacity-80">
                    Edit Refund &amp; Cancel Rules in Settings →
                  </Link>
                </div>
              </div>
            )}
            {!paid && o.payment_status !== "refunded" && (
              <form
                className="mt-4 grid gap-3 rounded-2xl bg-surface p-4 sm:grid-cols-4"
                onSubmit={(e) => {
                  e.preventDefault();
                  void run("Payment recorded", () => rpc("admin_record_payment", { p_order_id: o.id, p_amount_inr: Number(manual.amount), p_method: manual.method, p_reference: manual.reference || null }));
                }}
              >
                <h3 className="font-semibold text-ink sm:col-span-4">Record manual payment</h3>
                <Input label="Amount" type="number" step="0.01" value={manual.amount} onChange={(e) => setManual({ ...manual, amount: e.target.value })} placeholder={String(o.total_inr)} required />
                <Pick label="Method" value={manual.method} onChange={(v) => setManual({ ...manual, method: v })} options={[["cod", "Cash on delivery"], ["upi", "UPI"], ["bank", "Bank transfer"], ["cash", "Cash"]]} />
                <Input label="Reference" value={manual.reference} onChange={(e) => setManual({ ...manual, reference: e.target.value })} />
                <div className="flex items-end"><Button type="submit" variant="secondary" className="rounded-full !border-0 !bg-subtle !text-ink hover:!bg-hair" disabled={busy}>Record payment</Button></div>
              </form>
            )}
          </Section>

          <Section title="History">
            <ol className="flex flex-col gap-2 text-body-sm">
              {(d.events as Json[]).slice().reverse().map((e) => (
                <li key={e.id} className="flex gap-3">
                  <span className="w-40 shrink-0 text-caption text-muted">{when(e.created_at)}</span>
                  <span>
                    <span className="font-medium">{e.title}</span>
                    {e.note ? <span className="text-muted"> — {e.note}</span> : null}
                    {!e.customer_visible && <span className="ml-2 text-caption text-muted">(internal)</span>}
                  </span>
                </li>
              ))}
            </ol>
          </Section>
        </div>

        <div className="flex flex-col gap-4">
          <Section title="Update status">
            {nextStatuses.length === 0 ? (
              <p className="text-body-sm text-muted">
                {o.status === "dispatched" ? "Mark the shipment as delivered above and the order follows." : "No manual status change is available from here."}
              </p>
            ) : (
              <form
                className="flex flex-col gap-3"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!status) return;
                  void run(
                    status === "cancelled" && activeShipmentsList.length > 0
                      ? "Order cancelled & RTO signal sent to courier"
                      : `Order moved to ${status.replace(/_/g, " ")}`,
                    async () => {
                      await rpc("admin_update_order_status", { p_order_id: o.id, p_status: status, p_note: note || null, p_notify: notify });
                      if (status === "cancelled" && activeShipmentsList.length > 0) {
                        await callFunction("logistics-rto", {
                          order_id: o.id,
                          mode: o.status === "dispatched" ? "rto" : "cancel",
                          reason: note || "Admin cancelled order"
                        }).catch(() => null);
                      }
                      if (status === "cancelled" && paid && cancelPolicy.autoRefundOnCancel) {
                        await callFunction("auto-refund", { order_id: o.id }).catch(() => null);
                      }
                      setStatus("");
                      setNote("");
                    }
                  );
                }}
              >
                <Pick label="Move to" value={status} onChange={setStatus} options={[["", "Choose…"], ...nextStatuses.map((s) => [s, s.replace(/_/g, " ")] as [string, string])]} />
                <Input label="Note" value={note} onChange={(e) => setNote(e.target.value)} />
                <Check label="Email the customer" checked={notify} onChange={setNotify} />
                {status === "cancelled" && (paid || activeShipmentsList.length > 0) && (
                  <p className="text-caption text-amber-800">
                    {activeShipmentsList.length > 0 ? "Active shipment detected — courier RTO / Cancel API will be signalled automatically. " : ""}
                    {paid &&
                      (policyQuote.chargeApplied
                        ? `Charges: ${policyQuote.chargeName} (${inr(policyQuote.deductionInr)}) deducted (${inr(policyQuote.refundInr)} net refund).`
                        : `100% full refund (${inr(refundable)})${cancelPolicy.autoRefundOnCancel ? " will trigger automatically via Razorpay." : " will be queued for manual review."}`)}
                  </p>
                )}
                <Button type="submit" disabled={busy || !status} className="rounded-full">Update</Button>
              </form>
            )}
          </Section>

          <Section title="Customer">
            <dl className="grid gap-1 text-body-sm">
              <dd className="font-medium">{o.customer_name || "—"}</dd>
              <dd>{o.email}</dd>
              <dd>{o.phone}</dd>
              <dd className="text-caption text-muted">{o.user_id ? "Registered customer" : "Guest checkout"}</dd>
            </dl>
            <h3 className="pt-3 font-semibold text-ink">Delivery address</h3>
            <p className="text-body-sm text-ink-soft">{addressLines(o.shipping_address)}</p>
            <h3 className="pt-3 font-semibold text-ink">Billing address</h3>
            <p className="text-body-sm text-ink-soft">{addressLines(o.billing_address)}</p>
            {o.notes && (<><h3 className="pt-3 font-semibold text-ink">Customer note</h3><p className="text-body-sm">{o.notes}</p></>)}
          </Section>

          <Section title="Internal notes">
            <Area label="Team notes" value={adminNotes} onChange={(e) => setAdminNotes(e.target.value)} />
            <div className="pt-2"><Button size="sm" variant="secondary" className="rounded-full !border-0 !bg-surface !text-ink hover:!bg-hair" disabled={busy} onClick={() => void run("Notes saved", () => rpc("admin_set_order_notes", { p_order_id: o.id, p_admin_notes: adminNotes }))}>Save notes</Button></div>
          </Section>
        </div>
      </div>

      <AdminRefundDialog
        open={refundDialog !== null}
        onClose={() => setRefundDialog(null)}
        mode={refundDialog?.mode ?? "process"}
        order={refundOrderCtx}
        pendingRefund={refundDialog?.pendingRefund ?? null}
        pendingTotalInr={pendingRefundTotal}
        isRazorpayOrder={isRazorpayOrder}
        cancelPolicy={cancelPolicy}
        returnWindowDays={returnWindowDays}
        onSuccess={(msg) => {
          toast.push(msg, "success");
          q.reload();
        }}
      />
    </>
  );
}

function addressLines(a: Json): string {
  if (!a) return "";
  return [
    a.businessName ? `${a.businessName}` : null,
    a.gstin ? `GSTIN: ${String(a.gstin).toUpperCase()}` : null,
    a.recipientName,
    a.line1,
    a.line2,
    a.landmark,
    `${a.city ?? ""}, ${a.state ?? ""} ${a.pincode ?? ""}`,
    a.phone && `Phone ${a.phone}`
  ].filter(Boolean).join("\n");
}

function ReturnCard({
  data,
  returnWindowDays,
  busy,
  run
}: {
  data: Json;
  returnWindowDays: number;
  busy: boolean;
  run: (label: string, work: () => Promise<unknown>) => Promise<void>;
}) {
  const r = data.return;
  const [note, setNote] = useState("");
  const [amount, setAmount] = useState("");
  const [retAwb, setRetAwb] = useState(r.return_tracking_number ?? "");
  const [retUrl, setRetUrl] = useState(r.return_tracking_url ?? "");
  const act = (action: string, extra: Record<string, unknown> = {}) =>
    void run(`Return ${action}`, () => rpc("admin_decide_return", { p_return_id: r.id, p_action: action, p_note: note || null, ...extra }));
  return (
    <div className="rounded-2xl bg-surface p-4">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-semibold">{r.return_number}</span>
        <Pill tone={statusTone(r.status)}>{r.status.replace(/_/g, " ")}</Pill>
        <span className="text-caption text-muted">{r.resolution} · {when(r.created_at)}</span>
        {r.return_tracking_number && (
          <span className="text-caption font-mono text-ink">
            Reverse AWB:{" "}
            {r.return_tracking_url ? (
              <a href={r.return_tracking_url} target="_blank" rel="noopener noreferrer" className="underline">
                {r.return_tracking_number}
              </a>
            ) : (
              r.return_tracking_number
            )}
          </span>
        )}
      </div>
      <p className="py-1 text-body-sm">{r.reason}</p>
      <p className="text-caption text-muted">{(data.items ?? []).map((i: Json) => `${i.quantity} × item`).join(", ")}</p>
      {!["refunded", "closed", "rejected"].includes(r.status) && (
        <div className="mt-2 flex flex-col gap-2.5">
          <Input label="Note to customer" value={note} onChange={(e) => setNote(e.target.value)} />
          {["approved", "pickup_scheduled"].includes(r.status) && (
            <div className="grid gap-2 rounded-xl bg-subtle/40 p-3 sm:grid-cols-[1fr_1.4fr_auto]">
              <Input
                label="Reverse Pickup AWB"
                value={retAwb}
                onChange={(e) => setRetAwb(e.target.value)}
                placeholder="e.g. REV123456"
              />
              <Input
                label="Tracking URL (optional)"
                value={retUrl}
                onChange={(e) => setRetUrl(e.target.value)}
                placeholder="https://courier.in/track/..."
              />
              <div className="flex items-end">
                <Button
                  size="sm"
                  variant="secondary"
                  className="rounded-full"
                  disabled={busy || !retAwb.trim()}
                  onClick={() =>
                    act("schedule_pickup", {
                      p_tracking_number: retAwb.trim(),
                      p_tracking_url: retUrl.trim() || null
                    })
                  }
                >
                  Save Reverse Pickup
                </Button>
              </div>
            </div>
          )}
          {r.status === "received" && <Input label="Refund amount (blank = prorated item total)" type="number" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} />}
          <div className="flex flex-wrap gap-2">
            {r.status === "requested" && (<><Button size="sm" className="rounded-full" disabled={busy} onClick={() => act("approve")}>Approve</Button><Button size="sm" variant="danger" className="rounded-full" disabled={busy} onClick={() => act("reject")}>Reject</Button></>)}
            {["approved", "pickup_scheduled"].includes(r.status) && (<Button size="sm" className="rounded-full" disabled={busy} onClick={() => act("receive")}>Received &amp; restock</Button>)}
            {r.status === "received" && r.resolution === "refund" && (<Button size="sm" className="rounded-full" disabled={busy} onClick={() => act("refund", amount ? { p_refund_inr: Number(amount) } : {})}>Create refund</Button>)}
            <Button size="sm" variant="quiet" disabled={busy} onClick={() => act("close")}>Close</Button>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line/60 pt-2 text-caption">
            <span className="text-muted">Return window: {returnWindowDays}d post-delivery · Creates pending refund in Payments &amp; Refunds.</span>
            <Link href="/admin/settings?tab=cancel" className="font-medium text-ink underline underline-offset-4 hover:opacity-80">
              Refund Settings →
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}

function detectPostDispatchCancelled(o: Json, d: Json): boolean {
  if (!o || !d) return false;
  if (o.dispatched_at) return true;
  if (((d.shipments as Json[]) ?? []).some((s) => Boolean(s.rto_requested_at) || s.status === "returned")) return true;
  if (((d.refunds as Json[]) ?? []).some((r) => /RTO|Dispatch Cancellation/i.test(String(r.reason ?? "")))) return true;
  return ((d.events as Json[]) ?? []).some((e) =>
    /after dispatch|cancelled in transit/i.test(`${String(e.title ?? "")} ${String(e.note ?? "")}`)
  );
}
