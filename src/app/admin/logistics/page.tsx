"use client";

import { useCallback, useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import {
  Activity,
  Calculator,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  ExternalLink,
  KeyRound,
  Plus,
  Printer,
  RefreshCw,
  Search,
  Trash2,
  Truck,
  X,
  Zap
} from "lucide-react";
import { FulfilmentAutomationFields, describeFulfilmentStatus } from "@/components/admin/FulfilmentAutomationFields";
import { InlineOrderShippingManager } from "@/components/admin/InlineOrderShippingManager";
import { type OrderItemLineData, type OrderProductMetaData } from "@/components/admin/OrderItemSpecs";
import { type ShipmentRowLite } from "@/components/admin/Order3plDispatchPanel";
import { adminFetchJson, openShipmentLabelAsAdmin } from "@/components/admin/logistics-client";
import { AdminPageHeader } from "@/components/admin/Metrics";
import { Check as ToggleCheck, ErrorLine, Input, Loading, Pick, Pill, Section, SimpleTable, statusTone } from "@/components/admin/kit";
import { Button } from "@/components/ui/Button";
import { db, inr, when } from "@/lib/backend/admin";
import { classNames } from "@/lib/format";
import {
  BUILTIN_PROVIDER_IDS,
  LOGISTICS_PROVIDER_CATALOG,
  getProviderCatalogMeta,
  normalizeLogisticsSettings,
  slugifyProviderId,
  type BuiltinAdapterId,
  type LogisticsProviderId,
  type LogisticsSettings,
  type ProviderMode,
  type ProviderQuoteError,
  type ServiceabilityQuote
} from "@/lib/logistics/types";
import { PREPAID_CANCEL_POLICY_KEY, normalizePrepaidCancellationPolicy, type PrepaidCancellationPolicy } from "@/lib/storefront-flags";
import { lookupPincode, type PincodeResult } from "@/lib/pincode";
import { useToast } from "@/state/toast";

interface PublicProviderView {
  id: LogisticsProviderId;
  adapterType: BuiltinAdapterId;
  isCustom: boolean;
  name: string;
  tagline: string;
  enabled: boolean;
  mode: ProviderMode;
  priority: number;
  liveReady: boolean;
  credentials: Record<string, string>;
  hasSecretKeys: Record<string, boolean>;
  maskedWebhookSecret: string;
  updatedAt: string | null;
}

interface CarrierRow {
  id: string;
  name: string;
  tracking_url_template: string | null;
  active: boolean;
}

interface ConfigApiResponse {
  tableAvailable: boolean;
  settings: LogisticsSettings;
  codEnabled?: boolean;
  codFeeInr?: number;
  providers: PublicProviderView[];
  webhookBaseUrl: string;
}

interface ShippingOrderRow {
  id: string;
  order_number: string;
  customer_name?: string | null;
  email?: string | null;
  phone?: string | null;
  status: string;
  payment_method: string;
  total_inr: number;
  placed_at: string;
  fulfilment_mode?: string;
  auto_dispatch_state?: string;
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
  };
  items?: OrderItemLineData[];
}

interface ShippingShipmentRow extends ShipmentRowLite {
  order_id: string;
  created_at: string;
  orders?: ShippingOrderRow;
  items?: OrderItemLineData[];
}

interface OverviewApiResponse {
  shipments: ShippingShipmentRow[];
  webhooks: {
    id: string;
    provider: string;
    event_type: string;
    tracking_number: string | null;
    processed: boolean;
    error: string | null;
    received_at: string;
  }[];
  readyToShip: ShippingOrderRow[];
}

type ShippingTab = "orders" | "rates" | "settings";
type OrdersSubView = "ready" | "dispatched";
type SettingsSubView = "accounts" | "manual" | "warehouse";

interface NewProviderDraft {
  name: string;
  id: string;
  idTouched: boolean;
  adapterType: BuiltinAdapterId;
  tagline: string;
  enabled: boolean;
  mode: ProviderMode;
  priority: string;
  credentials: Record<string, string>;
  webhookSecret: string;
}

function emptyNewProviderDraft(nextPriority = 5): NewProviderDraft {
  return {
    name: "",
    id: "",
    idTouched: false,
    adapterType: "custom",
    tagline: "",
    enabled: true,
    mode: "sandbox",
    priority: String(nextPriority),
    credentials: {},
    webhookSecret: ""
  };
}

function AccordionCard({
  open,
  onToggle,
  title,
  subtitle,
  badges,
  actions,
  children
}: {
  open: boolean;
  onToggle: () => void;
  title: ReactNode;
  subtitle?: ReactNode;
  badges?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div
      className={classNames(
        "overflow-hidden rounded-2xl border bg-surface transition-colors",
        open ? "border-line shadow-[0_1px_2px_rgba(18,16,14,0.04)]" : "border-line/70 hover:border-line"
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-5">
        <button
          type="button"
          aria-expanded={open}
          onClick={onToggle}
          className="group flex min-w-0 flex-1 items-center gap-3 text-left focus:outline-none"
        >
          <span
            className={classNames(
              "inline-flex size-7 shrink-0 items-center justify-center rounded-full border transition-colors",
              open
                ? "border-ink bg-ink text-surface"
                : "border-line bg-subtle/60 text-ink-soft group-hover:border-ink/40 group-hover:text-ink"
            )}
            aria-hidden
          >
            {open ? <ChevronUp className="size-3.5" /> : <ChevronDown className="size-3.5" />}
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-body-sm font-medium text-ink">{title}</span>
              {badges}
            </div>
            {subtitle && <div className="mt-0.5 truncate text-caption text-muted">{subtitle}</div>}
          </div>
        </button>

        {actions && <div className="flex shrink-0 flex-wrap items-center gap-1.5">{actions}</div>}
      </div>

      {open && <div className="border-t border-line/60 bg-page/35 px-4 py-4 sm:px-5">{children}</div>}
    </div>
  );
}

export default function AdminShippingPage() {
  const toast = useToast();
  const [tab, setTab] = useState<ShippingTab>("orders");
  const [ordersView, setOrdersView] = useState<OrdersSubView>("ready");
  const [settingsView, setSettingsView] = useState<SettingsSubView>("accounts");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [config, setConfig] = useState<ConfigApiResponse | null>(null);
  const [overview, setOverview] = useState<OverviewApiResponse | null>(null);
  const [allCarriers, setAllCarriers] = useState<CarrierRow[]>([]);
  const [metaByProduct, setMetaByProduct] = useState<Map<string, OrderProductMetaData>>(() => new Map());

  // Expand / collapse & filter controls
  const [orderSearch, setOrderSearch] = useState("");
  const [expandedReadyId, setExpandedReadyId] = useState<string | null>(null);
  const [expandedShipId, setExpandedShipId] = useState<string | null>(null);
  const [showDimensions, setShowDimensions] = useState(false);
  const [expandedProvIds, setExpandedProvIds] = useState<Set<string>>(() => new Set());
  const [showWebhooks, setShowWebhooks] = useState(false);
  const [showManualForm, setShowManualForm] = useState(false);
  const [whOpen, setWhOpen] = useState<{ dispatch: boolean; warehouse: boolean; defaults: boolean }>({
    dispatch: true,
    warehouse: false,
    defaults: false
  });

  // Provider draft edits keyed by provider ID
  const [provDrafts, setProvDrafts] = useState<
    Record<
      string,
      {
        name: string;
        tagline: string;
        adapterType: BuiltinAdapterId;
        isCustom: boolean;
        enabled: boolean;
        mode: ProviderMode;
        priority: string;
        credentials: Record<string, string>;
        webhookSecret: string;
      }
    >
  >({});
  const [showAddProvider, setShowAddProvider] = useState(false);
  const [newProvDraft, setNewProvDraft] = useState<NewProviderDraft>(() => emptyNewProviderDraft());
  const [creatingProvider, setCreatingProvider] = useState(false);
  const [confirmDeleteProvId, setConfirmDeleteProvId] = useState<string | null>(null);
  const [deletingProvId, setDeletingProvId] = useState<string | null>(null);

  // Manual couriers & tracking links form
  const [manualCourier, setManualCourier] = useState({ id: "", idTouched: false, name: "", tracking_url_template: "" });
  const [savingManualCourier, setSavingManualCourier] = useState(false);

  const [settingsDraft, setSettingsDraft] = useState<LogisticsSettings>(() => normalizeLogisticsSettings(null));
  const [codEnabledDraft, setCodEnabledDraft] = useState<boolean>(true);
  const [savingProvId, setSavingProvId] = useState<string | null>(null);
  const [testingProvId, setTestingProvId] = useState<string | null>(null);
  const [provPickupMap, setProvPickupMap] = useState<
    Record<string, { pickupLocation: string; pinCode: string; city: string; state: string }[]>
  >({});
  const [savingSettings, setSavingSettings] = useState(false);

  // Rate calculator state
  const [calcPin, setCalcPin] = useState("400001");
  const [calcWeightKg, setCalcWeightKg] = useState("4.0");
  const [calcLen, setCalcLen] = useState("95");
  const [calcBre, setCalcBre] = useState("65");
  const [calcHei, setCalcHei] = useState("8");
  const [calcVal, setCalcVal] = useState("2500");
  const [calcCod, setCalcCod] = useState(false);
  const [calcLoading, setCalcLoading] = useState(false);
  const [calcResult, setCalcResult] = useState<{
    quotes: ServiceabilityQuote[];
    errors: ProviderQuoteError[];
    pinLookup: PincodeResult | null;
    pincodeInfo?: { city: string | null; state: string | null; serviceable: boolean; codAvailable: boolean; source: string } | null;
    recommendedSelection?: { selected?: ServiceabilityQuote | null; reason?: string } | null;
  } | null>(null);

  const [syncingId, setSyncingId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [autoDispatchBusy, setAutoDispatchBusy] = useState(false);
  const [cancelPolicy, setCancelPolicy] = useState<PrepaidCancellationPolicy | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [cfg, ov, polRes, carRes] = await Promise.all([
        adminFetchJson<ConfigApiResponse>("/api/admin/logistics/config"),
        adminFetchJson<OverviewApiResponse>("/api/admin/logistics/shipments"),
        db().from("site_content").select("value").eq("key", PREPAID_CANCEL_POLICY_KEY).maybeSingle(),
        db().from("carriers").select("id,name,tracking_url_template,active").order("name")
      ]);
      setConfig(cfg);
      setOverview(ov);
      setSettingsDraft(normalizeLogisticsSettings(cfg.settings));
      if (typeof cfg.codEnabled === "boolean") {
        setCodEnabledDraft(cfg.codEnabled);
      }
      if (!polRes.error && polRes.data) {
        setCancelPolicy(normalizePrepaidCancellationPolicy(polRes.data.value));
      }
      if (!carRes.error && Array.isArray(carRes.data)) {
        setAllCarriers(carRes.data as CarrierRow[]);
      }

      const drafts: typeof provDrafts = {};
      for (const p of cfg.providers) {
        drafts[p.id] = {
          name: p.name,
          tagline: p.tagline,
          adapterType: p.adapterType,
          isCustom: p.isCustom,
          enabled: p.enabled,
          mode: p.mode,
          priority: String(p.priority),
          credentials: { ...p.credentials },
          webhookSecret: p.maskedWebhookSecret || ""
        };
      }
      setProvDrafts(drafts);

      // Load product specs metadata once for expanded item badges
      const allItems = [
        ...(ov.readyToShip ?? []).flatMap((o) => o.items ?? []),
        ...(ov.shipments ?? []).flatMap((s) => s.items ?? [])
      ];
      const prodIds = Array.from(new Set(allItems.map((i) => i.product_id).filter((x): x is string => Boolean(x))));
      if (prodIds.length > 0) {
        const [{ data: prods }, { data: sers }] = await Promise.all([
          db().from("products").select("id,slug,frame,surface,corners,board_type,magnetic,double_sided,series_id,tags").in("id", prodIds),
          db().from("series").select("id,name")
        ]);
        const serMap = new Map(((sers ?? []) as { id: string; name: string }[]).map((s) => [s.id, s.name]));
        const map = new Map<string, OrderProductMetaData>();
        for (const pr of (prods ?? []) as unknown as OrderProductMetaData[]) {
          const enriched = { ...pr, series_name: pr.series_id ? serMap.get(pr.series_id) ?? null : null };
          map.set(pr.id, enriched);
          if (pr.slug) map.set(pr.slug, enriched);
        }
        setMetaByProduct(map);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load Shipping workspace.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const hasWaitingWindow = (overview?.readyToShip ?? []).some((o) => o.auto_dispatch_state === "waiting_window");
  useEffect(() => {
    if (!hasWaitingWindow) return;
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [hasWaitingWindow]);

  const copyWebhookUrl = async (provId: string) => {
    if (!config?.webhookBaseUrl) return;
    const url = `${config.webhookBaseUrl}?provider=${encodeURIComponent(provId)}`;
    try {
      await navigator.clipboard?.writeText(url);
      setCopiedId(provId);
      setTimeout(() => setCopiedId((cur) => (cur === provId ? null : cur)), 2000);
    } catch {
      toast.push("Copy URL manually.", "info");
    }
  };

  const saveProvider = async (provId: LogisticsProviderId) => {
    const draft = provDrafts[provId];
    if (!draft) return;
    setSavingProvId(provId);
    try {
      await adminFetchJson("/api/admin/logistics/config", {
        method: "POST",
        body: JSON.stringify({
          action: "save_provider",
          provider: {
            id: provId,
            adapterType: draft.adapterType,
            name: draft.name.trim() || undefined,
            tagline: draft.tagline.trim() || undefined,
            enabled: draft.enabled,
            mode: draft.mode,
            priority: Number(draft.priority) || 1,
            credentials: draft.credentials,
            webhookSecret: draft.webhookSecret
          }
        })
      });
      toast.push(`${draft.name.trim() || getProviderCatalogMeta(provId, draft.adapterType).name} saved.`, "success");
      await loadAll();
    } catch (e) {
      toast.push(e instanceof Error ? e.message : "Save failed.", "error");
    } finally {
      setSavingProvId(null);
    }
  };

  const createNewProvider = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = newProvDraft.name.trim();
    const cleanId = slugifyProviderId(newProvDraft.id || cleanName);
    if (!cleanName || cleanId.length < 2) {
      toast.push("Enter a valid courier name (at least 2 characters).", "error");
      return;
    }
    setCreatingProvider(true);
    try {
      await adminFetchJson("/api/admin/logistics/config", {
        method: "POST",
        body: JSON.stringify({
          action: "create_provider",
          provider: {
            id: cleanId,
            name: cleanName,
            adapterType: newProvDraft.adapterType,
            tagline: newProvDraft.tagline.trim() || undefined,
            enabled: newProvDraft.enabled,
            mode: newProvDraft.mode,
            priority: Number(newProvDraft.priority) || (config?.providers.length ?? 4) + 1,
            credentials: {
              ...newProvDraft.credentials,
              displayName: newProvDraft.credentials.displayName || cleanName
            },
            webhookSecret: newProvDraft.webhookSecret
          }
        })
      });
      toast.push(`${cleanName} added to Shipping providers.`, "success");
      setNewProvDraft(emptyNewProviderDraft((config?.providers.length ?? 4) + 2));
      setShowAddProvider(false);
      await loadAll();
    } catch (err) {
      toast.push(err instanceof Error ? err.message : "Could not add courier provider.", "error");
    } finally {
      setCreatingProvider(false);
    }
  };

  const deleteCustomProvider = async (provId: LogisticsProviderId, label: string) => {
    setDeletingProvId(provId);
    try {
      await adminFetchJson("/api/admin/logistics/config", {
        method: "POST",
        body: JSON.stringify({ action: "delete_provider", provider: { id: provId } })
      });
      toast.push(`${label} removed.`, "success");
      setConfirmDeleteProvId(null);
      await loadAll();
    } catch (e) {
      toast.push(e instanceof Error ? e.message : "Could not delete provider.", "error");
    } finally {
      setDeletingProvId(null);
    }
  };

  const saveManualCourier = async (e: React.FormEvent) => {
    e.preventDefault();
    const id = slugifyProviderId(manualCourier.id || manualCourier.name);
    const name = manualCourier.name.trim();
    if (!name || id.length < 2) {
      toast.push("Courier ID and Name are required.", "error");
      return;
    }
    setSavingManualCourier(true);
    try {
      const { error: upErr } = await db()
        .from("carriers")
        .upsert({
          id,
          name,
          tracking_url_template: manualCourier.tracking_url_template.trim() || null,
          active: true
        });
      if (upErr) throw new Error(upErr.message);
      toast.push(`${name} tracking courier saved.`, "success");
      setManualCourier({ id: "", idTouched: false, name: "", tracking_url_template: "" });
      setShowManualForm(false);
      await loadAll();
    } catch (err) {
      toast.push(err instanceof Error ? err.message : "Could not save manual courier.", "error");
    } finally {
      setSavingManualCourier(false);
    }
  };

  const toggleManualCourierActive = async (c: CarrierRow) => {
    try {
      const { error: updErr } = await db().from("carriers").update({ active: !c.active }).eq("id", c.id);
      if (updErr) throw new Error(updErr.message);
      toast.push(c.active ? `${c.name} hidden.` : `${c.name} enabled.`, "success");
      await loadAll();
    } catch (err) {
      toast.push(err instanceof Error ? err.message : "Could not update carrier.", "error");
    }
  };

  const testProvider = async (provId: LogisticsProviderId) => {
    const draft = provDrafts[provId];
    if (!draft) return;
    setTestingProvId(provId);
    try {
      const res = await adminFetchJson<{
        ok: boolean;
        message: string;
        pickupLocations?: { pickupLocation: string; pinCode: string; city: string; state: string }[];
      }>("/api/admin/logistics/config", {
        method: "POST",
        body: JSON.stringify({
          action: "test_provider",
          provider: {
            id: provId,
            adapterType: draft.adapterType,
            name: draft.name,
            enabled: draft.enabled,
            mode: draft.mode,
            priority: Number(draft.priority) || 1,
            credentials: draft.credentials,
            webhookSecret: draft.webhookSecret
          }
        })
      });
      if (Array.isArray(res.pickupLocations) && res.pickupLocations.length > 0) {
        setProvPickupMap((cur) => ({ ...cur, [provId]: res.pickupLocations ?? [] }));
      }
      toast.push(res.message || "Connection verified.", "success");
    } catch (e) {
      toast.push(e instanceof Error ? e.message : "Connection test failed.", "error");
    } finally {
      setTestingProvId(null);
    }
  };

  const saveWarehouseSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSettings(true);
    try {
      await adminFetchJson("/api/admin/logistics/config", {
        method: "POST",
        body: JSON.stringify({ action: "save_settings", settings: settingsDraft, codEnabled: codEnabledDraft })
      });
      toast.push(
        codEnabledDraft
          ? "Pickup & dispatch settings saved (COD Enabled)."
          : "Saved — Prepaid Orders Only (COD disabled for all users).",
        "success"
      );
      await loadAll();
    } catch (err) {
      toast.push(err instanceof Error ? err.message : "Could not save settings.", "error");
    } finally {
      setSavingSettings(false);
    }
  };

  const runRateCalc = async (e: React.FormEvent) => {
    e.preventDefault();
    setCalcLoading(true);
    try {
      const cleanPin = calcPin.trim();
      const [res, pinLookup] = await Promise.all([
        adminFetchJson<{
          quotes: ServiceabilityQuote[];
          errors: ProviderQuoteError[];
          pincodeInfo?: { city: string | null; state: string | null; serviceable: boolean; codAvailable: boolean; source: string } | null;
          recommendedSelection?: { selected?: ServiceabilityQuote | null; reason?: string } | null;
        }>(
          "/api/admin/logistics/rates",
          {
            method: "POST",
            body: JSON.stringify({
              deliveryPincode: cleanPin,
              isCod: calcCod,
              declaredValueInr: Number(calcVal) || 1000,
              parcel: {
                weightGrams: Math.max(200, Math.round((Number(calcWeightKg) || 1) * 1000)),
                lengthCm: Math.max(10, Number(calcLen) || 40),
                breadthCm: Math.max(10, Number(calcBre) || 30),
                heightCm: Math.max(2, Number(calcHei) || 8)
              }
            })
          }
        ),
        lookupPincode(cleanPin).catch(() => null)
      ]);
      setCalcResult({
        quotes: res.quotes ?? [],
        errors: res.errors ?? [],
        pinLookup,
        pincodeInfo: res.pincodeInfo ?? null,
        recommendedSelection: res.recommendedSelection ?? null
      });
    } catch (err) {
      toast.push(err instanceof Error ? err.message : "Rate check failed.", "error");
    } finally {
      setCalcLoading(false);
    }
  };

  const syncTrackRow = async (shipmentId: string) => {
    setSyncingId(shipmentId);
    try {
      const res = await adminFetchJson<{ tracked: { status: string; activity: string } }>("/api/admin/logistics/track", {
        method: "POST",
        body: JSON.stringify({ shipmentId })
      });
      toast.push(`${res.tracked.status.replace(/_/g, " ")}: ${res.tracked.activity}`, "success");
      await loadAll();
    } catch (e) {
      toast.push(e instanceof Error ? e.message : "Could not sync tracking.", "error");
    } finally {
      setSyncingId(null);
    }
  };

  const runDueAutoDispatch = async () => {
    setAutoDispatchBusy(true);
    try {
      const res = await adminFetchJson<{
        processed: number;
        assigned: { orderNumber: string; awb: string; carrier: string }[];
        failed: { orderNumber: string; error: string }[];
      }>("/api/admin/logistics/auto-dispatch", {
        method: "POST",
        body: JSON.stringify({})
      });
      if (res.assigned.length > 0) {
        toast.push(
          `Assigned 3PL for ${res.assigned.map((a) => `${a.orderNumber} (${a.carrier} · ${a.awb})`).join(", ")}`,
          "success"
        );
      } else if (res.failed.length > 0) {
        toast.push(`${res.failed[0].orderNumber}: ${res.failed[0].error}`, "error");
      } else {
        toast.push("No due Ready-to-Dispatch orders pending auto-3PL right now.", "info");
      }
      await loadAll();
    } catch (e) {
      toast.push(e instanceof Error ? e.message : "Auto-dispatch run failed.", "error");
    } finally {
      setAutoDispatchBusy(false);
    }
  };

  const readyOrders = overview?.readyToShip ?? [];
  const dispatchedShipments = overview?.shipments ?? [];
  const activeCarriers = allCarriers.filter((c) => c.active).map((c) => ({ id: c.id, name: c.name }));
  const searchNeedle = orderSearch.trim().toLowerCase();

  const filteredReadyOrders = searchNeedle
    ? readyOrders.filter((o) => {
        const cust = `${o.customer_name ?? ""} ${o.shipping_address?.recipientName ?? ""} ${o.shipping_address?.city ?? ""} ${o.shipping_address?.pincode ?? ""} ${o.order_number}`;
        return cust.toLowerCase().includes(searchNeedle);
      })
    : readyOrders;

  const filteredDispatched = searchNeedle
    ? dispatchedShipments.filter((s) => {
        const hay = `${s.orders?.order_number ?? ""} ${s.tracking_number ?? ""} ${s.carrier_name ?? ""} ${s.provider ?? ""} ${s.orders?.customer_name ?? ""} ${s.orders?.shipping_address?.pincode ?? ""}`;
        return hay.toLowerCase().includes(searchNeedle);
      })
    : dispatchedShipments;

  const liveProviders = (config?.providers ?? []).filter((p) => p.enabled && p.mode === "live" && p.liveReady);
  const allProvidersList = config?.providers ?? [];
  const allProvsExpanded = allProvidersList.length > 0 && allProvidersList.every((p) => expandedProvIds.has(p.id));

  const toggleProv = (id: string) => {
    setExpandedProvIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleAllProvs = () => {
    if (allProvsExpanded) {
      setExpandedProvIds(new Set());
    } else {
      setExpandedProvIds(new Set(allProvidersList.map((p) => p.id)));
    }
  };

  const modeSummary =
    settingsDraft.defaultFulfilmentMode === "manual"
      ? "Manual Shipping"
      : settingsDraft.defaultFulfilmentMode === "auto_immediate"
        ? "Auto-3PL (Immediate)"
        : "Auto-3PL (After Window)";

  const cancelDelayMinutes =
    settingsDraft.useCancelWindowForAutoDispatch && cancelPolicy
      ? cancelPolicy.freeWindowMinutes
      : settingsDraft.autoDispatchDelayMinutes;

  const defaultPartnerName =
    allProvidersList.find((p) => p.id === settingsDraft.defaultProvider)?.name || settingsDraft.defaultProvider;

  return (
    <>
      <AdminPageHeader
        title="Shipping"
        lede="Clean expandable workspace for dispatch queue, live pincode & rate checks, and courier rules."
        crumbs={[{ label: "Admin", href: "/admin" }, { label: "Shipping" }]}
        actions={
          <Button
            size="sm"
            variant="secondary"
            onClick={() => void loadAll()}
            className="rounded-full !border-0 !bg-surface !text-ink ring-1 ring-line hover:!bg-subtle"
          >
            <RefreshCw className="size-3.5" aria-hidden />
            Refresh
          </Button>
        }
      />

      {error && <ErrorLine message={error} onRetry={() => void loadAll()} />}

      {/* Calm editorial summary bar */}
      <div className="mb-5 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        <button
          type="button"
          onClick={() => {
            setTab("orders");
            setOrdersView("ready");
          }}
          className="rounded-2xl border border-line/70 bg-surface px-4 py-3 text-left transition-colors hover:border-line hover:bg-subtle/25"
        >
          <span className="block text-[0.6875rem] font-medium uppercase tracking-wider text-muted">Ready to Dispatch</span>
          <span className="mt-1 block text-h4 font-semibold tabular-nums text-ink">{readyOrders.length}</span>
          <span className="mt-0.5 block text-caption text-muted">Orders awaiting courier</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setTab("orders");
            setOrdersView("dispatched");
          }}
          className="rounded-2xl border border-line/70 bg-surface px-4 py-3 text-left transition-colors hover:border-line hover:bg-subtle/25"
        >
          <span className="block text-[0.6875rem] font-medium uppercase tracking-wider text-muted">Dispatched</span>
          <span className="mt-1 block text-h4 font-semibold tabular-nums text-ink">{dispatchedShipments.length}</span>
          <span className="mt-0.5 block text-caption text-muted">AWBs &amp; tracking</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setTab("settings");
            setSettingsView("warehouse");
          }}
          className="rounded-2xl border border-line/70 bg-surface px-4 py-3 text-left transition-colors hover:border-line hover:bg-subtle/25"
        >
          <span className="block text-[0.6875rem] font-medium uppercase tracking-wider text-muted">Dispatch Mode</span>
          <span className="mt-1 block truncate text-body-sm font-semibold text-ink">{modeSummary}</span>
          <span className="mt-0.5 block truncate text-caption text-muted">
            {codEnabledDraft ? "COD + Prepaid" : "Prepaid Only (COD off)"} &middot;{" "}
            {settingsDraft.defaultFulfilmentMode === "manual"
              ? "Manual assign"
              : settingsDraft.defaultFulfilmentMode === "auto_immediate"
                ? "Immediate 3PL"
                : `Wait ${cancelDelayMinutes}m`}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setTab("rates")}
          className="rounded-2xl border border-line/70 bg-surface px-4 py-3 text-left transition-colors hover:border-line hover:bg-subtle/25"
        >
          <span className="block text-[0.6875rem] font-medium uppercase tracking-wider text-muted">Pincode Lookup</span>
          <span className="mt-1 block truncate text-body-sm font-semibold text-ink">
            {liveProviders.length > 0 ? liveProviders[0].name : "India Post"}
          </span>
          <span className="mt-0.5 block truncate text-caption text-muted">
            {liveProviders.length > 0 ? "Primary · India Post fallback" : "India Post fallback"}
          </span>
        </button>
      </div>

      {/* Primary tab strip matching Storefront pills */}
      <div className="mb-5 flex w-fit flex-wrap gap-1.5 rounded-full bg-surface p-1.5 ring-1 ring-line/80" role="tablist">
        {(
          [
            ["orders", `Orders (${readyOrders.length})`, Truck],
            ["rates", "Pincode & Rates", Calculator],
            ["settings", "Couriers & Settings", KeyRound]
          ] as const
        ).map(([id, label, Icon]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            onClick={() => setTab(id)}
            className={classNames(
              "inline-flex h-9 items-center gap-2 rounded-full px-4 text-caption font-medium transition-colors",
              tab === id ? "bg-ink text-surface" : "text-ink-soft hover:bg-subtle hover:text-ink"
            )}
          >
            <Icon className="size-3.5" aria-hidden />
            {label}
          </button>
        ))}
      </div>

      {loading && !config ? (
        <Loading what="Loading shipping workspace" />
      ) : (
        <>
          {tab === "orders" && (
            <div className="flex flex-col gap-4">
              {/* Sub-switcher + Quick Filter */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setOrdersView("ready")}
                    className={classNames(
                      "h-9 rounded-full px-4 text-caption font-medium transition-colors",
                      ordersView === "ready"
                        ? "bg-ink text-surface"
                        : "bg-surface text-ink-soft ring-1 ring-line/80 hover:bg-subtle hover:text-ink"
                    )}
                  >
                    Ready to dispatch ({readyOrders.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setOrdersView("dispatched")}
                    className={classNames(
                      "h-9 rounded-full px-4 text-caption font-medium transition-colors",
                      ordersView === "dispatched"
                        ? "bg-ink text-surface"
                        : "bg-surface text-ink-soft ring-1 ring-line/80 hover:bg-subtle hover:text-ink"
                    )}
                  >
                    Dispatched &amp; Tracking ({dispatchedShipments.length})
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative">
                    <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-muted" aria-hidden />
                    <input
                      type="text"
                      value={orderSearch}
                      onChange={(e) => setOrderSearch(e.target.value)}
                      placeholder="Filter order #, customer, PIN, AWB..."
                      aria-label="Filter orders or shipments"
                      className="h-9 w-60 rounded-full border border-line/80 bg-surface pl-8 pr-8 text-caption text-ink placeholder:text-muted focus:border-ink focus:outline-none"
                    />
                    {orderSearch && (
                      <button
                        type="button"
                        onClick={() => setOrderSearch("")}
                        aria-label="Clear filter"
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-full p-0.5 text-muted hover:text-ink"
                      >
                        <X className="size-3.5" aria-hidden />
                      </button>
                    )}
                  </div>

                  {ordersView === "ready" && readyOrders.length > 0 && (
                    <Button
                      size="sm"
                      variant="secondary"
                      loading={autoDispatchBusy}
                      onClick={() => void runDueAutoDispatch()}
                      className="h-9 rounded-full px-4"
                    >
                      <Zap className="size-3.5" aria-hidden />
                      Process Due Auto-3PL
                    </Button>
                  )}

                  <Link
                    href="/admin/orders"
                    className="inline-flex h-9 items-center rounded-full bg-surface px-3.5 text-caption font-medium text-ink ring-1 ring-line/80 hover:bg-subtle"
                  >
                    Orders Page →
                  </Link>
                </div>
              </div>

              {ordersView === "ready" && (
                readyOrders.length === 0 ? (
                  <div className="rounded-2xl border border-line/70 bg-surface px-6 py-12 text-center">
                    <p className="text-body-sm font-medium text-ink">No orders waiting for dispatch.</p>
                    <p className="mt-1 text-caption text-muted">
                      Move orders through <strong>Ready to pack → Packed → Ready to dispatch</strong> on the Orders page to ship them here.
                    </p>
                    <Link
                      href="/admin/orders"
                      className="mt-4 inline-flex h-9 items-center rounded-full bg-ink px-4 text-caption font-medium text-surface hover:opacity-90"
                    >
                      Go to Orders →
                    </Link>
                  </div>
                ) : filteredReadyOrders.length === 0 ? (
                  <div className="rounded-2xl border border-line/70 bg-surface px-6 py-10 text-center">
                    <p className="text-body-sm text-muted">No ready orders match &ldquo;{orderSearch.trim()}&rdquo;.</p>
                    <Button size="sm" variant="secondary" onClick={() => setOrderSearch("")} className="mt-3 rounded-full">
                      Clear search
                    </Button>
                  </div>
                ) : (
                  <div className="flex flex-col gap-2.5">
                    {filteredReadyOrders.map((o) => {
                      const isExpanded = expandedReadyId === o.id;
                      const items = o.items ?? [];
                      const fInfo = describeFulfilmentStatus({
                        fulfilmentMode: o.fulfilment_mode,
                        autoDispatchState: o.auto_dispatch_state,
                        autoDispatchEligibleAt: o.auto_dispatch_eligible_at,
                        orderStatus: o.status,
                        hasShipment: false,
                        nowMs
                      });
                      const summaryItem = items[0]
                        ? `${items[0].name} ×${items[0].quantity}${items.length > 1 ? ` + ${items.length - 1} more` : ""}`
                        : "Order items";

                      return (
                        <AccordionCard
                          key={o.id}
                          open={isExpanded}
                          onToggle={() => setExpandedReadyId((cur) => (cur === o.id ? null : o.id))}
                          title={o.order_number}
                          badges={
                            <>
                              <Pill tone={statusTone(o.status)}>{o.status.replace(/_/g, " ")}</Pill>
                              <Pill tone={fInfo.tone}>{fInfo.label}</Pill>
                              <span className="tabular text-caption font-semibold text-ink">{inr(o.total_inr)}</span>
                              <span className="text-[0.6875rem] uppercase tracking-wide text-muted">{o.payment_method}</span>
                            </>
                          }
                          subtitle={
                            <>
                              {o.customer_name || o.shipping_address?.recipientName || o.email || "Customer"}
                              {o.shipping_address?.city
                                ? ` · ${o.shipping_address.city}${o.shipping_address.pincode ? ` (${o.shipping_address.pincode})` : ""}`
                                : ""}
                              {" · "}
                              {summaryItem}
                            </>
                          }
                          actions={
                            <Link
                              href={`/admin/orders/${o.id}`}
                              className="inline-flex h-8 items-center rounded-full bg-subtle px-3.5 text-caption font-medium text-ink hover:bg-hair"
                            >
                              Open
                            </Link>
                          }
                        >
                          <InlineOrderShippingManager
                            embedded
                            order={o}
                            items={items}
                            productMetaByKey={metaByProduct}
                            shipments={[]}
                            carriers={activeCarriers}
                            globalDefaultMode={settingsDraft.defaultFulfilmentMode}
                            onReload={() => void loadAll()}
                          />
                        </AccordionCard>
                      );
                    })}
                  </div>
                )
              )}

              {ordersView === "dispatched" && (
                dispatchedShipments.length === 0 ? (
                  <div className="rounded-2xl border border-line/70 bg-surface px-6 py-12 text-center">
                    <p className="text-body-sm font-medium text-ink">No dispatched shipments yet.</p>
                    <p className="mt-1 text-caption text-muted">
                      Orders assigned to a manual courier or 3PL partner will appear here for live tracking.
                    </p>
                  </div>
                ) : filteredDispatched.length === 0 ? (
                  <div className="rounded-2xl border border-line/70 bg-surface px-6 py-10 text-center">
                    <p className="text-body-sm text-muted">No dispatched shipments match &ldquo;{orderSearch.trim()}&rdquo;.</p>
                    <Button size="sm" variant="secondary" onClick={() => setOrderSearch("")} className="mt-3 rounded-full">
                      Clear search
                    </Button>
                  </div>
                ) : (
                  <div className="flex flex-col gap-2.5">
                    {filteredDispatched.map((s) => {
                      const isExpanded = expandedShipId === s.id;
                      const ord = s.orders;
                      return (
                        <AccordionCard
                          key={s.id}
                          open={isExpanded}
                          onToggle={() => setExpandedShipId((cur) => (cur === s.id ? null : s.id))}
                          title={ord ? ord.order_number : s.order_id.slice(0, 8)}
                          badges={
                            <>
                              <Pill tone={statusTone(s.status)}>{s.status.replace(/_/g, " ")}</Pill>
                              <span className="text-caption font-medium text-ink-soft">
                                {s.carrier_name || s.provider || "Courier"}
                              </span>
                              {s.tracking_number && (
                                <span className="font-mono text-caption text-muted">#{s.tracking_number}</span>
                              )}
                            </>
                          }
                          subtitle={
                            <>
                              {s.shipped_at ? `Shipped ${when(s.shipped_at)}` : when(s.created_at)}
                              {ord?.customer_name ? ` · ${ord.customer_name}` : ""}
                              {ord?.shipping_address?.pincode ? ` · PIN ${ord.shipping_address.pincode}` : ""}
                              {s.eta_to ? ` · ETA ${s.eta_to}` : ""}
                              {s.shipping_cost_inr != null ? ` · Freight ${inr(s.shipping_cost_inr)}` : ""}
                            </>
                          }
                          actions={
                            <>
                              {s.tracking_url && (
                                <a
                                  href={s.tracking_url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex h-8 items-center gap-1 rounded-full bg-subtle px-3 text-caption font-medium text-ink hover:bg-hair"
                                >
                                  Track <ExternalLink className="size-3" aria-hidden />
                                </a>
                              )}
                              {s.tracking_number && s.provider && s.provider !== "manual" && (
                                <Button
                                  size="sm"
                                  variant="secondary"
                                  className="h-8 rounded-full px-3 text-caption"
                                  loading={syncingId === s.id}
                                  onClick={() => void syncTrackRow(s.id)}
                                >
                                  <RefreshCw className="size-3" aria-hidden />
                                  Sync
                                </Button>
                              )}
                              {s.provider && s.provider !== "manual" && (
                                <Button
                                  size="sm"
                                  variant="secondary"
                                  className="h-8 rounded-full px-3 text-caption"
                                  onClick={() =>
                                    void openShipmentLabelAsAdmin(s.id).catch((e: Error) => toast.push(e.message, "error"))
                                  }
                                >
                                  <Printer className="size-3" aria-hidden />
                                  Label
                                </Button>
                              )}
                              {ord && (
                                <Link
                                  href={`/admin/orders/${ord.id}`}
                                  className="inline-flex h-8 items-center rounded-full bg-subtle px-3 text-caption font-medium text-ink hover:bg-hair"
                                >
                                  Open
                                </Link>
                              )}
                            </>
                          }
                        >
                          {ord ? (
                            <InlineOrderShippingManager
                              embedded
                              order={ord}
                              items={s.items ?? []}
                              productMetaByKey={metaByProduct}
                              shipments={[s]}
                              carriers={activeCarriers}
                              globalDefaultMode={settingsDraft.defaultFulfilmentMode}
                              onReload={() => void loadAll()}
                            />
                          ) : (
                            <p className="text-caption text-muted">Order details unavailable for this shipment record.</p>
                          )}
                        </AccordionCard>
                      );
                    })}
                  </div>
                )
              )}
            </div>
          )}

          {tab === "rates" && (
            <Section
              title="Pincode Serviceability & Courier Rates"
              aside={
                <span className="text-caption text-muted">
                  Origin PIN: {settingsDraft.pincode} · {liveProviders.length > 0 ? `${liveProviders[0].name} → India Post` : "India Post fallback"}
                </span>
              }
            >
              <form onSubmit={runRateCalc} className="flex flex-col gap-3">
                <div className="grid items-end gap-3 sm:grid-cols-[1fr_10rem_auto_auto_auto]">
                  <Input
                    label="Destination PIN *"
                    value={calcPin}
                    onChange={(e) => setCalcPin(e.target.value)}
                    required
                    placeholder="400001"
                  />
                  <Input
                    label="Weight (kg)"
                    type="number"
                    step="0.1"
                    value={calcWeightKg}
                    onChange={(e) => setCalcWeightKg(e.target.value)}
                  />
                  <div className="pb-1.5">
                    <ToggleCheck label="Cash on Delivery" checked={calcCod} onChange={setCalcCod} />
                  </div>
                  <button
                    type="button"
                    aria-expanded={showDimensions}
                    onClick={() => setShowDimensions((cur) => !cur)}
                    className="inline-flex h-10 items-center justify-center gap-1.5 rounded-full border border-line bg-surface px-4 text-caption font-medium text-ink-soft hover:bg-subtle hover:text-ink"
                  >
                    {showDimensions ? <ChevronUp className="size-3.5" aria-hidden /> : <ChevronDown className="size-3.5" aria-hidden />}
                    {showDimensions ? "Hide Parcel Size" : `Size (${calcLen}×${calcBre}×${calcHei} cm)`}
                  </button>
                  <Button type="submit" loading={calcLoading} className="h-10 rounded-full px-5">
                    <Calculator className="size-4" aria-hidden />
                    Check
                  </Button>
                </div>

                {showDimensions && (
                  <div className="grid gap-3 rounded-xl bg-subtle/40 p-3.5 sm:grid-cols-4">
                    <Input label="Length (cm)" type="number" value={calcLen} onChange={(e) => setCalcLen(e.target.value)} />
                    <Input label="Breadth (cm)" type="number" value={calcBre} onChange={(e) => setCalcBre(e.target.value)} />
                    <Input label="Height (cm)" type="number" value={calcHei} onChange={(e) => setCalcHei(e.target.value)} />
                    <Input label="Order Value ₹" type="number" value={calcVal} onChange={(e) => setCalcVal(e.target.value)} />
                  </div>
                )}
              </form>

              {calcResult && (
                <div className="mt-5 flex flex-col gap-3">
                  {calcResult.pinLookup && (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-subtle/55 px-3.5 py-2.5 text-caption">
                      {calcResult.pinLookup.status === "found" ? (
                        <>
                          <span>
                            <strong>{calcPin.trim()}:</strong> {calcResult.pinLookup.place.district}, {calcResult.pinLookup.place.state}
                            {calcResult.pinLookup.place.postOffice ? ` · ${calcResult.pinLookup.place.postOffice}` : ""}
                          </span>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <Pill tone={calcResult.pinLookup.place.source === "india_post" ? "grey" : "blue"}>
                              Source: {calcResult.pinLookup.place.providerName || calcResult.pinLookup.place.source || "India Post"}
                              {calcResult.pinLookup.place.source === "india_post" ? " (Fallback)" : " (Primary Live)"}
                            </Pill>
                            <Pill tone={calcResult.pinLookup.place.serviceable === false ? "red" : "green"}>
                              {calcResult.pinLookup.place.serviceable === false ? "Unserviceable" : "Serviceable"}
                            </Pill>
                          </div>
                        </>
                      ) : (
                        <span className="text-muted">No pincode record found for {calcPin.trim()}.</span>
                      )}
                    </div>
                  )}
                  {calcResult.pincodeInfo && (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line/60 bg-surface px-3.5 py-2.5 text-caption">
                      <span>
                        <strong>Provider Pincode ({calcResult.pincodeInfo.source}):</strong>{" "}
                        {[calcResult.pincodeInfo.city, calcResult.pincodeInfo.state].filter(Boolean).join(", ") || calcPin.trim()}
                      </span>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Pill tone={calcResult.pincodeInfo.serviceable ? "green" : "red"}>
                          {calcResult.pincodeInfo.serviceable ? "Serviceable" : "Not Serviceable"}
                        </Pill>
                        <Pill tone={calcResult.pincodeInfo.codAvailable ? "blue" : "grey"}>
                          {calcResult.pincodeInfo.codAvailable ? "COD Supported" : "Prepaid Only"}
                        </Pill>
                      </div>
                    </div>
                  )}
                  {calcResult.recommendedSelection?.selected && (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-emerald-50 px-3.5 py-2.5 text-caption text-emerald-950">
                      <span>
                        <strong>Auto-Assign Pick ({calcResult.recommendedSelection.reason}):</strong>{" "}
                        {calcResult.recommendedSelection.selected.courierName} ({calcResult.recommendedSelection.selected.serviceName})
                      </span>
                      <span className="font-semibold tabular-nums">
                        {inr(calcResult.recommendedSelection.selected.rateInr)}
                        {calcResult.recommendedSelection.selected.estimatedDays
                          ? ` · ${calcResult.recommendedSelection.selected.estimatedDays}d`
                          : ""}
                      </span>
                    </div>
                  )}
                  {calcResult.errors.length > 0 && (
                    <div className="rounded-xl bg-amber-50 p-3 text-caption text-amber-950">
                      {calcResult.errors.map((err) => (
                        <div key={err.provider}>
                          <strong>{err.providerName}:</strong> {err.error}
                        </div>
                      ))}
                    </div>
                  )}
                  <SimpleTable
                    head={["Partner", "Courier / Service", "Mode", "COD", "Rating", "Est. Delivery", "Rate"]}
                    empty="No serviceable couriers found."
                    rows={calcResult.quotes.map((q) => [
                      <span key="p" className="font-semibold text-ink">{q.providerName}</span>,
                      <div key="c">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-medium text-ink">{q.courierName}</span>
                          {q.recommended && <Pill tone="green">Recommended</Pill>}
                        </div>
                        <div className="text-[0.6875rem] text-muted">{q.serviceName}</div>
                      </div>,
                      <Pill key="m" tone={q.mode === "live" ? "green" : "amber"}>{q.mode === "live" ? "Live" : "Sandbox"}</Pill>,
                      <Pill key="cod" tone={q.codAvailable ? "green" : "grey"}>{q.codAvailable ? "Yes" : "No"}</Pill>,
                      q.rating ? `${q.rating.toFixed(1)}★` : "—",
                      q.estimatedDays ? `${q.estimatedDays} days${q.etd ? ` (${q.etd})` : ""}` : "—",
                      <span key="r" className="tabular font-semibold text-ink">{q.rateInr > 0 ? inr(q.rateInr) : "Account contract"}</span>
                    ])}
                  />
                </div>
              )}
            </Section>
          )}

          {tab === "settings" && (
            <div className="flex flex-col gap-4">
              <div className="flex flex-wrap gap-2">
                {(
                  [
                    ["accounts", `Courier APIs (${allProvidersList.length})`],
                    ["manual", `Manual Couriers & Tracking (${allCarriers.length})`],
                    ["warehouse", "Warehouse & Dispatch Rules"]
                  ] as const
                ).map(([v, label]) => (
                  <button
                    key={v}
                    type="button"
                    onClick={() => setSettingsView(v)}
                    className={classNames(
                      "h-8 rounded-full px-3.5 text-caption font-medium transition-colors",
                      settingsView === v
                        ? "bg-ink text-surface"
                        : "bg-surface text-ink-soft ring-1 ring-line/80 hover:bg-subtle hover:text-ink"
                    )}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {settingsView === "accounts" && (
                <div className="flex flex-col gap-3">
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line/70 bg-surface px-4 py-3 sm:px-5">
                    <div>
                      <p className="text-body-sm font-medium text-ink">Courier &amp; 3PL API Partners</p>
                      <p className="text-caption text-muted">
                        {liveProviders.length > 0
                          ? `${liveProviders.length} live API ready · Expand a partner below to edit keys, mode, or webhooks`
                          : "Expand any partner below to add credentials, or add a custom courier API."}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {allProvidersList.length > 0 && (
                        <Button
                          type="button"
                          size="sm"
                          variant="secondary"
                          onClick={toggleAllProvs}
                          className="h-9 rounded-full px-3.5"
                        >
                          {allProvsExpanded ? <ChevronUp className="size-3.5" aria-hidden /> : <ChevronDown className="size-3.5" aria-hidden />}
                          {allProvsExpanded ? "Collapse All" : "Expand All"}
                        </Button>
                      )}
                      <Button
                        type="button"
                        size="sm"
                        variant={showAddProvider ? "secondary" : "primary"}
                        onClick={() => setShowAddProvider((cur) => !cur)}
                        className="h-9 rounded-full px-4"
                      >
                        <Plus className="size-3.5" aria-hidden />
                        {showAddProvider ? "Close Form" : "Add Courier Provider"}
                      </Button>
                    </div>
                  </div>

                  {showAddProvider && (
                    <Section
                      title="Add New Courier / 3PL API Provider"
                      aside={
                        <button
                          type="button"
                          onClick={() => setShowAddProvider(false)}
                          className="text-caption text-muted underline underline-offset-4 hover:text-ink"
                        >
                          Cancel
                        </button>
                      }
                    >
                      <form onSubmit={createNewProvider} className="grid gap-3 sm:grid-cols-2">
                        <Input
                          label="Courier / Provider Name *"
                          value={newProvDraft.name}
                          onChange={(e) => {
                            const name = e.target.value;
                            setNewProvDraft((cur) => ({
                              ...cur,
                              name,
                              id: cur.idTouched ? cur.id : slugifyProviderId(name)
                            }));
                          }}
                          placeholder="e.g. Blue Dart Express / NimbusPost"
                          required
                        />
                        <Input
                          label="Provider ID (slug) *"
                          value={newProvDraft.id}
                          onChange={(e) =>
                            setNewProvDraft((cur) => ({
                              ...cur,
                              idTouched: true,
                              id: slugifyProviderId(e.target.value)
                            }))
                          }
                          placeholder="e.g. bluedart_api"
                          hint="Lowercase letters, numbers, _ or - (used for webhook & tracking)"
                          required
                        />
                        <Pick
                          label="API Integration Type *"
                          value={newProvDraft.adapterType}
                          onChange={(v) =>
                            setNewProvDraft((cur) => ({
                              ...cur,
                              adapterType: v as BuiltinAdapterId,
                              credentials: {}
                            }))
                          }
                          options={[
                            ["custom", "Custom REST Courier API (Any Courier)"],
                            ["shiprocket", "Shiprocket Compatible Account"],
                            ["delhivery", "Delhivery One Compatible Account"],
                            ["amazon_shipping", "Amazon Shipping SP-API Account"]
                          ]}
                        />
                        <Input
                          label="Short Tagline"
                          value={newProvDraft.tagline}
                          onChange={(e) => setNewProvDraft((cur) => ({ ...cur, tagline: e.target.value }))}
                          placeholder="e.g. Direct air & surface express with live tracking webhook"
                        />

                        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-subtle/45 p-3 sm:col-span-2">
                          <div className="flex flex-wrap items-center gap-4">
                            <ToggleCheck
                              label="Enable immediately"
                              checked={newProvDraft.enabled}
                              onChange={(enabled) => setNewProvDraft((cur) => ({ ...cur, enabled }))}
                            />
                            <div className="inline-flex rounded-full bg-surface p-0.5 text-caption ring-1 ring-line/80">
                              {(["sandbox", "live"] as const).map((m) => (
                                <button
                                  key={m}
                                  type="button"
                                  onClick={() => setNewProvDraft((cur) => ({ ...cur, mode: m }))}
                                  className={classNames(
                                    "rounded-full px-3 py-1 font-medium capitalize transition-colors",
                                    newProvDraft.mode === m ? "bg-ink text-surface" : "text-muted hover:text-ink"
                                  )}
                                >
                                  {m === "sandbox" ? "Sandbox" : "Live API"}
                                </button>
                              ))}
                            </div>
                          </div>
                          <div className="w-28">
                            <Input
                              label="Priority"
                              type="number"
                              value={newProvDraft.priority}
                              onChange={(e) => setNewProvDraft((cur) => ({ ...cur, priority: e.target.value }))}
                            />
                          </div>
                        </div>

                        {LOGISTICS_PROVIDER_CATALOG[newProvDraft.adapterType].fields.map((field) => (
                          <Input
                            key={field.key}
                            label={`${field.label}${field.requiredInLive ? " *" : ""}`}
                            type={field.secret ? "password" : "text"}
                            value={newProvDraft.credentials[field.key] ?? ""}
                            onChange={(e) =>
                              setNewProvDraft((cur) => ({
                                ...cur,
                                credentials: { ...cur.credentials, [field.key]: e.target.value }
                              }))
                            }
                            placeholder={field.placeholder}
                            hint={field.hint}
                          />
                        ))}

                        <Input
                          label="Inbound Webhook Secret"
                          type="password"
                          value={newProvDraft.webhookSecret}
                          onChange={(e) => setNewProvDraft((cur) => ({ ...cur, webhookSecret: e.target.value }))}
                          placeholder="Optional x-webhook-secret"
                        />

                        <div className="flex flex-wrap items-center gap-2 pt-2 sm:col-span-2">
                          <Button type="submit" loading={creatingProvider} className="rounded-full px-5">
                            Create &amp; Save Provider
                          </Button>
                          <Button
                            type="button"
                            variant="secondary"
                            onClick={() => setShowAddProvider(false)}
                            className="rounded-full"
                          >
                            Cancel
                          </Button>
                        </div>
                      </form>
                    </Section>
                  )}

                  <div className="flex flex-col gap-2.5">
                    {allProvidersList.map((p) => {
                      const draft = provDrafts[p.id];
                      if (!draft) return null;
                      const meta = getProviderCatalogMeta(p.id, draft.adapterType, draft.name, draft.tagline);
                      const webhookUrl = config?.webhookBaseUrl
                        ? `${config.webhookBaseUrl}?provider=${encodeURIComponent(p.id)}`
                        : "";
                      const isProvOpen = expandedProvIds.has(p.id);

                      return (
                        <AccordionCard
                          key={p.id}
                          open={isProvOpen}
                          onToggle={() => toggleProv(p.id)}
                          title={meta.name}
                          subtitle={meta.tagline}
                          badges={
                            <>
                              <Pill tone={draft.enabled ? "green" : "grey"}>{draft.enabled ? "Enabled" : "Off"}</Pill>
                              <Pill tone={draft.mode === "live" ? "blue" : "amber"}>
                                {draft.mode === "live" ? "LIVE" : "SANDBOX"}
                              </Pill>
                              {p.isCustom && <Pill tone="grey">{draft.adapterType}</Pill>}
                              {draft.enabled && <Pill tone="grey">Priority {draft.priority}</Pill>}
                            </>
                          }
                          actions={
                            <Button
                              size="sm"
                              variant="secondary"
                              loading={testingProvId === p.id}
                              disabled={testingProvId === p.id}
                              onClick={() => void testProvider(p.id)}
                              className="h-8 rounded-full px-3 text-caption"
                            >
                              Test
                            </Button>
                          }
                        >
                          <div className="flex flex-col gap-3">
                            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-subtle/45 p-3">
                              <ToggleCheck
                                label="Enable partner"
                                checked={draft.enabled}
                                onChange={(enabled) =>
                                  setProvDrafts((cur) => ({ ...cur, [p.id]: { ...cur[p.id], enabled } }))
                                }
                              />
                              <div className="inline-flex rounded-full bg-surface p-0.5 text-caption ring-1 ring-line/80">
                                {(["sandbox", "live"] as const).map((m) => (
                                  <button
                                    key={m}
                                    type="button"
                                    onClick={() =>
                                      setProvDrafts((cur) => ({ ...cur, [p.id]: { ...cur[p.id], mode: m } }))
                                    }
                                    className={classNames(
                                      "rounded-full px-3 py-1 font-medium capitalize transition-colors",
                                      draft.mode === m ? "bg-ink text-surface" : "text-muted hover:text-ink"
                                    )}
                                  >
                                    {m === "sandbox" ? "Sandbox" : "Live API"}
                                  </button>
                                ))}
                              </div>
                            </div>

                            <div className="grid gap-3 sm:grid-cols-[1fr_1fr_5.5rem]">
                              <Input
                                label="Provider Display Name"
                                value={draft.name}
                                onChange={(e) =>
                                  setProvDrafts((cur) => ({ ...cur, [p.id]: { ...cur[p.id], name: e.target.value } }))
                                }
                              />
                              <Input
                                label="Short Tagline"
                                value={draft.tagline}
                                onChange={(e) =>
                                  setProvDrafts((cur) => ({ ...cur, [p.id]: { ...cur[p.id], tagline: e.target.value } }))
                                }
                              />
                              <Input
                                label="Priority"
                                type="number"
                                value={draft.priority}
                                onChange={(e) =>
                                  setProvDrafts((cur) => ({ ...cur, [p.id]: { ...cur[p.id], priority: e.target.value } }))
                                }
                              />
                            </div>

                            <div className="grid gap-3 sm:grid-cols-2">
                              {meta.fields.map((field) => (
                                <Input
                                  key={field.key}
                                  label={`${field.label}${field.requiredInLive ? " *" : ""}`}
                                  type={field.secret ? "password" : "text"}
                                  value={draft.credentials[field.key] ?? ""}
                                  onChange={(e) =>
                                    setProvDrafts((cur) => ({
                                      ...cur,
                                      [p.id]: {
                                        ...cur[p.id],
                                        credentials: { ...cur[p.id].credentials, [field.key]: e.target.value }
                                      }
                                    }))
                                  }
                                  placeholder={field.placeholder}
                                  hint={field.hint}
                                />
                              ))}

                              <Input
                                label="Webhook Secret"
                                type="password"
                                value={draft.webhookSecret}
                                onChange={(e) =>
                                  setProvDrafts((cur) => ({ ...cur, [p.id]: { ...cur[p.id], webhookSecret: e.target.value } }))
                                }
                                placeholder="Optional x-webhook-secret"
                              />
                              {provPickupMap[p.id] && provPickupMap[p.id].length > 0 && (
                                <div className="sm:col-span-2 rounded-xl bg-emerald-50/70 p-2.5 text-caption text-emerald-950">
                                  <p className="font-semibold">Verified Pickup Locations in your Shiprocket account (click to use):</p>
                                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                                    {provPickupMap[p.id].map((loc) => (
                                      <button
                                        key={`${loc.pickupLocation}-${loc.pinCode}`}
                                        type="button"
                                        onClick={() =>
                                          setProvDrafts((cur) => ({
                                            ...cur,
                                            [p.id]: {
                                              ...cur[p.id],
                                              credentials: {
                                                ...cur[p.id].credentials,
                                                pickupLocation: loc.pickupLocation
                                              }
                                            }
                                          }))
                                        }
                                        className="rounded-full bg-surface px-3 py-1 text-[0.6875rem] font-medium text-ink ring-1 ring-emerald-300 hover:bg-emerald-100"
                                      >
                                        {loc.pickupLocation} ({loc.pinCode} · {loc.city})
                                      </button>
                                    ))}
                                  </div>
                                </div>
                              )}
                            </div>

                            {webhookUrl && (
                              <div className="rounded-xl bg-subtle/40 p-2.5">
                                <div className="flex items-center justify-between gap-2 text-[0.6875rem] font-medium text-muted">
                                  <span>Inbound Webhook URL</span>
                                  <button
                                    type="button"
                                    onClick={() => void copyWebhookUrl(p.id)}
                                    className="inline-flex items-center gap-1 text-ink underline"
                                  >
                                    {copiedId === p.id ? <Check className="size-3" aria-hidden /> : <Copy className="size-3" aria-hidden />}
                                    {copiedId === p.id ? "Copied" : "Copy"}
                                  </button>
                                </div>
                                <p className="mt-1 break-all font-mono text-[0.6875rem] text-ink-soft">{webhookUrl}</p>
                              </div>
                            )}

                            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                              <div className="flex flex-wrap gap-2">
                                <Button
                                  size="sm"
                                  loading={savingProvId === p.id}
                                  disabled={savingProvId === p.id}
                                  onClick={() => void saveProvider(p.id)}
                                  className="rounded-full px-4"
                                >
                                  Save {meta.name}
                                </Button>
                                <Button
                                  size="sm"
                                  variant="secondary"
                                  loading={testingProvId === p.id}
                                  disabled={testingProvId === p.id}
                                  onClick={() => void testProvider(p.id)}
                                  className="rounded-full"
                                >
                                  Test Connection
                                </Button>
                              </div>

                              {p.isCustom && (
                                confirmDeleteProvId === p.id ? (
                                  <div className="flex items-center gap-1.5">
                                    <Button
                                      size="sm"
                                      variant="danger"
                                      loading={deletingProvId === p.id}
                                      onClick={() => void deleteCustomProvider(p.id, meta.name)}
                                      className="h-8 rounded-full px-3 text-caption"
                                    >
                                      Confirm Delete
                                    </Button>
                                    <Button
                                      size="sm"
                                      variant="secondary"
                                      onClick={() => setConfirmDeleteProvId(null)}
                                      className="h-8 rounded-full px-3 text-caption"
                                    >
                                      Cancel
                                    </Button>
                                  </div>
                                ) : (
                                  <Button
                                    size="sm"
                                    variant="quiet"
                                    onClick={() => setConfirmDeleteProvId(p.id)}
                                    className="text-danger hover:bg-danger/10"
                                  >
                                    <Trash2 className="size-3.5" aria-hidden />
                                    Delete
                                  </Button>
                                )
                              )}
                            </div>
                          </div>
                        </AccordionCard>
                      );
                    })}
                  </div>

                  <AccordionCard
                    open={showWebhooks}
                    onToggle={() => setShowWebhooks((cur) => !cur)}
                    title={
                      <span className="inline-flex items-center gap-2">
                        <Activity className="size-4 text-muted" aria-hidden />
                        Recent 3PL Webhook Scans
                      </span>
                    }
                    badges={<Pill tone="grey">{overview?.webhooks.length ?? 0}</Pill>}
                    subtitle="Latest delivery & tracking scan callbacks pushed from courier partners"
                  >
                    <SimpleTable
                      head={["Received", "Partner", "Event", "AWB", "Status"]}
                      empty="No inbound webhook events yet."
                      rows={(overview?.webhooks ?? []).map((w) => [
                        when(w.received_at),
                        <span key="p" className="font-semibold uppercase text-caption">{w.provider}</span>,
                        w.event_type,
                        <span key="a" className="font-mono text-caption">{w.tracking_number || "—"}</span>,
                        w.error ? <Pill key="s" tone="red">{w.error}</Pill> : <Pill key="s" tone={w.processed ? "green" : "amber"}>{w.processed ? "Processed" : "Pending"}</Pill>
                      ])}
                    />
                  </AccordionCard>
                </div>
              )}

              {settingsView === "manual" && (
                <div className="flex flex-col gap-3">
                  <Section
                    title="Manual Couriers & Customer Tracking Links"
                    aside={
                      <Button
                        type="button"
                        size="sm"
                        variant={showManualForm ? "secondary" : "primary"}
                        onClick={() => setShowManualForm((cur) => !cur)}
                        className="h-8 rounded-full px-3.5 text-caption"
                      >
                        <Plus className="size-3.5" aria-hidden />
                        {showManualForm ? "Hide Form" : "Add Manual Courier"}
                      </Button>
                    }
                  >
                    <SimpleTable
                      head={["Courier ID", "Name", "Tracking URL Pattern", "Visible", ""]}
                      empty="No manual couriers added yet."
                      rows={allCarriers.map((c) => [
                        <span key="id" className="font-mono text-caption text-ink">{c.id}</span>,
                        <span key="nm" className="font-medium text-ink">{c.name}</span>,
                        <span key="url" className="break-all font-mono text-caption text-muted">{c.tracking_url_template ?? "—"}</span>,
                        <Pill key="v" tone={c.active ? "green" : "grey"}>{c.active ? "Active" : "Hidden"}</Pill>,
                        <div key="a" className="flex flex-wrap gap-1.5">
                          <Button
                            size="sm"
                            variant="secondary"
                            className="h-8 rounded-full px-3 text-caption"
                            onClick={() => {
                              setManualCourier({
                                id: c.id,
                                idTouched: true,
                                name: c.name,
                                tracking_url_template: c.tracking_url_template ?? ""
                              });
                              setShowManualForm(true);
                            }}
                          >
                            Edit
                          </Button>
                          <Button
                            size="sm"
                            variant="quiet"
                            className="h-8 rounded-full px-3 text-caption"
                            onClick={() => void toggleManualCourierActive(c)}
                          >
                            {c.active ? "Hide" : "Show"}
                          </Button>
                        </div>
                      ])}
                    />
                  </Section>

                  <AccordionCard
                    open={showManualForm}
                    onToggle={() => setShowManualForm((cur) => !cur)}
                    title={manualCourier.id ? `Edit Courier: ${manualCourier.name || manualCourier.id}` : "Add / Edit Manual Courier"}
                    subtitle="Configure local couriers or self-managed tracking links with {tracking} placeholder"
                  >
                    <form onSubmit={saveManualCourier} className="grid gap-3 sm:grid-cols-[1fr_10rem_2fr_auto]">
                      <Input
                        label="Courier Name *"
                        value={manualCourier.name}
                        onChange={(e) => {
                          const name = e.target.value;
                          setManualCourier((cur) => ({
                            ...cur,
                            name,
                            id: cur.idTouched ? cur.id : slugifyProviderId(name)
                          }));
                        }}
                        placeholder="e.g. Blue Dart / India Post"
                        required
                      />
                      <Input
                        label="Courier ID *"
                        value={manualCourier.id}
                        onChange={(e) =>
                          setManualCourier((cur) => ({
                            ...cur,
                            idTouched: true,
                            id: slugifyProviderId(e.target.value)
                          }))
                        }
                        placeholder="bluedart"
                        required
                      />
                      <Input
                        label="Tracking URL Template"
                        value={manualCourier.tracking_url_template}
                        onChange={(e) =>
                          setManualCourier((cur) => ({ ...cur, tracking_url_template: e.target.value }))
                        }
                        placeholder="https://courier.example/track/{tracking}"
                        hint="Use {tracking} where the AWB / consignment number should go"
                      />
                      <div className="flex items-end gap-2">
                        <Button type="submit" loading={savingManualCourier} className="rounded-full px-5">
                          Save Courier
                        </Button>
                        {(manualCourier.id || manualCourier.name || manualCourier.tracking_url_template) && (
                          <Button
                            type="button"
                            variant="secondary"
                            onClick={() => setManualCourier({ id: "", idTouched: false, name: "", tracking_url_template: "" })}
                            className="rounded-full"
                          >
                            Clear
                          </Button>
                        )}
                      </div>
                    </form>
                  </AccordionCard>
                </div>
              )}

              {settingsView === "warehouse" && (
                <form onSubmit={saveWarehouseSettings} className="flex flex-col gap-3">
                  <AccordionCard
                    open={whOpen.dispatch}
                    onToggle={() => setWhOpen((s) => ({ ...s, dispatch: !s.dispatch }))}
                    title="Dispatch Mode & Auto-3PL Timing"
                    badges={<Pill tone={settingsDraft.defaultFulfilmentMode === "manual" ? "grey" : "blue"}>{modeSummary}</Pill>}
                    subtitle={
                      settingsDraft.defaultFulfilmentMode === "manual"
                        ? "Manual dispatch default · Assign courier per order or run 3PL anytime"
                        : settingsDraft.defaultFulfilmentMode === "auto_immediate"
                          ? "Assigns 3PL immediately once marked Ready to dispatch"
                          : `Waits ${cancelDelayMinutes}m free cancellation window before auto-assign`
                    }
                  >
                    <FulfilmentAutomationFields
                      settings={settingsDraft}
                      cancelPolicy={cancelPolicy}
                      codEnabled={codEnabledDraft}
                      onCodChange={setCodEnabledDraft}
                      onChange={(patch) => setSettingsDraft((s) => ({ ...s, ...patch }))}
                    />
                  </AccordionCard>

                  <AccordionCard
                    open={whOpen.warehouse}
                    onToggle={() => setWhOpen((s) => ({ ...s, warehouse: !s.warehouse }))}
                    title="Pickup Warehouse & Seller GST"
                    subtitle={`${settingsDraft.pickupName || "Warehouse not named"} · PIN ${settingsDraft.pincode} · ${settingsDraft.city}, ${settingsDraft.state}`}
                  >
                    <div className="grid gap-4 sm:grid-cols-3">
                      <Input
                        label="Warehouse / Pickup Nickname *"
                        hint="Must match your Shiprocket & Delhivery warehouse name"
                        value={settingsDraft.pickupName}
                        onChange={(e) => setSettingsDraft((s) => ({ ...s, pickupName: e.target.value }))}
                        required
                      />
                      <Input
                        label="Contact Name"
                        value={settingsDraft.contactName}
                        onChange={(e) => setSettingsDraft((s) => ({ ...s, contactName: e.target.value }))}
                      />
                      <Input
                        label="Pickup Phone *"
                        value={settingsDraft.phone}
                        onChange={(e) => setSettingsDraft((s) => ({ ...s, phone: e.target.value }))}
                        required
                      />
                      <Input
                        label="Dispatch Email"
                        type="email"
                        value={settingsDraft.email}
                        onChange={(e) => setSettingsDraft((s) => ({ ...s, email: e.target.value }))}
                      />
                      <Input
                        label="Origin PIN Code *"
                        value={settingsDraft.pincode}
                        onChange={(e) => setSettingsDraft((s) => ({ ...s, pincode: e.target.value }))}
                        required
                      />
                      <Input
                        label="Seller GSTIN"
                        value={settingsDraft.gstin}
                        onChange={(e) => setSettingsDraft((s) => ({ ...s, gstin: e.target.value }))}
                      />
                      <Input
                        label="Address Line 1 *"
                        value={settingsDraft.addressLine1}
                        onChange={(e) => setSettingsDraft((s) => ({ ...s, addressLine1: e.target.value }))}
                        className="sm:col-span-2"
                        required
                      />
                      <Input
                        label="Address Line 2"
                        value={settingsDraft.addressLine2}
                        onChange={(e) => setSettingsDraft((s) => ({ ...s, addressLine2: e.target.value }))}
                      />
                      <Input
                        label="City *"
                        value={settingsDraft.city}
                        onChange={(e) => setSettingsDraft((s) => ({ ...s, city: e.target.value }))}
                        required
                      />
                      <Input
                        label="State *"
                        value={settingsDraft.state}
                        onChange={(e) => setSettingsDraft((s) => ({ ...s, state: e.target.value }))}
                        required
                      />
                    </div>
                  </AccordionCard>

                  <AccordionCard
                    open={whOpen.defaults}
                    onToggle={() => setWhOpen((s) => ({ ...s, defaults: !s.defaults }))}
                    title="Default Primary Partner & Parcel Size"
                    subtitle={`${defaultPartnerName} · Fallback ${settingsDraft.defaultWeightGrams}g · ${settingsDraft.defaultLengthCm} cm`}
                  >
                    <div className="grid gap-4 sm:grid-cols-4">
                      <Pick
                        label="Default Primary Partner"
                        value={settingsDraft.defaultProvider}
                        onChange={(v) =>
                          setSettingsDraft((s) => ({ ...s, defaultProvider: v as LogisticsProviderId }))
                        }
                        options={(config?.providers?.length
                          ? config.providers.map((p) => [p.id, p.name] as [string, string])
                          : BUILTIN_PROVIDER_IDS.map((id) => [id, LOGISTICS_PROVIDER_CATALOG[id].name] as [string, string])
                        )}
                      />
                      <Input
                        label="Fallback Weight (grams)"
                        type="number"
                        value={String(settingsDraft.defaultWeightGrams)}
                        onChange={(e) => setSettingsDraft((s) => ({ ...s, defaultWeightGrams: Number(e.target.value) || 1000 }))}
                      />
                      <Input
                        label="Packaging Padding (cm)"
                        type="number"
                        value={String(settingsDraft.packagePaddingCm)}
                        onChange={(e) => setSettingsDraft((s) => ({ ...s, packagePaddingCm: Number(e.target.value) || 0 }))}
                      />
                      <Input
                        label="Default Length × Breadth (cm)"
                        type="number"
                        value={String(settingsDraft.defaultLengthCm)}
                        onChange={(e) => setSettingsDraft((s) => ({ ...s, defaultLengthCm: Number(e.target.value) || 60 }))}
                      />
                    </div>
                  </AccordionCard>

                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line/70 bg-surface px-4 py-3 sm:px-5">
                    <p className="text-caption text-muted">
                      Changes apply to new orders and Rate &amp; Pincode checks immediately.
                    </p>
                    <Button type="submit" loading={savingSettings} className="rounded-full px-6">
                      Save Pickup &amp; Dispatch Settings
                    </Button>
                  </div>
                </form>
              )}
            </div>
          )}
        </>
      )}
    </>
  );
}
