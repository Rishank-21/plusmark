"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, MapPin, Package } from "lucide-react";
import { Order3plDispatchPanel, type ShipmentRowLite } from "@/components/admin/Order3plDispatchPanel";
import { OrderFulfilmentModeCard, isReadyToDispatchStatus } from "@/components/admin/OrderFulfilmentModeCard";
import {
  OrderItemSpecBadges,
  resolveOrderItemSpecs,
  type OrderItemLineData,
  type OrderProductMetaData
} from "@/components/admin/OrderItemSpecs";
import { Input, Pick } from "@/components/admin/kit";
import { Button } from "@/components/ui/Button";
import { db, inr, rpc, type Json } from "@/lib/backend/admin";
import {
  LOGISTICS_SETTINGS_KEY,
  normalizeLogisticsSettings,
  normalizeShiprocketOrderSync,
  shiprocketOrderSyncKey,
  type DefaultFulfilmentMode,
  type ShiprocketOrderSyncRecord
} from "@/lib/logistics/types";
import { useToast } from "@/state/toast";

const SHIP_STATUS = ["dispatched", "in_transit", "out_for_delivery", "delivered", "failed", "returned"];
const BLANK_SHIP = {
  id: "",
  carrier_id: "delhivery",
  carrier_name: "",
  tracking_number: "",
  tracking_url: "",
  status: "dispatched",
  eta_from: "",
  eta_to: "",
  note: ""
};

export interface InlineShippingOrderLite {
  id: string;
  order_number: string;
  status: string;
  payment_method: string;
  total_inr: number;
  customer_name?: string | null;
  email?: string | null;
  phone?: string | null;
  fulfilment_mode?: string | null;
  auto_dispatch_state?: string | null;
  auto_dispatch_eligible_at?: string | null;
  auto_dispatch_error?: string | null;
  shipping_address?: {
    recipientName?: string;
    recipient_name?: string;
    line1?: string;
    line2?: string | null;
    city?: string;
    state?: string;
    pincode?: string;
    phone?: string;
  } | null;
}

/**
 * Expandable inline workspace used in both Shipping Orders and Admin Orders lists.
 * Shows full order products + delivery address alongside the packing gate
 * (Ready to pack -> Packed -> Ready to dispatch) and Auto-3PL / Manual controls.
 */
export function InlineOrderShippingManager({
  order,
  items: initialItems,
  productMetaByKey,
  shipments: initialShipments,
  orderSync: initialOrderSync = null,
  carriers: initialCarriers,
  globalDefaultMode: initialGlobalMode,
  embedded = false,
  onReload
}: {
  order: InlineShippingOrderLite;
  items?: OrderItemLineData[];
  productMetaByKey?: Map<string, OrderProductMetaData>;
  shipments?: ShipmentRowLite[];
  orderSync?: ShiprocketOrderSyncRecord | null;
  carriers?: { id: string; name: string }[];
  globalDefaultMode?: DefaultFulfilmentMode;
  embedded?: boolean;
  onReload: () => void;
}) {
  const toast = useToast();
  const [liveOrder, setLiveOrder] = useState<InlineShippingOrderLite>(order);
  const [items, setItems] = useState<OrderItemLineData[]>(initialItems ?? []);
  const [shipments, setShipments] = useState<ShipmentRowLite[]>(initialShipments ?? []);
  const [orderSync, setOrderSync] = useState<ShiprocketOrderSyncRecord | null>(initialOrderSync);
  const [carriers, setCarriers] = useState<{ id: string; name: string }[]>(initialCarriers ?? []);
  const [globalDefaultMode, setGlobalDefaultMode] = useState<DefaultFulfilmentMode>(
    initialGlobalMode ?? "manual"
  );
  const [loadingDetails, setLoadingDetails] = useState(
    !initialShipments || !initialItems || !initialCarriers || !initialGlobalMode
  );
  const [savingManual, setSavingManual] = useState(false);
  const [ship, setShip] = useState({ ...BLANK_SHIP });

  useEffect(() => {
    setLiveOrder(order);
  }, [order]);

  useEffect(() => {
    if (initialItems) setItems(initialItems);
  }, [initialItems]);

  useEffect(() => {
    if (initialShipments) setShipments(initialShipments);
  }, [initialShipments]);

  useEffect(() => {
    setOrderSync(initialOrderSync ?? null);
  }, [initialOrderSync]);

  const fetchOrderSnapshot = useCallback(async () => {
    setLoadingDetails(true);
    try {
      const promises: PromiseLike<unknown>[] = [
        rpc<Json>("admin_get_order", { p_order_id: order.id }),
        db().from("site_content").select("value").eq("key", shiprocketOrderSyncKey(order.id)).maybeSingle()
      ];
      if (!initialCarriers) {
        promises.push(db().from("carriers").select("id,name").eq("active", true).order("name"));
      }
      if (!initialGlobalMode) {
        promises.push(db().from("site_content").select("value").eq("key", LOGISTICS_SETTINGS_KEY).maybeSingle());
      }
      const res = await Promise.all(promises);
      const detail = res[0] as Json;
      if (detail?.order) setLiveOrder(detail.order as InlineShippingOrderLite);
      if (Array.isArray(detail?.items)) setItems(detail.items as OrderItemLineData[]);
      if (Array.isArray(detail?.shipments)) setShipments(detail.shipments as ShipmentRowLite[]);

      const syncRes = res[1] as { data?: { value?: unknown } | null };
      setOrderSync(syncRes?.data ? normalizeShiprocketOrderSync(syncRes.data.value) : null);

      let idx = 2;
      if (!initialCarriers) {
        const carRes = res[idx++] as { data?: { id: string; name: string }[] };
        if (carRes?.data) setCarriers(carRes.data);
      }
      if (!initialGlobalMode) {
        const cfgRes = res[idx] as { data?: { value?: unknown } | null };
        if (cfgRes?.data) {
          setGlobalDefaultMode(normalizeLogisticsSettings(cfgRes.data.value).defaultFulfilmentMode);
        }
      }
    } catch {
      /* fallback cleanly to props */
    } finally {
      setLoadingDetails(false);
    }
  }, [order.id, initialCarriers, initialGlobalMode]);

  useEffect(() => {
    if (!initialShipments || !initialCarriers || !initialGlobalMode || !liveOrder.shipping_address?.line1) {
      void fetchOrderSnapshot();
    } else {
      setLoadingDetails(false);
    }
  }, [fetchOrderSnapshot, initialShipments, initialCarriers, initialGlobalMode, liveOrder.shipping_address?.line1]);

  const handleReload = () => {
    void fetchOrderSnapshot();
    onReload();
  };

  const hasBookedShipment = shipments.some(
    (s) => s.status !== "failed" && !(s.status === "pending" && !s.tracking_number)
  );
  const hasPendingOrderSync =
    Boolean(orderSync) || shipments.some((s) => s.status === "pending" && !s.tracking_number && s.provider === "shiprocket");
  const effectiveMode: "manual" | "auto_api" =
    liveOrder.fulfilment_mode === "manual" ||
    liveOrder.auto_dispatch_state === "skipped_manual" ||
    (liveOrder.fulfilment_mode === "inherit" && globalDefaultMode === "manual")
      ? "manual"
      : "auto_api";

  const dispatchUnlocked = isReadyToDispatchStatus(liveOrder.status);
  const canEditManualForm =
    Boolean(ship.id) ||
    (effectiveMode === "manual" &&
      dispatchUnlocked &&
      !["cancelled", "delivered", "return_requested", "returned"].includes(liveOrder.status));

  const saveManualShipment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!dispatchUnlocked && !ship.id) {
      toast.push("Mark order as Ready to dispatch first before saving courier tracking.", "error");
      return;
    }
    setSavingManual(true);
    try {
      await rpc("admin_set_shipment", {
        p_order_id: liveOrder.id,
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
      toast.push(ship.id ? "Shipment updated." : "Courier assigned & customer emailed.", "success");
      setShip({ ...BLANK_SHIP });
      handleReload();
    } catch (err) {
      toast.push(err instanceof Error ? err.message : "Could not save shipment.", "error");
    } finally {
      setSavingManual(false);
    }
  };

  const addr = liveOrder.shipping_address;

  return (
    <div className={embedded ? "pt-1" : "rounded-2xl border border-line/80 bg-surface p-4 sm:p-5"}>
      {!embedded && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-line/60 pb-3">
          <div className="flex flex-wrap items-center gap-2 text-body-sm">
            <span className="font-semibold text-ink">{liveOrder.order_number}</span>
            <span className="text-muted">·</span>
            <span className="tabular font-medium text-ink">{inr(liveOrder.total_inr)}</span>
            <span className="rounded-full bg-subtle px-2.5 py-0.5 text-[0.6875rem] font-medium text-ink-soft uppercase">
              {liveOrder.payment_method}
            </span>
            {liveOrder.customer_name && <span className="text-caption text-muted">· {liveOrder.customer_name}</span>}
          </div>
          <Link
            href={`/admin/orders/${liveOrder.id}`}
            className="inline-flex items-center gap-1 rounded-full bg-subtle px-3 py-1 text-caption font-medium text-ink transition-colors hover:bg-hair"
          >
            Open Full Order <ArrowUpRight className="size-3.5" aria-hidden />
          </Link>
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)] lg:gap-0">
        {/* Left column: Products + Address */}
        <div className="flex flex-col gap-3 border-b border-dashed border-[var(--pm-paper-border)] pb-5 lg:border-b-0 lg:border-r lg:pb-0 lg:pr-5">
          <div className="rounded-2xl border border-[var(--pm-board-mat-border)] bg-page/70 p-3.5">
            <p className="mb-2.5 flex items-center gap-1.5 text-[0.6875rem] font-semibold uppercase tracking-[0.06em] text-muted">
              <Package className="size-3.5" aria-hidden />
              Products ({items.length})
            </p>
            {loadingDetails && items.length === 0 ? (
              <p className="text-caption text-muted">Loading items…</p>
            ) : items.length === 0 ? (
              <p className="text-caption text-muted">No item details.</p>
            ) : (
              <div className="divide-y divide-line/60">
                {items.map((item, i) => {
                  const meta = productMetaByKey
                    ? (item.product_id ? productMetaByKey.get(item.product_id) : undefined) ??
                      (item.slug ? productMetaByKey.get(item.slug) : undefined)
                    : undefined;
                  const specs = resolveOrderItemSpecs(item, meta);
                  return (
                    <div key={item.id ?? `${item.sku ?? item.name}-${i}`} className="flex items-start gap-2.5 py-2.5 first:pt-0 last:pb-0">
                      {specs.thumbSrc && (
                        /* eslint-disable-next-line @next/next/no-img-element */
                        <img
                          src={specs.thumbSrc}
                          alt={item.name}
                          referrerPolicy="no-referrer"
                          className="size-10 shrink-0 rounded-lg bg-white object-contain p-0.5 ring-1 ring-line/60"
                        />
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-baseline gap-1.5">
                          <span className="text-caption font-semibold text-ink">{item.name}</span>
                          <span className="tabular rounded-full bg-surface px-1.5 py-0.5 text-[0.6875rem] font-semibold text-ink ring-1 ring-line/60">
                            ×{item.quantity}
                          </span>
                        </div>
                        <div className="mt-1">
                          <OrderItemSpecBadges specs={specs} compact />
                        </div>
                        {item.sku && <p className="mt-0.5 font-mono text-[0.6875rem] text-muted">{item.sku}</p>}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {addr && (
            <div className="rounded-2xl border border-[var(--pm-board-mat-border)] bg-page/70 p-3.5 text-caption">
              <p className="mb-1 flex items-center gap-1.5 text-[0.6875rem] font-semibold uppercase tracking-[0.06em] text-muted">
                <MapPin className="size-3.5" aria-hidden />
                Delivery Address
              </p>
              <p className="font-medium text-ink">
                {addr.recipientName || addr.recipient_name || liveOrder.customer_name || "Customer"}
              </p>
              {addr.line1 && <p className="text-ink-soft">{addr.line1}{addr.line2 ? `, ${addr.line2}` : ""}</p>}
              <p className="text-ink-soft">
                {[addr.city, addr.state].filter(Boolean).join(", ")} {addr.pincode}
              </p>
              {(addr.phone || liveOrder.phone) && (
                <p className="mt-0.5 text-muted">Phone: {addr.phone || liveOrder.phone}</p>
              )}
            </div>
          )}
        </div>

        {/* Right column: Packing Flow + Auto-3PL / Manual Shipping */}
        <div className="min-w-0 lg:pl-5">
          <OrderFulfilmentModeCard
            orderId={liveOrder.id}
            orderStatus={liveOrder.status}
            fulfilmentMode={liveOrder.fulfilment_mode}
            autoDispatchState={liveOrder.auto_dispatch_state}
            autoDispatchEligibleAt={liveOrder.auto_dispatch_eligible_at}
            autoDispatchError={liveOrder.auto_dispatch_error}
            effectiveMode={effectiveMode}
            hasActiveShipment={hasBookedShipment}
            hasPendingOrderSync={hasPendingOrderSync}
            onReload={handleReload}
          />

          <Order3plDispatchPanel
            orderId={liveOrder.id}
            orderStatus={liveOrder.status}
            deliveryPincode={addr?.pincode}
            shipments={shipments}
            initialOrderSync={orderSync}
            showRatePicker={!hasBookedShipment && !ship.id}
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
              void rpc("admin_delete_shipment", { p_shipment_id: shipmentId })
                .then(() => {
                  toast.push("Shipment removed.", "success");
                  handleReload();
                })
                .catch((e: Error) => toast.push(e.message, "error"))
            }
            onReload={handleReload}
          />

          {canEditManualForm && (
            <form
              onSubmit={(e) => void saveManualShipment(e)}
              className="mt-3 grid gap-3 rounded-2xl border border-line/80 bg-page/60 p-4 sm:grid-cols-2"
            >
              <h4 className="text-body-sm font-semibold text-ink sm:col-span-2">
                {ship.id ? "Update shipment tracking" : "Manual courier & tracking"}
              </h4>
              <Pick
                label="Courier"
                value={ship.carrier_id}
                onChange={(v) => setShip({ ...ship, carrier_id: v })}
                options={(carriers.length ? carriers : [{ id: "delhivery", name: "Delhivery" }, { id: "bluedart", name: "Blue Dart" }]).map((c) => [c.id, c.name] as [string, string])}
              />
              <Input
                label="Custom courier name"
                value={ship.carrier_name}
                onChange={(e) => setShip({ ...ship, carrier_name: e.target.value })}
                placeholder="Optional"
              />
              <Input
                label="Tracking / AWB number"
                value={ship.tracking_number}
                onChange={(e) => setShip({ ...ship, tracking_number: e.target.value })}
                required={!ship.tracking_url.trim()}
              />
              <Input
                label="Tracking URL"
                value={ship.tracking_url}
                onChange={(e) => setShip({ ...ship, tracking_url: e.target.value })}
                placeholder="https://"
              />
              <Pick
                label="Shipment status"
                value={ship.status}
                onChange={(v) => setShip({ ...ship, status: v })}
                options={SHIP_STATUS.map((st) => [st, st.replace(/_/g, " ")] as [string, string])}
              />
              <Input
                label="Customer note"
                value={ship.note}
                onChange={(e) => setShip({ ...ship, note: e.target.value })}
                placeholder="Optional"
              />
              <div className="flex flex-wrap gap-2 sm:col-span-2">
                <Button type="submit" size="sm" loading={savingManual} className="rounded-full px-5">
                  {ship.id ? "Save tracking" : "Save & Dispatch"}
                </Button>
                {ship.id && (
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    className="rounded-full"
                    onClick={() => setShip({ ...BLANK_SHIP })}
                  >
                    Cancel
                  </Button>
                )}
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
