import type { ShipmentStatus } from "@/types";

export type BuiltinAdapterId = "shiprocket" | "delhivery" | "amazon_shipping" | "custom";
export type LogisticsProviderId = string;
export type ProviderMode = "sandbox" | "live";

export const BUILTIN_PROVIDER_IDS: BuiltinAdapterId[] = [
  "shiprocket",
  "delhivery",
  "amazon_shipping",
  "custom"
];

export const LOGISTICS_SETTINGS_KEY = "logistics_settings";

export interface ProviderFieldDef {
  key: string;
  label: string;
  placeholder: string;
  secret?: boolean;
  requiredInLive?: boolean;
  hint?: string;
}

export interface LogisticsProviderMeta {
  id: LogisticsProviderId;
  name: string;
  tagline: string;
  trackingUrlTemplate: string;
  fields: ProviderFieldDef[];
}

export const LOGISTICS_PROVIDER_CATALOG: Record<BuiltinAdapterId, LogisticsProviderMeta> = {
  shiprocket: {
    id: "shiprocket",
    name: "Shiprocket",
    tagline: "Multi-courier aggregator (Delhivery, Blue Dart, Xpressbees, Ecom Express & more)",
    trackingUrlTemplate: "https://shiprocket.co/tracking/{tracking}",
    fields: [
      { key: "email", label: "API User Email", placeholder: "api-user@company.com", requiredInLive: true, hint: "Create an API user in Shiprocket Settings → API → Configure" },
      { key: "password", label: "API User Password", placeholder: "••••••••", secret: true, requiredInLive: true },
      { key: "pickupLocation", label: "Pickup Location Nickname", placeholder: "Primary", hint: "Must match your Shiprocket Pickup Address nickname" },
      { key: "channelId", label: "Channel ID (optional)", placeholder: "e.g. 123456" },
      { key: "useRealApiInSandbox", label: "Live Pincode & Rates in Sandbox", placeholder: "true", hint: "Uses real Shiprocket API for Pincode & Rate checks at Rs 0 cost even in Sandbox mode" },
      { key: "allowRealBookingInSandbox", label: "Allow Real Orders in Sandbox (Caution)", placeholder: "false", hint: "Keep 'false' so Dispatch uses Safe Simulator (0 real Shiprocket orders). Set 'true' only to create real Shiprocket orders while in Sandbox." },
      { key: "apiBaseUrl", label: "API Base URL (optional)", placeholder: "https://apiv2.shiprocket.in/v1/external", hint: "Leave empty for standard Shiprocket v2 endpoint" }
    ]
  },
  delhivery: {
    id: "delhivery",
    name: "Delhivery One",
    tagline: "Direct Surface & Air Express parcel + heavy freight network across India",
    trackingUrlTemplate: "https://www.delhivery.com/track/package/{tracking}",
    fields: [
      { key: "apiToken", label: "API Token", placeholder: "Delhivery One API token", secret: true, requiredInLive: true, hint: "Delhivery One → Settings → API Setup → Token" },
      { key: "pickupLocation", label: "Registered Warehouse Name", placeholder: "Plusmark Narolgam", requiredInLive: true, hint: "Exact pickup location name registered in Delhivery One" },
      { key: "clientName", label: "Client / Account Name (optional)", placeholder: "PLUSMARKSURFACE" },
      { key: "useStaging", label: "Use Staging Endpoint (staging-express.delhivery.com)", placeholder: "false", hint: "Set 'true' for Delhivery UAT/staging tokens" },
      { key: "allowRealBookingInSandbox", label: "Allow Real Bookings in Sandbox (Caution)", placeholder: "false", hint: "Keep 'false' to simulate AWB creation in Sandbox without real Delhivery pickups" }
    ]
  },
  amazon_shipping: {
    id: "amazon_shipping",
    name: "Amazon Shipping",
    tagline: "Amazon Easy Ship / ATS Pan-India Fulfillment Network (SP-API Shipping v2)",
    trackingUrlTemplate: "https://track.amazon.in/tracking/{tracking}",
    fields: [
      { key: "clientId", label: "LWA Client ID", placeholder: "amzn1.application-oa2-client...", requiredInLive: true },
      { key: "clientSecret", label: "LWA Client Secret", placeholder: "amzn1.oa2-cs.v1...", secret: true, requiredInLive: true },
      { key: "refreshToken", label: "SP-API Refresh Token", placeholder: "Atzr|...", secret: true, requiredInLive: true },
      { key: "awsAccessKeyId", label: "AWS IAM Access Key (optional)", placeholder: "AKIA... (only if required by your SP-API app)" },
      { key: "awsSecretAccessKey", label: "AWS IAM Secret Key (optional)", placeholder: "••••••••", secret: true },
      { key: "businessId", label: "Business / Channel ID", placeholder: "AmazonShipping_IN", hint: "Default: AmazonShipping_IN (India marketplace A21TJRUUN4KGV)" },
      { key: "allowRealBookingInSandbox", label: "Allow Real Bookings in Sandbox (Caution)", placeholder: "false", hint: "Keep 'false' to simulate AWB creation safely while testing in Sandbox" }
    ]
  },
  custom: {
    id: "custom",
    name: "Custom 3PL / Direct Courier API",
    tagline: "Connect Blue Dart, DTDC, NimbusPost, Pickrr, Shipyaari or own REST webhook",
    trackingUrlTemplate: "https://track.example.com/{tracking}",
    fields: [
      { key: "displayName", label: "Display Carrier Name", placeholder: "e.g. Blue Dart Express / NimbusPost" },
      { key: "serviceabilityUrl", label: "Rates / Serviceability Endpoint (POST/GET)", placeholder: "https://api.partner.in/v1/rates" },
      { key: "bookUrl", label: "Create Shipment / AWB Endpoint (POST)", placeholder: "https://api.partner.in/v1/shipments", requiredInLive: true },
      { key: "trackUrl", label: "Track AWB API Endpoint ({tracking} supported)", placeholder: "https://api.partner.in/v1/track/{tracking}" },
      { key: "cancelUrl", label: "Cancel / Intercept AWB Endpoint (POST)", placeholder: "https://api.partner.in/v1/cancel" },
      { key: "rtoUrl", label: "On-The-Way RTO Endpoint (optional POST, falls back to Cancel URL)", placeholder: "https://api.partner.in/v1/rto" },
      { key: "authHeader", label: "Authorization Header Value", placeholder: "Bearer sk_live_... or Token xxx", secret: true },
      { key: "extraHeadersJson", label: "Extra API Headers JSON (optional)", placeholder: "{\"x-api-key\":\"...\"}", secret: true, hint: "Optional JSON object of additional HTTP headers required by this courier API" },
      { key: "trackingUrlTemplate", label: "Customer Public Track URL Template", placeholder: "https://courier.in/track/{tracking}", hint: "Shown on customer orders & emails ({tracking} replaced with AWB)" },
      { key: "allowRealBookingInSandbox", label: "Allow Real Bookings in Sandbox (Caution)", placeholder: "false", hint: "Keep 'false' to simulate shipments locally while testing in Sandbox mode" }
    ]
  }
};

export function slugifyProviderId(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 40);
}

export function resolveAdapterType(id: string, adapterType?: string | null): BuiltinAdapterId {
  if (adapterType === "shiprocket" || adapterType === "delhivery" || adapterType === "amazon_shipping" || adapterType === "custom") {
    return adapterType;
  }
  if (id === "shiprocket" || id === "delhivery" || id === "amazon_shipping" || id === "custom") {
    return id;
  }
  return "custom";
}

export function getProviderCatalogMeta(
  id: string,
  adapterType?: string | null,
  customName?: string | null,
  customTagline?: string | null
): LogisticsProviderMeta {
  const adapter = resolveAdapterType(id, adapterType);
  const base = LOGISTICS_PROVIDER_CATALOG[adapter];
  return {
    ...base,
    id,
    name: customName?.trim() || base.name,
    tagline: customTagline?.trim() || base.tagline
  };
}

export type DefaultFulfilmentMode = "auto_after_cancel_window" | "manual" | "auto_immediate";
export type OrderFulfilmentOverride = "inherit" | "manual" | "auto_api";
export type AutoDispatchAction = "book_awb" | "push_order_only";
export type AutoCourierRule =
  | "cheapest"
  | "fastest"
  | "best_rated"
  | "recommended"
  | "preferred_courier"
  | "default_provider";
export type AutoDispatchState = "none" | "waiting_window" | "ready" | "assigned" | "skipped_manual" | "failed";

export const AUTO_COURIER_RULE_OPTIONS: { value: AutoCourierRule; label: string; description: string }[] = [
  { value: "cheapest", label: "Cheapest Rate", description: "Always assigns the lowest freight quote from active APIs" },
  { value: "fastest", label: "Fastest Delivery (ETD)", description: "Assigns the shortest estimated delivery time" },
  { value: "best_rated", label: "Highest Courier Rating", description: "Picks top-rated courier partner (Shiprocket rating)" },
  { value: "recommended", label: "Provider Recommended", description: "Follows Shiprocket's AI recommended courier ID" },
  { value: "preferred_courier", label: "My Preferred Courier Priority", description: "Matches your ordered courier preference list first" },
  { value: "default_provider", label: "Primary 3PL Partner", description: "Always prefers your primary logistics provider first" }
];

export interface LogisticsSettings {
  pickupName: string;
  contactName: string;
  phone: string;
  email: string;
  addressLine1: string;
  addressLine2: string;
  city: string;
  state: string;
  pincode: string;
  gstin: string;
  defaultProvider: LogisticsProviderId;
  defaultWeightGrams: number;
  defaultLengthCm: number;
  defaultBreadthCm: number;
  defaultHeightCm: number;
  packagePaddingCm: number;
  autoSelectCheapest: boolean;
  defaultDispatchNotes: string;
  /** Controls whether new orders wait for cancel window then auto-3PL, or stay Manual */
  defaultFulfilmentMode: DefaultFulfilmentMode;
  /** Sends instant email + Admin bell alert when new order arrives */
  notifyAdminOnNewOrder: boolean;
  /** Extra comma-separated admin notification email addresses */
  adminNotifyEmails: string;
  /** Uses Customer Cancellation / Free Window minutes before auto-assigning 3PL */
  useCancelWindowForAutoDispatch: boolean;
  /** Fallback / custom wait minutes before auto-assigning 3PL if cancel window is 0 or override enabled */
  autoDispatchDelayMinutes: number;
  /** How auto-dispatch picks a courier across enabled 3PL providers */
  autoCourierRule: AutoCourierRule;
  /** Comma-separated courier preference order (used when autoCourierRule = preferred_courier) */
  preferredCourierNames: string;
  /** Automatically request carrier pickup when auto-booking AWB */
  autoSchedulePickup: boolean;
  /** Whether Auto-3PL books full AWB+Label+Pickup or Amazon-style Order-Tab sync only */
  autoDispatchAction: AutoDispatchAction;
}

export interface ShiprocketOrderSyncRecord {
  orderId: string;
  orderNumber: string;
  provider: LogisticsProviderId;
  providerOrderId: string | null;
  providerShipmentId: string | null;
  carrierName: string;
  serviceName: string;
  mode: ProviderMode;
  sandbox: boolean;
  parcel: ParcelDimensions;
  syncedAt: string;
  note?: string | null;
}

export function shiprocketOrderSyncKey(orderId: string): string {
  return `shiprocket_order_sync:${orderId}`;
}

export function normalizeShiprocketOrderSync(raw: unknown): ShiprocketOrderSyncRecord | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.orderId !== "string" || !r.orderId.trim()) return null;
  const p = r.parcel && typeof r.parcel === "object" ? (r.parcel as Partial<ParcelDimensions>) : {};
  return {
    orderId: r.orderId.trim(),
    orderNumber: typeof r.orderNumber === "string" ? r.orderNumber : "",
    provider: typeof r.provider === "string" && r.provider ? r.provider : "shiprocket",
    providerOrderId: typeof r.providerOrderId === "string" && r.providerOrderId ? r.providerOrderId : null,
    providerShipmentId: typeof r.providerShipmentId === "string" && r.providerShipmentId ? r.providerShipmentId : null,
    carrierName: typeof r.carrierName === "string" && r.carrierName ? r.carrierName : "Shiprocket (Orders Tab)",
    serviceName:
      typeof r.serviceName === "string" && r.serviceName ? r.serviceName : "Awaiting AWB inside Shiprocket",
    mode: r.mode === "live" ? "live" : "sandbox",
    sandbox: Boolean(r.sandbox),
    parcel: {
      weightGrams: Number(p.weightGrams) || 3500,
      lengthCm: Number(p.lengthCm) || 95,
      breadthCm: Number(p.breadthCm) || 65,
      heightCm: Number(p.heightCm) || 8
    },
    syncedAt: typeof r.syncedAt === "string" && r.syncedAt ? r.syncedAt : new Date().toISOString(),
    note: typeof r.note === "string" ? r.note : null
  };
}

export const DEFAULT_LOGISTICS_SETTINGS: LogisticsSettings = {
  pickupName: "Plusmark Narolgam Works",
  contactName: "Dispatch Desk",
  phone: "9898000000",
  email: "dispatch@plusmark.in",
  addressLine1: "Narolgam Industrial Estate",
  addressLine2: "Narol",
  city: "Ahmedabad",
  state: "Gujarat",
  pincode: "382405",
  gstin: "",
  defaultProvider: "shiprocket",
  defaultWeightGrams: 3500,
  defaultLengthCm: 95,
  defaultBreadthCm: 65,
  defaultHeightCm: 8,
  packagePaddingCm: 5,
  autoSelectCheapest: true,
  defaultDispatchNotes: "Handle Flat Board Carefully — Writing Board",
  defaultFulfilmentMode: "manual",
  notifyAdminOnNewOrder: true,
  adminNotifyEmails: "",
  useCancelWindowForAutoDispatch: true,
  autoDispatchDelayMinutes: 60,
  autoCourierRule: "cheapest",
  preferredCourierNames: "Delhivery, Blue Dart, Xpressbees",
  autoSchedulePickup: true,
  autoDispatchAction: "book_awb"
};

export function normalizeLogisticsSettings(raw: unknown): LogisticsSettings {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return { ...DEFAULT_LOGISTICS_SETTINGS };
  }
  const r = raw as Record<string, unknown>;
  const str = (k: keyof LogisticsSettings, fb: string) =>
    typeof r[k] === "string" && (r[k] as string).trim() ? (r[k] as string).trim() : fb;
  const num = (k: keyof LogisticsSettings, fb: number, min = 0) => {
    const v = Number(r[k]);
    return Number.isFinite(v) && v >= min ? v : fb;
  };
  const defProv = typeof r.defaultProvider === "string" ? r.defaultProvider.trim().toLowerCase() : "";
  const rawMode = r.defaultFulfilmentMode;
  const rawRule = r.autoCourierRule;
  return {
    pickupName: str("pickupName", DEFAULT_LOGISTICS_SETTINGS.pickupName),
    contactName: str("contactName", DEFAULT_LOGISTICS_SETTINGS.contactName),
    phone: str("phone", DEFAULT_LOGISTICS_SETTINGS.phone),
    email: str("email", DEFAULT_LOGISTICS_SETTINGS.email),
    addressLine1: str("addressLine1", DEFAULT_LOGISTICS_SETTINGS.addressLine1),
    addressLine2: typeof r.addressLine2 === "string" ? r.addressLine2.trim() : DEFAULT_LOGISTICS_SETTINGS.addressLine2,
    city: str("city", DEFAULT_LOGISTICS_SETTINGS.city),
    state: str("state", DEFAULT_LOGISTICS_SETTINGS.state),
    pincode: /^[1-9][0-9]{5}$/.test(String(r.pincode ?? "")) ? String(r.pincode) : DEFAULT_LOGISTICS_SETTINGS.pincode,
    gstin: typeof r.gstin === "string" ? r.gstin.trim().toUpperCase() : "",
    defaultProvider: /^[a-z0-9][a-z0-9_-]{1,40}$/.test(defProv)
      ? defProv
      : DEFAULT_LOGISTICS_SETTINGS.defaultProvider,
    defaultWeightGrams: Math.round(num("defaultWeightGrams", DEFAULT_LOGISTICS_SETTINGS.defaultWeightGrams, 100)),
    defaultLengthCm: num("defaultLengthCm", DEFAULT_LOGISTICS_SETTINGS.defaultLengthCm, 5),
    defaultBreadthCm: num("defaultBreadthCm", DEFAULT_LOGISTICS_SETTINGS.defaultBreadthCm, 5),
    defaultHeightCm: num("defaultHeightCm", DEFAULT_LOGISTICS_SETTINGS.defaultHeightCm, 1),
    packagePaddingCm: num("packagePaddingCm", DEFAULT_LOGISTICS_SETTINGS.packagePaddingCm, 0),
    autoSelectCheapest: typeof r.autoSelectCheapest === "boolean" ? r.autoSelectCheapest : DEFAULT_LOGISTICS_SETTINGS.autoSelectCheapest,
    defaultDispatchNotes: str("defaultDispatchNotes", DEFAULT_LOGISTICS_SETTINGS.defaultDispatchNotes),
    defaultFulfilmentMode:
      rawMode === "manual" || rawMode === "auto_immediate" || rawMode === "auto_after_cancel_window"
        ? rawMode
        : DEFAULT_LOGISTICS_SETTINGS.defaultFulfilmentMode,
    notifyAdminOnNewOrder:
      typeof r.notifyAdminOnNewOrder === "boolean" ? r.notifyAdminOnNewOrder : DEFAULT_LOGISTICS_SETTINGS.notifyAdminOnNewOrder,
    adminNotifyEmails: typeof r.adminNotifyEmails === "string" ? r.adminNotifyEmails.trim() : "",
    useCancelWindowForAutoDispatch:
      typeof r.useCancelWindowForAutoDispatch === "boolean"
        ? r.useCancelWindowForAutoDispatch
        : DEFAULT_LOGISTICS_SETTINGS.useCancelWindowForAutoDispatch,
    autoDispatchDelayMinutes: Math.max(
      0,
      Math.round(num("autoDispatchDelayMinutes", DEFAULT_LOGISTICS_SETTINGS.autoDispatchDelayMinutes, 0))
    ),
    autoCourierRule:
      rawRule === "fastest" ||
      rawRule === "best_rated" ||
      rawRule === "recommended" ||
      rawRule === "preferred_courier" ||
      rawRule === "default_provider" ||
      rawRule === "cheapest"
        ? rawRule
        : DEFAULT_LOGISTICS_SETTINGS.autoCourierRule,
    preferredCourierNames:
      typeof r.preferredCourierNames === "string"
        ? r.preferredCourierNames.trim()
        : DEFAULT_LOGISTICS_SETTINGS.preferredCourierNames,
    autoSchedulePickup:
      typeof r.autoSchedulePickup === "boolean" ? r.autoSchedulePickup : DEFAULT_LOGISTICS_SETTINGS.autoSchedulePickup,
    autoDispatchAction:
      r.autoDispatchAction === "push_order_only" ? "push_order_only" : DEFAULT_LOGISTICS_SETTINGS.autoDispatchAction
  };
}

export interface TrackingCheckpoint {
  at: string;
  status: string;
  normalizedStatus?: ShipmentStatus;
  location: string | null;
  activity: string;
}

export interface ServiceabilityQuote {
  provider: LogisticsProviderId;
  providerName: string;
  mode: ProviderMode;
  courierCode: string;
  courierName: string;
  serviceName: string;
  rateInr: number;
  freightChargeInr?: number | null;
  codChargeInr?: number | null;
  rtoChargeInr?: number | null;
  minWeightKg?: number | null;
  codAvailable: boolean;
  prepaidAvailable: boolean;
  estimatedDays: number | null;
  etd: string | null;
  rating?: number | null;
  isSurface?: boolean;
  recommended?: boolean;
}

export interface CourierSelectionResult {
  selected: ServiceabilityQuote | null;
  strategyUsed: AutoCourierRule;
  matchedPreference: string | null;
  reason: string;
}

export function selectCourierQuoteWithReason(
  quotes: ServiceabilityQuote[],
  settings: LogisticsSettings,
  providers: { id: string }[]
): CourierSelectionResult {
  const rule = settings.autoCourierRule;
  if (quotes.length === 0) {
    return { selected: null, strategyUsed: rule, matchedPreference: null, reason: "No serviceable quotes available" };
  }
  const byRate = (a: ServiceabilityQuote, b: ServiceabilityQuote) =>
    (a.rateInr || 999999) - (b.rateInr || 999999) || (a.estimatedDays ?? 99) - (b.estimatedDays ?? 99);

  if (rule === "preferred_courier" && settings.preferredCourierNames.trim()) {
    const prefs = settings.preferredCourierNames
      .split(",")
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);
    for (const pref of prefs) {
      const matches = quotes.filter(
        (q) => q.courierName.toLowerCase().includes(pref) || q.serviceName.toLowerCase().includes(pref)
      );
      if (matches.length > 0) {
        const picked = [...matches].sort(byRate)[0];
        return {
          selected: picked,
          strategyUsed: rule,
          matchedPreference: pref,
          reason: `Matched preferred courier "${pref}"`
        };
      }
    }
    const fb = [...quotes].sort(byRate)[0];
    return {
      selected: fb,
      strategyUsed: rule,
      matchedPreference: null,
      reason: "Preferred couriers unavailable on this lane — fell back to lowest rate"
    };
  }

  if (rule === "recommended") {
    const recs = quotes.filter((q) => q.recommended);
    if (recs.length > 0) {
      const picked = [...recs].sort(byRate)[0];
      return {
        selected: picked,
        strategyUsed: rule,
        matchedPreference: null,
        reason: "Selected by provider recommendation API"
      };
    }
  }

  if (rule === "best_rated") {
    const withRatings = quotes.filter((q) => typeof q.rating === "number" && q.rating > 0);
    if (withRatings.length > 0) {
      const picked = [...withRatings].sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0) || byRate(a, b))[0];
      return {
        selected: picked,
        strategyUsed: rule,
        matchedPreference: null,
        reason: `Highest rating (${picked.rating?.toFixed(1)}★)`
      };
    }
  }

  if (rule === "fastest") {
    const picked = [...quotes].sort(
      (a, b) => (a.estimatedDays ?? 99) - (b.estimatedDays ?? 99) || byRate(a, b)
    )[0];
    return {
      selected: picked,
      strategyUsed: rule,
      matchedPreference: null,
      reason: picked.estimatedDays ? `Fastest ETA (${picked.estimatedDays} days)` : "Fastest available option"
    };
  }

  if (rule === "default_provider") {
    const forDef = quotes.filter((q) => q.provider === settings.defaultProvider);
    if (forDef.length > 0) {
      return {
        selected: [...forDef].sort(byRate)[0],
        strategyUsed: rule,
        matchedPreference: settings.defaultProvider,
        reason: `Primary partner (${settings.defaultProvider})`
      };
    }
    for (const p of providers) {
      const hit = quotes.filter((q) => q.provider === p.id);
      if (hit.length > 0) {
        return {
          selected: [...hit].sort(byRate)[0],
          strategyUsed: rule,
          matchedPreference: p.id,
          reason: `Priority partner fallback (${p.id})`
        };
      }
    }
  }

  const cheapest = [...quotes].sort(byRate)[0];
  return {
    selected: cheapest,
    strategyUsed: rule,
    matchedPreference: null,
    reason: cheapest.rateInr > 0 ? `Lowest rate (₹${cheapest.rateInr})` : "Lowest rate available"
  };
}

export interface ProviderQuoteError {
  provider: LogisticsProviderId;
  providerName: string;
  error: string;
}

export interface ParcelDimensions {
  weightGrams: number;
  lengthCm: number;
  breadthCm: number;
  heightCm: number;
}

const SIZE_FT_RE = /(\d+(?:\.\d+)?)\s*[x×*]\s*(\d+(?:\.\d+)?)\s*(?:ft|feet)?/i;
const SIZE_MM_CM_RE = /(\d+(?:\.\d+)?)\s*[x×*]\s*(\d+(?:\.\d+)?)\s*(cm|mm)/i;

export function estimateSingleItemParcelDefaults(
  sizeLabel: string | null | undefined,
  paddingCm = 5
): { weight_g: number; length_cm: number; breadth_cm: number; height_cm: number } {
  const lbl = String(sizeLabel ?? "");
  let wCm = 60;
  let lCm = 90;
  const mmMatch = lbl.match(SIZE_MM_CM_RE);
  const ftMatch = !mmMatch ? lbl.match(SIZE_FT_RE) : null;

  if (mmMatch) {
    const a = Number(mmMatch[1]);
    const b = Number(mmMatch[2]);
    const factor = mmMatch[3].toLowerCase() === "mm" ? 0.1 : 1;
    lCm = Math.max(a, b) * factor;
    wCm = Math.min(a, b) * factor;
  } else if (ftMatch) {
    const a = Number(ftMatch[1]);
    const b = Number(ftMatch[2]);
    lCm = Math.max(a, b) * 30.48;
    wCm = Math.min(a, b) * 30.48;
  }
  const areaSqFt = (lCm * wCm) / 929.03;
  return {
    weight_g: Math.max(850, Math.round(areaSqFt * 650 + 450)),
    length_cm: Math.max(15, Math.round(lCm + paddingCm)),
    breadth_cm: Math.max(15, Math.round(wCm + paddingCm)),
    height_cm: 6
  };
}

/**
 * Computes real parcel dimensions & weight for Plusmark items, preferring explicit
 * variant weight/dimensions (`weight_g`, `length_cm`, `breadth_cm`, `height_cm`)
 * and falling back to size-label board estimates + box padding when unset.
 */
export function estimateParcelForItems(
  items: {
    quantity: number;
    variant_label?: string | null;
    weight_g?: number | null;
    length_cm?: number | null;
    breadth_cm?: number | null;
    height_cm?: number | null;
  }[],
  settings: LogisticsSettings
): ParcelDimensions {
  if (!items || items.length === 0) {
    return {
      weightGrams: settings.defaultWeightGrams,
      lengthCm: settings.defaultLengthCm,
      breadthCm: settings.defaultBreadthCm,
      heightCm: settings.defaultHeightCm
    };
  }

  let totalWeightG = 0;
  let maxL = 0;
  let maxB = 0;
  let totalH = 0;
  let hasExplicitHeight = false;

  for (const item of items) {
    const qty = Math.max(1, Number(item.quantity) || 1);
    const est = estimateSingleItemParcelDefaults(item.variant_label, settings.packagePaddingCm);

    const itemL =
      item.length_cm && Number(item.length_cm) > 0
        ? Math.round(Number(item.length_cm))
        : item.variant_label
          ? est.length_cm
          : settings.defaultLengthCm;
    const itemB =
      item.breadth_cm && Number(item.breadth_cm) > 0
        ? Math.round(Number(item.breadth_cm))
        : item.variant_label
          ? est.breadth_cm
          : settings.defaultBreadthCm;

    maxL = Math.max(maxL, itemL);
    maxB = Math.max(maxB, itemB);

    if (item.height_cm && Number(item.height_cm) > 0) {
      hasExplicitHeight = true;
      totalH += Math.min(qty * Number(item.height_cm), 45);
    } else {
      totalH += Math.min(qty * 3.2, 24);
    }

    if (item.weight_g && Number(item.weight_g) > 0) {
      totalWeightG += Number(item.weight_g) * qty;
    } else {
      totalWeightG += est.weight_g * qty;
    }
  }

  return {
    weightGrams: Math.max(500, Math.round(totalWeightG || settings.defaultWeightGrams)),
    lengthCm: Math.max(15, maxL || settings.defaultLengthCm),
    breadthCm: Math.max(15, maxB || settings.defaultBreadthCm),
    heightCm: Math.max(4, Math.min(90, Math.round(hasExplicitHeight ? totalH : totalH + 3)))
  };
}

/**
 * Normalizes disparate status strings from Amazon Shipping, Shiprocket,
 * Delhivery, and Custom couriers into Plusmark's `shipments.status` enum.
 */
export function normalize3plStatus(rawStatus: string | number | null | undefined): ShipmentStatus {
  const s = String(rawStatus ?? "").trim().toLowerCase();
  if (!s) return "in_transit";
  if (/(^|[_\s-])(delivered|dlvd|pod_captured|shipment_delivered)([_\s-]|$)/.test(s) || s === "7") {
    return "delivered";
  }
  if (/(out[\s_-]*for[\s_-]*delivery|ofd)/.test(s) || s === "17") {
    return "out_for_delivery";
  }
  if (/(rto|returned|return_to_origin|undelivered_rto|dto)/.test(s) || s === "9" || s === "10" || s === "14") {
    return "returned";
  }
  if (/(cancel|failed|lost|damaged|ndr|exception|undelivered|pickup_exception)/.test(s) || s === "8" || s === "12") {
    return "failed";
  }
  if (/(manifest|pickup[\s_-]*(scheduled|requested)|new|booked|label|pending|awaiting)/.test(s) || s === "1" || s === "2" || s === "3") {
    return "pending";
  }
  if (/(picked[\s_-]*up|shipped|dispatched|handed[\s_-]*over)/.test(s) || s === "6" || s === "19") {
    return "dispatched";
  }
  if (/(in[\s_-]*transit|transit|arrived|departed|hub|reached|bagged)/.test(s) || s === "18" || s === "20") {
    return "in_transit";
  }
  return "in_transit";
}

export function maskSecret(val: string | null | undefined): string {
  const clean = (val ?? "").trim();
  if (!clean) return "";
  if (clean.length <= 6) return "••••••";
  return `${clean.slice(0, 3)}••••••${clean.slice(-4)}`;
}

export function isMaskedPlaceholder(val: string | null | undefined): boolean {
  return typeof val === "string" && val.includes("••••");
}
