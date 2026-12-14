"use client";

import { useState } from "react";
import Link from "next/link";
import { Check, ChevronDown, Edit3, PackagePlus, Printer, RefreshCw, Trash2, Truck, XCircle } from "lucide-react";
import { adminFetchJson, openShipmentLabelAsAdmin } from "@/components/admin/logistics-client";
import { Pill, statusTone } from "@/components/admin/kit";
import { Button } from "@/components/ui/Button";
import { inr, when } from "@/lib/backend/admin";
import type {
  LogisticsProviderId,
  ParcelDimensions,
  ProviderQuoteError,
  ServiceabilityQuote,
  TrackingCheckpoint
} from "@/lib/logistics/types";
import { classNames } from "@/lib/format";
import { useToast } from "@/state/toast";

export interface ShipmentRowLite {
  id: string;
  carrier_id?: string | null;
  carrier_name?: string | null;
  service_name?: string | null;
  provider?: string | null;
  tracking_number?: string | null;
  tracking_url?: string | null;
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
}

/**
 * Single unified view of all shipments on an order (manual + 3PL), plus an
 * optional collapsible rate comparison & courier picker when booking in Auto-3PL mode.
 */
export function Order3plDispatchPanel({
  orderId,
  orderStatus,
  deliveryPincode,
  shipments,
  showRatePicker = true,
  onEditShipment,
  onDeleteShipment,
  onReload
}: {
  orderId: string;
  orderStatus: string;
  deliveryPincode?: string;
  shipments: ShipmentRowLite[];
  showRatePicker?: boolean;
  onEditShipment?: (shipment: ShipmentRowLite) => void;
  onDeleteShipment?: (shipmentId: string) => void;
  onReload: () => void;
}) {
  const toast = useToast();
  const canBook = ["ready_to_dispatch", "processing", "dispatched"].includes(orderStatus);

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
  const [quotes, setQuotes] = useState<ServiceabilityQuote[]>([]);
  const [quoteErrors, setQuoteErrors] = useState<ProviderQuoteError[]>([]);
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
      setSelectionHint(
        res.recommendedSelection?.selected
          ? `Auto-strategy (${res.recommendedSelection.reason}): ${res.recommendedSelection.selected.courierName} @ ${inr(res.recommendedSelection.selected.rateInr)}`
          : null
      );
      setQuotes(res.quotes ?? []);
      setQuoteErrors(res.errors ?? []);
      if ((res.quotes ?? []).length === 0 && (res.errors ?? []).length === 0) {
        toast.push("No serviceable courier quotes returned for this PIN.", "info");
      }
    } catch (e) {
      toast.push(e instanceof Error ? e.message : "Could not load rates.", "error");
    } finally {
      setLoadingRates(false);
    }
  };

  const bookCourier = async (provider: LogisticsProviderId, courierCode?: string, serviceName?: string) => {
    const key = `${provider}:${courierCode ?? "default"}`;
    setBookingKey(key);
    try {
      const res = await adminFetchJson<{ ok: boolean; mode: string; booked: { awb: string; carrierName: string } }>(
        "/api/admin/logistics/book",
        {
          method: "POST",
          body: JSON.stringify({
            orderId,
            provider,
            courierCode,
            serviceName,
            parcel: buildParcel(),
            schedulePickup
          })
        }
      );
      toast.push(`Booked ${res.booked.carrierName} · AWB ${res.booked.awb}`, "success");
      setQuotes([]);
      setPickerOpen(false);
      onReload();
    } catch (e) {
      toast.push(e instanceof Error ? e.message : "Could not book courier.", "error");
    } finally {
      setBookingKey(null);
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

  return (
    <div className="flex flex-col gap-3">
      {shipments.length > 0 && (
        <div className="flex flex-col divide-y divide-line/60 rounded-2xl border border-line/80 bg-surface">
          {shipments.map((s) => {
            const scans = Array.isArray(s.tracking_events) ? s.tracking_events : [];
            const isExpanded = expandedScanId === s.id;
            const is3pl = Boolean(s.provider && s.provider !== "manual");
            return (
              <div key={s.id} className="p-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-col gap-1">
                    <div className="flex flex-wrap items-center gap-2 text-body-sm">
                      <span className="font-semibold text-ink">{s.carrier_name || "Courier"}</span>
                      <Pill tone={statusTone(s.status)}>{s.status.replace(/_/g, " ")}</Pill>
                      {s.service_name && <span className="text-caption text-muted">{s.service_name}</span>}
                    </div>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-caption text-muted">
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
                    {s.tracking_number && is3pl && (
                      <Button
                        size="sm"
                        variant="secondary"
                        className="h-8 rounded-full px-3 text-caption"
                        loading={syncingId === s.id}
                        disabled={syncingId === s.id}
                        onClick={() => void syncTrack(s.id)}
                      >
                        <RefreshCw className="size-3" aria-hidden />
                        Sync Track
                      </Button>
                    )}
                    {is3pl && (
                      <Button
                        size="sm"
                        variant="secondary"
                        className="h-8 rounded-full px-3 text-caption"
                        onClick={() => void openShipmentLabelAsAdmin(s.id).catch((e: Error) => toast.push(e.message, "error"))}
                      >
                        <Printer className="size-3" aria-hidden />
                        Label
                      </Button>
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
                  <ul className="mt-3 space-y-1.5 border-t border-line/60 pt-3 text-caption">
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

      {canBook && showRatePicker && (
        <div className="rounded-2xl border border-line/80 bg-surface p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setPickerOpen((v) => !v)}
              className="inline-flex items-center gap-2 text-body-sm font-medium text-ink hover:opacity-80"
            >
              <Truck className="size-4 text-muted" aria-hidden />
              <span>Compare 3PL rates &amp; pick courier manually</span>
              {deliveryPincode && <span className="text-caption text-muted">(PIN {deliveryPincode})</span>}
              <ChevronDown className={classNames("size-4 text-muted transition-transform", pickerOpen && "rotate-180")} aria-hidden />
            </button>
            <Link href="/admin/logistics" className="text-caption text-muted underline underline-offset-4 hover:text-ink">
              3PL settings
            </Link>
          </div>

          {pickerOpen && (
            <div className="mt-3 flex flex-col gap-3 border-t border-line/60 pt-3">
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

              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  loading={loadingRates}
                  disabled={loadingRates}
                  onClick={() => void checkRates(true)}
                  className="rounded-full px-4"
                >
                  Check Live Rates &amp; Pincode
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  loading={bookingKey === "shiprocket:default"}
                  disabled={Boolean(bookingKey)}
                  onClick={() => void bookCourier("shiprocket")}
                  className="rounded-full"
                >
                  <PackagePlus className="size-3.5" aria-hidden />
                  Book Shiprocket
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  loading={bookingKey === "delhivery:default"}
                  disabled={Boolean(bookingKey)}
                  onClick={() => void bookCourier("delhivery", "S", "Surface")}
                  className="rounded-full"
                >
                  Book Delhivery
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  loading={bookingKey === "amazon_shipping:default"}
                  disabled={Boolean(bookingKey)}
                  onClick={() => void bookCourier("amazon_shipping")}
                  className="rounded-full"
                >
                  Book Amazon
                </Button>
              </div>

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

              {quotes.length > 0 && (
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-left text-caption">
                    <thead>
                      <tr className="border-b border-line text-[0.6875rem] uppercase tracking-[0.06em] text-muted">
                        <th className="px-3 py-2">Courier</th>
                        <th className="px-3 py-2">Mode</th>
                        <th className="px-3 py-2">ETA</th>
                        <th className="px-3 py-2">Rate</th>
                        <th className="px-3 py-2 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line/60">
                      {quotes.map((q) => {
                        const bKey = `${q.provider}:${q.courierCode}`;
                        return (
                          <tr key={bKey} className={classNames(q.recommended && "bg-subtle/50")}>
                            <td className="px-3 py-2.5">
                              <div className="flex flex-wrap items-center gap-1.5 font-semibold text-ink">
                                <span>{q.courierName}</span>
                                {q.recommended && (
                                  <span className="inline-flex items-center gap-0.5 rounded-full bg-emerald-50 px-2 py-0.5 text-[0.625rem] font-semibold text-emerald-800">
                                    <Check className="size-3" aria-hidden /> Best
                                  </span>
                                )}
                              </div>
                              <div className="text-[0.6875rem] text-muted">{q.serviceName}</div>
                            </td>
                            <td className="px-3 py-2.5">
                              <Pill tone={q.mode === "live" ? "green" : "amber"}>{q.mode === "live" ? "Live" : "Sandbox"}</Pill>
                            </td>
                            <td className="px-3 py-2.5 text-muted">
                              {q.estimatedDays ? `${q.estimatedDays} days` : "—"}
                              {q.etd ? ` (${q.etd})` : ""}
                            </td>
                            <td className="tabular px-3 py-2.5 font-semibold text-ink">
                              {q.rateInr > 0 ? inr(q.rateInr) : "Account contract"}
                            </td>
                            <td className="px-3 py-2.5 text-right">
                              <Button
                                type="button"
                                size="sm"
                                loading={bookingKey === bKey}
                                disabled={Boolean(bookingKey)}
                                onClick={() => void bookCourier(q.provider, q.courierCode, q.serviceName)}
                                className="h-8 rounded-full px-3.5 text-caption"
                              >
                                Select
                              </Button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
