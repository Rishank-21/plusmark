"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Check,
  ChevronDown,
  Edit3,
  FileText,
  PackagePlus,
  Printer,
  RefreshCw,
  ScrollText,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Truck,
  XCircle
} from "lucide-react";
import { adminFetchJson, openShipmentDocumentAsAdmin, type ShipmentDocType } from "@/components/admin/logistics-client";
import { Pill, statusTone } from "@/components/admin/kit";
import { Button } from "@/components/ui/Button";
import { db, inr, when } from "@/lib/backend/admin";
import {
  normalizeShiprocketOrderSync,
  shiprocketOrderSyncKey,
  type LogisticsProviderId,
  type ParcelDimensions,
  type ProviderQuoteError,
  type ServiceabilityQuote,
  type ShiprocketOrderSyncRecord,
  type TrackingCheckpoint
} from "@/lib/logistics/types";
import { classNames } from "@/lib/format";
import { useToast } from "@/state/toast";

export interface ShipmentRowLite {
  id: string;
  carrier_id?: string | null;
  carrier_name?: string | null;
  service_name?: string | null;
  provider?: string | null;
  provider_order_id?: string | null;
  provider_shipment_id?: string | null;
  tracking_number?: string | null;
  tracking_url?: string | null;
  label_url?: string | null;
  manifest_url?: string | null;
  status: string;
  shipped_at?: string | null;
  eta_from?: string | null;
  eta_to?: string | null;
  note?: string | null;
  pickup_token?: string | null;
  weight_grams?: number | null;
  length_cm?: number | null;
  breadth_cm?: number | null;
  height_cm?: number | null;
  shipping_cost_inr?: number | null;
  last_tracked_at?: string | null;
  rto_requested_at?: string | null;
  rto_reason?: string | null;
  rto_provider_status?: string | null;
  tracking_events?: TrackingCheckpoint[] | null;
  provider_payload?: Record<string, unknown> | null;
}

type QuoteSortMode = "cheapest" | "fastest" | "rating";

/**
 * Single unified view of all shipments on an order (manual + 3PL), plus an
 * interactive Shiprocket / 3PL courier partner selector and real PDF label/invoice actions.
 */
export function Order3plDispatchPanel({
  orderId,
  orderStatus,
  deliveryPincode,
  shipments,
  initialOrderSync = null,
  showRatePicker = true,
  onEditShipment,
  onDeleteShipment,
  onReload
}: {
  orderId: string;
  orderStatus: string;
  deliveryPincode?: string;
  shipments: ShipmentRowLite[];
  initialOrderSync?: ShiprocketOrderSyncRecord | null;
  showRatePicker?: boolean;
  onEditShipment?: (shipment: ShipmentRowLite) => void;
  onDeleteShipment?: (shipmentId: string) => void;
  onReload: () => void;
}) {
  const toast = useToast();
  const canBook = ["ready_to_dispatch", "processing", "dispatched"].includes(orderStatus);
  const canSyncOrderOnly = ![
    "cancelled",
    "delivered",
    "return_requested",
    "returned",
    "refund_processing",
    "refunded",
    "payment_pending",
    "payment_failed"
  ].includes(orderStatus);

  const [fetchedOrderSync, setFetchedOrderSync] = useState<ShiprocketOrderSyncRecord | null>(initialOrderSync);

  useEffect(() => {
    setFetchedOrderSync(initialOrderSync ?? null);
  }, [initialOrderSync]);

  useEffect(() => {
    if (!orderId) return;
    let alive = true;
    void (async () => {
      try {
        const { data } = await db()
          .from("site_content")
          .select("value")
          .eq("key", shiprocketOrderSyncKey(orderId))
          .maybeSingle();
        if (!alive) return;
        setFetchedOrderSync(data?.value ? normalizeShiprocketOrderSync(data.value) : null);
      } catch {
        /* ignore */
      }
    })();
    return () => {
      alive = false;
    };
  }, [orderId, shipments.length]);

  const hasAnyShiprocketRow =
    Boolean(fetchedOrderSync) || shipments.some((s) => s.status !== "failed" && s.provider === "shiprocket");
  const pendingShiprocketOrder = shipments.find(
    (s) => s.status === "pending" && !s.tracking_number && s.provider === "shiprocket"
  );
  const activeOrderSync = pendingShiprocketOrder ? null : fetchedOrderSync;

  const [pickerOpen, setPickerOpen] = useState(false);
  const [weightKg, setWeightKg] = useState("3.5");
  const [lengthCm, setLengthCm] = useState("95");
  const [breadthCm, setBreadthCm] = useState("65");
  const [heightCm, setHeightCm] = useState("8");
  const [schedulePickup, setSchedulePickup] = useState(true);
  const [loadingRates, setLoadingRates] = useState(false);
  const [bookingKey, setBookingKey] = useState<string | null>(null);
  const [syncingId, setSyncingId] = useState<string | null>(null);
  const [cancellingId, setCancellingId] = useState<string | null>(null);
  const [downloadingDoc, setDownloadingDoc] = useState<string | null>(null);

  const [quotes, setQuotes] = useState<ServiceabilityQuote[]>([]);
  const [quoteErrors, setQuoteErrors] = useState<ProviderQuoteError[]>([]);
  const [selectedQuoteKey, setSelectedQuoteKey] = useState<string | null>(null);
  const [quoteSort, setQuoteSort] = useState<QuoteSortMode>("cheapest");
  const [courierFilter, setCourierFilter] = useState("");
  const [realBookingByProvider, setRealBookingByProvider] = useState<Record<string, boolean>>({});
  const [pincodeInfo, setPincodeInfo] = useState<{
    postcode: string;
    city: string | null;
    state: string | null;
    serviceable: boolean;
    codAvailable: boolean;
    source: string;
  } | null>(null);
  const [selectionHint, setSelectionHint] = useState<string | null>(null);
  const [expandedScanId, setExpandedScanId] = useState<string | null>(null);

  const buildParcel = (): ParcelDimensions => ({
    weightGrams: Math.max(200, Math.round((Number(weightKg) || 1) * 1000)),
    lengthCm: Math.max(10, Number(lengthCm) || 40),
    breadthCm: Math.max(10, Number(breadthCm) || 30),
    heightCm: Math.max(2, Number(heightCm) || 8)
  });

  const checkRates = async (useCustomParcel = false) => {
    setLoadingRates(true);
    setPickerOpen(true);
    try {
      const res = await adminFetchJson<{
        parcel: ParcelDimensions;
        pincodeInfo?: typeof pincodeInfo;
        recommendedSelection?: { selected?: ServiceabilityQuote | null; reason?: string };
        realBookingByProvider?: Record<string, boolean>;
        quotes: ServiceabilityQuote[];
        errors: ProviderQuoteError[];
      }>("/api/admin/logistics/rates", {
        method: "POST",
        body: JSON.stringify(useCustomParcel ? { orderId, parcel: buildParcel() } : { orderId })
      });
      if (res.parcel && !useCustomParcel) {
        setWeightKg((res.parcel.weightGrams / 1000).toFixed(2));
        setLengthCm(String(res.parcel.lengthCm));
        setBreadthCm(String(res.parcel.breadthCm));
        setHeightCm(String(res.parcel.heightCm));
      }
      setPincodeInfo(res.pincodeInfo ?? null);
      setRealBookingByProvider(res.realBookingByProvider ?? {});
      setSelectionHint(
        res.recommendedSelection?.selected
          ? `Recommended (${res.recommendedSelection.reason}): ${res.recommendedSelection.selected.courierName} @ ${inr(res.recommendedSelection.selected.rateInr)}`
          : null
      );
      const nextQuotes = res.quotes ?? [];
      setQuotes(nextQuotes);
      setQuoteErrors(res.errors ?? []);
      const defaultPick = res.recommendedSelection?.selected ?? nextQuotes[0] ?? null;
      setSelectedQuoteKey(defaultPick ? `${defaultPick.provider}:${defaultPick.courierCode}` : null);
      if (nextQuotes.length === 0 && (res.errors ?? []).length === 0) {
        toast.push("No serviceable courier quotes returned for this PIN.", "info");
      }
    } catch (e) {
      toast.push(e instanceof Error ? e.message : "Could not load rates.", "error");
    } finally {
      setLoadingRates(false);
    }
  };

  const togglePicker = () => {
    const nextOpen = !pickerOpen;
    setPickerOpen(nextOpen);
    if (nextOpen && quotes.length === 0 && !loadingRates) {
      void checkRates(false);
    }
  };

  const sortedQuotes = useMemo(() => {
    const q = courierFilter.trim().toLowerCase();
    const list = quotes.filter((item) =>
      !q
        ? true
        : `${item.courierName} ${item.providerName} ${item.serviceName}`.toLowerCase().includes(q)
    );
    return [...list].sort((a, b) => {
      if (quoteSort === "fastest") {
        return (a.estimatedDays ?? 99) - (b.estimatedDays ?? 99) || (a.rateInr || 999999) - (b.rateInr || 999999);
      }
      if (quoteSort === "rating") {
        return (b.rating ?? 0) - (a.rating ?? 0) || (a.rateInr || 999999) - (b.rateInr || 999999);
      }
      return (a.rateInr || 999999) - (b.rateInr || 999999);
    });
  }, [quotes, quoteSort, courierFilter]);

  const selectedQuote = useMemo(
    () => quotes.find((q) => `${q.provider}:${q.courierCode}` === selectedQuoteKey) ?? null,
    [quotes, selectedQuoteKey]
  );

  const bookCourier = async (provider: LogisticsProviderId, courierCode?: string, serviceName?: string) => {
    const key = `${provider}:${courierCode ?? "default"}`;
    setBookingKey(key);
    try {
      const res = await adminFetchJson<{ ok: boolean; mode: string; booked: { awb: string; carrierName: string; raw?: { sandbox?: boolean } } }>(
        "/api/admin/logistics/book",
        {
          method: "POST",
          body: JSON.stringify({
            orderId,
            provider,
            courierCode,
            serviceName,
            parcel: buildParcel(),
            schedulePickup,
            ...(pendingShiprocketOrder?.id && provider === "shiprocket" ? { shipmentId: pendingShiprocketOrder.id } : {})
          })
        }
      );
      const isSandboxBook = res.booked?.raw?.sandbox === true;
      toast.push(
        isSandboxBook
          ? `Sandbox simulated ${res.booked.carrierName} · Test AWB ${res.booked.awb}`
          : `LIVE Booked ${res.booked.carrierName} · AWB ${res.booked.awb}`,
        "success"
      );
      setQuotes([]);
      setSelectedQuoteKey(null);
      setPickerOpen(false);
      setFetchedOrderSync(null);
      onReload();
    } catch (e) {
      toast.push(e instanceof Error ? e.message : "Could not book courier.", "error");
    } finally {
      setBookingKey(null);
    }
  };

  const pushOrderOnlyToShiprocket = async () => {
    const key = "shiprocket:order_only";
    setBookingKey(key);
    try {
      const res = await adminFetchJson<{
        ok: boolean;
        orderOnly?: boolean;
        orderSync?: ShiprocketOrderSyncRecord;
        mode: string;
        booked: { providerOrderId?: string | null; carrierName: string; raw?: { sandbox?: boolean } };
      }>("/api/admin/logistics/book", {
        method: "POST",
        body: JSON.stringify({
          orderId,
          provider: "shiprocket",
          orderOnly: true,
          parcel: buildParcel()
        })
      });
      if (res.orderSync) setFetchedOrderSync(res.orderSync);
      const isSandboxSync = res.booked?.raw?.sandbox === true;
      toast.push(
        isSandboxSync
          ? `Sandbox simulated Shiprocket Orders Tab (#${res.booked.providerOrderId || "test"}). Switch Shiprocket to Live mode to view in your real Shiprocket Orders tab.`
          : `Pushed to Shiprocket Orders tab (#${res.booked.providerOrderId || "created"}) — accept & generate AWB inside Shiprocket or assign here later.`,
        "success"
      );
      setPickerOpen(false);
      onReload();
    } catch (e) {
      toast.push(e instanceof Error ? e.message : "Could not push order to Shiprocket.", "error");
    } finally {
      setBookingKey(null);
    }
  };

  const syncPendingShiprocketOrder = async () => {
    setSyncingId("order_only_sync");
    try {
      const res = await adminFetchJson<{
        tracked: { status: string; activity: string; awbAssigned?: boolean; awb?: string | null };
      }>("/api/admin/logistics/track", {
        method: "POST",
        body: JSON.stringify({ orderId })
      });
      if (res.tracked.awbAssigned) {
        setFetchedOrderSync(null);
        toast.push(`Synced AWB ${res.tracked.awb || ""} from Shiprocket — order marked dispatched!`, "success");
      } else {
        toast.push(res.tracked.activity || "Still waiting in Shiprocket Orders tab (no AWB yet).", "info");
      }
      onReload();
    } catch (e) {
      toast.push(e instanceof Error ? e.message : "Could not sync from Shiprocket.", "error");
    } finally {
      setSyncingId(null);
    }
  };

  const cancelPendingShiprocketOrder = async () => {
    if (!activeOrderSync) return;
    if (!window.confirm(`Cancel synced Shiprocket Order #${activeOrderSync.providerOrderId || activeOrderSync.orderNumber}?`)) {
      return;
    }
    setCancellingId("order_only_cancel");
    try {
      const res = await adminFetchJson<{ activity?: string }>("/api/admin/logistics/cancel", {
        method: "POST",
        body: JSON.stringify({ orderId, mode: "cancel" })
      });
      setFetchedOrderSync(null);
      toast.push(res.activity || "Synced Shiprocket order cancelled.", "success");
      onReload();
    } catch (e) {
      toast.push(e instanceof Error ? e.message : "Could not cancel synced Shiprocket order.", "error");
    } finally {
      setCancellingId(null);
    }
  };

  const downloadDoc = async (shipmentId: string, docType: ShipmentDocType) => {
    const key = `${shipmentId}:${docType}`;
    setDownloadingDoc(key);
    try {
      const result = await openShipmentDocumentAsAdmin(shipmentId, docType);
      if (result.kind === "pdf" && result.filename) {
        toast.push(`Downloaded ${result.filename}`, "success");
      } else if (result.kind === "store_invoice") {
        toast.push("Opened Plusmark GST invoice (no carrier invoice in sandbox mode).", "info");
      }
    } catch (e) {
      toast.push(e instanceof Error ? e.message : "Could not download document.", "error");
    } finally {
      setDownloadingDoc(null);
    }
  };

  const syncTrack = async (shipmentId: string) => {
    setSyncingId(shipmentId);
    try {
      const res = await adminFetchJson<{ tracked: { status: string; activity: string; location: string | null } }>(
        "/api/admin/logistics/track",
        {
          method: "POST",
          body: JSON.stringify({ shipmentId })
        }
      );
      toast.push(`Updated: ${res.tracked.status.replace(/_/g, " ")} — ${res.tracked.activity}`, "success");
      onReload();
    } catch (e) {
      toast.push(e instanceof Error ? e.message : "Could not sync tracking.", "error");
    } finally {
      setSyncingId(null);
    }
  };

  const cancelAwb = async (shipmentId: string, awb?: string | null, mode: "cancel" | "rto" = "cancel") => {
    const label = mode === "rto" ? `Signal RTO (Return to Origin) for ${awb || "this shipment"}?` : `Cancel AWB ${awb || ""}?`;
    if (!window.confirm(label)) return;
    setCancellingId(shipmentId);
    try {
      const res = await adminFetchJson<{ activity?: string }>("/api/admin/logistics/cancel", {
        method: "POST",
        body: JSON.stringify({ shipmentId, mode })
      });
      toast.push(res.activity || (mode === "rto" ? "RTO signalled to courier." : "Shipment cancelled."), "success");
      onReload();
    } catch (e) {
      toast.push(e instanceof Error ? e.message : "Cancel / RTO failed.", "error");
    } finally {
      setCancellingId(null);
    }
  };

  const hasAnyLiveBookQuote = quotes.some((q) => realBookingByProvider[q.provider]);

  return (
    <div className="flex flex-col gap-3">
      {activeOrderSync && (
        <div className="rounded-2xl border border-[var(--pm-board-mat-border)] bg-surface p-4 shadow-[0_1px_4px_rgba(12,74,110,0.035)]">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-col gap-1">
              <div className="flex flex-wrap items-center gap-2 text-body-sm">
                <span className="font-semibold text-ink">{activeOrderSync.carrierName}</span>
                <Pill tone="amber">Order Tab · No AWB</Pill>
                <Pill tone={activeOrderSync.sandbox ? "grey" : "green"}>
                  {activeOrderSync.sandbox ? "Sandbox" : "Live 3PL"}
                </Pill>
              </div>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-caption text-muted">
                {activeOrderSync.providerOrderId && (
                  <span>
                    Shiprocket Order: <span className="font-mono font-medium text-ink">#{activeOrderSync.providerOrderId}</span>
                  </span>
                )}
                {activeOrderSync.providerShipmentId && (
                  <span>
                    Shipment: <span className="font-mono text-ink">#{activeOrderSync.providerShipmentId}</span>
                  </span>
                )}
                <span>Synced {when(activeOrderSync.syncedAt)}</span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <Button
                type="button"
                size="sm"
                variant="secondary"
                className="h-8 rounded-full px-3 text-caption"
                loading={syncingId === "order_only_sync"}
                disabled={Boolean(syncingId)}
                onClick={() => void syncPendingShiprocketOrder()}
              >
                <RefreshCw className="size-3" aria-hidden />
                Sync AWB from Shiprocket
              </Button>
              <Button
                type="button"
                size="sm"
                variant="quiet"
                className="h-8 rounded-full px-2.5 text-caption text-danger"
                loading={cancellingId === "order_only_cancel"}
                disabled={Boolean(cancellingId)}
                onClick={() => void cancelPendingShiprocketOrder()}
              >
                <XCircle className="size-3" aria-hidden />
                Cancel in Shiprocket
              </Button>
            </div>
          </div>
        </div>
      )}

      {shipments.length > 0 && (
        <div className="flex flex-col divide-y divide-dashed divide-[var(--pm-paper-border)] overflow-hidden rounded-2xl border border-[var(--pm-board-mat-border)] bg-surface shadow-[0_1px_4px_rgba(12,74,110,0.035)]">
          {shipments.map((s) => {
            const scans = Array.isArray(s.tracking_events) ? s.tracking_events : [];
            const isExpanded = expandedScanId === s.id;
            const is3pl = Boolean(s.provider && s.provider !== "manual");
            const isOrderTabSync = Boolean(is3pl && s.status === "pending" && !s.tracking_number);
            const payload = s.provider_payload && typeof s.provider_payload === "object" ? s.provider_payload : {};
            const isSandbox = payload.sandbox === true || /\(sandbox\)/i.test(s.carrier_name ?? "");
            return (
              <div key={s.id} className="p-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-col gap-1">
                    <div className="flex flex-wrap items-center gap-2 text-body-sm">
                      <span className="font-semibold text-ink">{s.carrier_name || "Courier"}</span>
                      <Pill tone={isOrderTabSync ? "amber" : statusTone(s.status)}>
                        {isOrderTabSync ? "Order Tab · No AWB" : s.status.replace(/_/g, " ")}
                      </Pill>
                      {is3pl && <Pill tone={isSandbox ? "grey" : "green"}>{isSandbox ? "Sandbox" : "Live 3PL"}</Pill>}
                      {s.service_name && <span className="text-caption text-muted">{s.service_name}</span>}
                    </div>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-caption text-muted">
                      {s.provider_order_id && (
                        <span>
                          Order ID: <span className="font-mono font-medium text-ink">#{s.provider_order_id}</span>
                        </span>
                      )}
                      {s.provider_shipment_id && (
                        <span>
                          Shipment ID: <span className="font-mono text-ink">#{s.provider_shipment_id}</span>
                        </span>
                      )}
                      {s.tracking_number && (
                        <span>
                          AWB:{" "}
                          {s.tracking_url ? (
                            <a
                              href={s.tracking_url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="font-mono font-semibold text-ink underline underline-offset-4"
                            >
                              {s.tracking_number}
                            </a>
                          ) : (
                            <span className="font-mono font-semibold text-ink">{s.tracking_number}</span>
                          )}
                        </span>
                      )}
                      {s.shipped_at && <span>Shipped {when(s.shipped_at)}</span>}
                      {s.eta_from && (
                        <span>
                          ETA {s.eta_from}
                          {s.eta_to ? ` – ${s.eta_to}` : ""}
                        </span>
                      )}
                      {s.pickup_token && <span>Pickup {s.pickup_token}</span>}
                      {s.shipping_cost_inr != null && <span>Freight {inr(s.shipping_cost_inr)}</span>}
                      {s.rto_requested_at && (
                        <span className="font-medium text-amber-800">RTO signalled {when(s.rto_requested_at)}</span>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {(s.tracking_number || (s.provider === "shiprocket" && s.provider_order_id)) && is3pl && (
                      <Button
                        size="sm"
                        variant="secondary"
                        className="h-8 rounded-full px-3 text-caption"
                        loading={syncingId === s.id}
                        disabled={syncingId === s.id}
                        onClick={() => void syncTrack(s.id)}
                      >
                        <RefreshCw className="size-3" aria-hidden />
                        {isOrderTabSync ? "Sync AWB from Shiprocket" : "Sync Track"}
                      </Button>
                    )}
                    {is3pl && (
                      <>
                        {s.tracking_number && (
                          <Button
                            size="sm"
                            variant="secondary"
                            className="h-8 rounded-full px-3 text-caption"
                            loading={downloadingDoc === `${s.id}:label`}
                            disabled={Boolean(downloadingDoc)}
                            onClick={() => void downloadDoc(s.id, "label")}
                          >
                            <Printer className="size-3" aria-hidden />
                            {isSandbox ? "Test Label" : "Label PDF"}
                          </Button>
                        )}
                        <Button
                          size="sm"
                          variant="secondary"
                          className="h-8 rounded-full px-3 text-caption"
                          loading={downloadingDoc === `${s.id}:invoice`}
                          disabled={Boolean(downloadingDoc)}
                          onClick={() => void downloadDoc(s.id, "invoice")}
                        >
                          <FileText className="size-3" aria-hidden />
                          {isSandbox ? "Order Invoice" : "SR Invoice PDF"}
                        </Button>
                        {s.tracking_number && !isSandbox && (
                          <Button
                            size="sm"
                            variant="quiet"
                            className="h-8 rounded-full px-2.5 text-caption"
                            loading={downloadingDoc === `${s.id}:manifest`}
                            disabled={Boolean(downloadingDoc)}
                            onClick={() => void downloadDoc(s.id, "manifest")}
                          >
                            <ScrollText className="size-3" aria-hidden />
                            Manifest
                          </Button>
                        )}
                      </>
                    )}
                    {scans.length > 0 && (
                      <Button
                        size="sm"
                        variant="quiet"
                        className="h-8 rounded-full px-2.5 text-caption"
                        onClick={() => setExpandedScanId(isExpanded ? null : s.id)}
                      >
                        {isExpanded ? "Hide scans" : `Scans (${scans.length})`}
                      </Button>
                    )}
                    {onEditShipment && (
                      <Button
                        size="sm"
                        variant="secondary"
                        className="h-8 rounded-full px-3 text-caption"
                        onClick={() => onEditShipment(s)}
                      >
                        <Edit3 className="size-3" aria-hidden />
                        Edit
                      </Button>
                    )}
                    {!["delivered", "failed", "returned"].includes(s.status) && (
                      <Button
                        size="sm"
                        variant="quiet"
                        className="h-8 rounded-full px-2.5 text-caption text-danger"
                        loading={cancellingId === s.id}
                        disabled={cancellingId === s.id}
                        onClick={() =>
                          void cancelAwb(
                            s.id,
                            s.tracking_number,
                            ["dispatched", "in_transit", "out_for_delivery"].includes(s.status) ? "rto" : "cancel"
                          )
                        }
                      >
                        <XCircle className="size-3" aria-hidden />
                        {["dispatched", "in_transit", "out_for_delivery"].includes(s.status)
                          ? is3pl
                            ? "Signal RTO"
                            : "Mark RTO"
                          : "Cancel AWB"}
                      </Button>
                    )}
                    {onDeleteShipment && (
                      <Button
                        size="sm"
                        variant="quiet"
                        className="h-8 rounded-full px-2.5 text-caption text-muted hover:text-danger"
                        onClick={() => onDeleteShipment(s.id)}
                      >
                        <Trash2 className="size-3" aria-hidden />
                        Remove
                      </Button>
                    )}
                  </div>
                </div>

                {isExpanded && scans.length > 0 && (
                  <ul className="mt-3 space-y-1.5 border-t border-dashed border-[var(--pm-paper-border)] pt-3 text-caption">
                    {scans.map((sc, i) => (
                      <li key={i} className="flex flex-wrap items-baseline justify-between gap-2">
                        <span className="font-medium text-ink">
                          {sc.activity}
                          {sc.location ? <span className="text-muted"> · {sc.location}</span> : null}
                        </span>
                        <span className="text-[0.6875rem] text-muted">{new Date(sc.at).toLocaleString("en-IN")}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            );
          })}
        </div>
      )}

      {!canBook && canSyncOrderOnly && showRatePicker && !hasAnyShiprocketRow && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-dashed border-[var(--pm-paper-border)] bg-[var(--pm-paper-soft)]/70 px-4 py-3">
          <div>
            <p className="text-caption font-semibold text-ink">Amazon-style option: Push to Shiprocket Orders tab now</p>
            <p className="text-[0.6875rem] text-muted">
              Sends this order into Shiprocket without assigning AWB or deducting courier balance — accept &amp; label inside Shiprocket, or book here at Ready to dispatch.
            </p>
          </div>
          <Button
            type="button"
            size="sm"
            variant="secondary"
            loading={bookingKey === "shiprocket:order_only"}
            disabled={Boolean(bookingKey)}
            onClick={() => void pushOrderOnlyToShiprocket()}
            className="h-8 rounded-full px-3.5 text-caption"
          >
            Push Order Only (Shiprocket)
          </Button>
        </div>
      )}

      {canBook && showRatePicker && (
        <div className="overflow-hidden rounded-2xl border border-[var(--pm-board-mat-border)] bg-surface p-3.5 shadow-[0_1px_4px_rgba(12,74,110,0.035)]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={togglePicker}
              className="inline-flex items-center gap-2 text-body-sm font-medium text-ink hover:opacity-80"
            >
              <Truck className="size-4 text-muted" aria-hidden />
              <span>
                {pendingShiprocketOrder || activeOrderSync
                  ? "Assign Courier & AWB to Synced Shiprocket Order"
                  : "Book via Shiprocket / 3PL & Choose Courier Partner"}
              </span>
              {deliveryPincode && <span className="text-caption text-muted">(PIN {deliveryPincode})</span>}
              <ChevronDown className={classNames("size-4 text-muted transition-transform", pickerOpen && "rotate-180")} aria-hidden />
            </button>
            <div className="flex flex-wrap items-center gap-2">
              {!pickerOpen && (
                <>
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    loading={loadingRates}
                    onClick={() => void checkRates(false)}
                    className="h-8 rounded-full px-3 text-caption"
                  >
                    {pendingShiprocketOrder || activeOrderSync ? "Assign Courier Here" : "Choose Courier"}
                  </Button>
                  {!hasAnyShiprocketRow && (
                    <Button
                      type="button"
                      size="sm"
                      variant="quiet"
                      loading={bookingKey === "shiprocket:order_only"}
                      disabled={Boolean(bookingKey)}
                      onClick={() => void pushOrderOnlyToShiprocket()}
                      className="h-8 rounded-full px-3 text-caption"
                    >
                      Push Order Only (No AWB)
                    </Button>
                  )}
                </>
              )}
              <Link href="/admin/logistics?tab=settings" className="text-caption text-muted underline underline-offset-4 hover:text-ink">
                3PL settings
              </Link>
            </div>
          </div>

          {pickerOpen && (
            <div className="mt-3 flex flex-col gap-3 border-t border-dashed border-[var(--pm-paper-border)] pt-3">
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-5">
                <label className="flex flex-col gap-1">
                  <span className="text-[0.6875rem] font-medium text-muted">Weight (kg)</span>
                  <input
                    type="number"
                    step="0.1"
                    value={weightKg}
                    onChange={(e) => setWeightKg(e.target.value)}
                    className="h-9 rounded-xl border border-line-strong bg-surface px-2.5 text-caption"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="text-[0.6875rem] font-medium text-muted">Length (cm)</span>
                  <input
                    type="number"
                    value={lengthCm}
                    onChange={(e) => setLengthCm(e.target.value)}
                    className="h-9 rounded-xl border border-line-strong bg-surface px-2.5 text-caption"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="text-[0.6875rem] font-medium text-muted">Breadth (cm)</span>
                  <input
                    type="number"
                    value={breadthCm}
                    onChange={(e) => setBreadthCm(e.target.value)}
                    className="h-9 rounded-xl border border-line-strong bg-surface px-2.5 text-caption"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="text-[0.6875rem] font-medium text-muted">Height (cm)</span>
                  <input
                    type="number"
                    value={heightCm}
                    onChange={(e) => setHeightCm(e.target.value)}
                    className="h-9 rounded-xl border border-line-strong bg-surface px-2.5 text-caption"
                  />
                </label>
                <label className="flex items-end gap-2 pb-2 text-caption text-ink">
                  <input
                    type="checkbox"
                    checked={schedulePickup}
                    onChange={(e) => setSchedulePickup(e.target.checked)}
                    className="accent-[rgb(var(--c-primary))]"
                  />
                  Schedule pickup
                </label>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <Button
                  type="button"
                  size="sm"
                  loading={loadingRates}
                  disabled={loadingRates}
                  onClick={() => void checkRates(true)}
                  className="rounded-full px-4"
                >
                  Refresh Live Courier Options
                </Button>

                {quotes.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <input
                      type="search"
                      value={courierFilter}
                      onChange={(e) => setCourierFilter(e.target.value)}
                      placeholder="Filter courier (e.g. Xpressbees)..."
                      className="h-8 w-48 rounded-full border border-line bg-page px-3 text-caption text-ink placeholder:text-muted focus:border-ink focus:outline-none"
                    />
                    {(
                      [
                        ["cheapest", "Cheapest"],
                        ["fastest", "Fastest"],
                        ["rating", "Top Rated"]
                      ] as const
                    ).map(([m, lbl]) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setQuoteSort(m)}
                        className={classNames(
                          "h-8 rounded-full px-3 text-caption font-medium transition-colors",
                          quoteSort === m ? "bg-ink text-surface" : "bg-subtle text-muted hover:text-ink"
                        )}
                      >
                        {lbl}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {quotes.length > 0 && (
                <div
                  className={classNames(
                    "flex items-center gap-2 rounded-xl px-3 py-2 text-caption",
                    hasAnyLiveBookQuote ? "bg-amber-50 text-amber-950" : "bg-emerald-50/75 text-emerald-950"
                  )}
                >
                  {hasAnyLiveBookQuote ? (
                    <ShieldAlert className="size-4 shrink-0 text-amber-700" aria-hidden />
                  ) : (
                    <ShieldCheck className="size-4 shrink-0 text-emerald-700" aria-hidden />
                  )}
                  <span>
                    {hasAnyLiveBookQuote
                      ? "LIVE Mode active: booking places a REAL order in your courier account and generates real PDF label + invoice."
                      : "Sandbox Safe Mode active: rates above are live, and booking simulates an AWB locally without creating a real Shiprocket order."}
                  </span>
                </div>
              )}

              {(pincodeInfo || selectionHint) && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-subtle/50 px-3 py-2 text-caption">
                  {pincodeInfo && (
                    <span>
                      <strong>PIN {pincodeInfo.postcode}:</strong>{" "}
                      {[pincodeInfo.city, pincodeInfo.state].filter(Boolean).join(", ") || "India"} &middot;{" "}
                      <span className={pincodeInfo.serviceable ? "font-semibold text-emerald-700" : "font-semibold text-rose-700"}>
                        {pincodeInfo.serviceable ? "Serviceable" : "Unserviceable"}
                      </span>
                      {pincodeInfo.codAvailable ? " · COD OK" : " · Prepaid only"}
                    </span>
                  )}
                  {selectionHint && <span className="font-medium text-ink">{selectionHint}</span>}
                </div>
              )}

              {quoteErrors.length > 0 && (
                <div className="rounded-xl bg-amber-50 p-2.5 text-caption text-amber-900">
                  {quoteErrors.map((err) => (
                    <div key={err.provider}>
                      <strong>{err.providerName}:</strong> {err.error}
                    </div>
                  ))}
                </div>
              )}

              {loadingRates && quotes.length === 0 ? (
                <p className="py-4 text-center text-caption text-muted">Fetching Shiprocket &amp; 3PL courier partners…</p>
              ) : sortedQuotes.length > 0 ? (
                <>
                  <div className="overflow-x-auto rounded-xl border border-line/70">
                    <table className="w-full border-collapse text-left text-caption">
                      <thead>
                        <tr className="border-b border-line bg-subtle/40 text-[0.6875rem] uppercase tracking-[0.06em] text-muted">
                          <th className="w-8 px-3 py-2" aria-label="Pick" />
                          <th className="px-3 py-2">Courier Partner</th>
                          <th className="px-3 py-2">Rating</th>
                          <th className="px-3 py-2">ETA</th>
                          <th className="px-3 py-2">Rate</th>
                          <th className="px-3 py-2 text-right">Quick Book</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-line/60">
                        {sortedQuotes.map((q) => {
                          const bKey = `${q.provider}:${q.courierCode}`;
                          const isSelected = selectedQuoteKey === bKey;
                          const isLiveBook = Boolean(realBookingByProvider[q.provider]);
                          return (
                            <tr
                              key={bKey}
                              onClick={() => setSelectedQuoteKey(bKey)}
                              className={classNames(
                                "cursor-pointer transition-colors hover:bg-subtle/40",
                                isSelected && "bg-emerald-50/60"
                              )}
                            >
                              <td className="px-3 py-2.5">
                                <input
                                  type="radio"
                                  name={`courier-${orderId}`}
                                  checked={isSelected}
                                  onChange={() => setSelectedQuoteKey(bKey)}
                                  className="size-3.5 accent-[rgb(var(--c-primary))]"
                                />
                              </td>
                              <td className="px-3 py-2.5">
                                <div className="flex flex-wrap items-center gap-1.5 font-semibold text-ink">
                                  <span>{q.courierName}</span>
                                  {q.recommended && (
                                    <span className="inline-flex items-center gap-0.5 rounded-full bg-emerald-50 px-2 py-0.5 text-[0.625rem] font-semibold text-emerald-800">
                                      <Check className="size-3" aria-hidden /> Recommended
                                    </span>
                                  )}
                                  <Pill tone={isLiveBook ? "amber" : "blue"}>
                                    {isLiveBook ? "Live Book" : "Sandbox Safe"}
                                  </Pill>
                                </div>
                                <div className="mt-0.5 text-[0.6875rem] text-muted">
                                  {q.serviceName} · {q.codAvailable ? "COD OK" : "Prepaid"} · ID #{q.courierCode}
                                </div>
                              </td>
                              <td className="px-3 py-2.5 text-ink">{q.rating ? `${q.rating}★` : "—"}</td>
                              <td className="px-3 py-2.5 text-muted">
                                {q.estimatedDays ? `${q.estimatedDays} days` : "—"}
                                {q.etd ? ` (${q.etd})` : ""}
                              </td>
                              <td className="tabular px-3 py-2.5 font-semibold text-ink">
                                {q.rateInr > 0 ? inr(q.rateInr) : "Account contract"}
                              </td>
                              <td className="px-3 py-2.5 text-right" onClick={(e) => e.stopPropagation()}>
                                <Button
                                  type="button"
                                  size="sm"
                                  variant={isSelected ? "primary" : "secondary"}
                                  loading={bookingKey === bKey}
                                  disabled={Boolean(bookingKey)}
                                  onClick={() => void bookCourier(q.provider, q.courierCode, q.serviceName)}
                                  className="h-8 rounded-full px-3.5 text-caption"
                                >
                                  Book Partner
                                </Button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>

                  {selectedQuote && (
                    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-ink/20 bg-subtle/40 px-3.5 py-2.5">
                      <div className="text-caption">
                        <span className="text-muted">Selected partner:</span>{" "}
                        <strong className="text-ink">{selectedQuote.courierName}</strong>{" "}
                        <span className="tabular font-semibold text-ink">({inr(selectedQuote.rateInr)})</span>
                      </div>
                      <Button
                        type="button"
                        size="sm"
                        loading={bookingKey === `${selectedQuote.provider}:${selectedQuote.courierCode}`}
                        disabled={Boolean(bookingKey)}
                        onClick={() =>
                          void bookCourier(selectedQuote.provider, selectedQuote.courierCode, selectedQuote.serviceName)
                        }
                        className="rounded-full px-4"
                      >
                        <PackagePlus className="size-3.5" aria-hidden />
                        Confirm &amp; Book Selected Courier
                      </Button>
                    </div>
                  )}
                </>
              ) : null}

              <div className="flex flex-wrap items-center gap-2 border-t border-line/60 pt-2.5">
                <span className="text-[0.6875rem] text-muted">Quick auto-assign fallback:</span>
                <Button
                  type="button"
                  size="sm"
                  variant="quiet"
                  loading={bookingKey === "shiprocket:default"}
                  disabled={Boolean(bookingKey)}
                  onClick={() => void bookCourier("shiprocket")}
                  className="h-8 rounded-full px-3 text-caption"
                >
                  Auto-Pick Shiprocket
                </Button>
                {!hasAnyShiprocketRow && (
                  <Button
                    type="button"
                    size="sm"
                    variant="quiet"
                    loading={bookingKey === "shiprocket:order_only"}
                    disabled={Boolean(bookingKey)}
                    onClick={() => void pushOrderOnlyToShiprocket()}
                    className="h-8 rounded-full px-3 text-caption"
                  >
                    Push Order Only (No AWB)
                  </Button>
                )}
                <Button
                  type="button"
                  size="sm"
                  variant="quiet"
                  loading={bookingKey === "delhivery:default"}
                  disabled={Boolean(bookingKey)}
                  onClick={() => void bookCourier("delhivery", "S", "Surface")}
                  className="h-8 rounded-full px-3 text-caption"
                >
                  Delhivery Surface
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="quiet"
                  loading={bookingKey === "amazon_shipping:default"}
                  disabled={Boolean(bookingKey)}
                  onClick={() => void bookCourier("amazon_shipping")}
                  className="h-8 rounded-full px-3 text-caption"
                >
                  Amazon Shipping
                </Button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
