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
      { key: "channelId", label: "Channel ID (optional)", placeholder: "e.g. 123456" }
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
      { key: "useStaging", label: "Use Staging Endpoint (staging-express.delhivery.com)", placeholder: "false", hint: "Set 'true' for Delhivery UAT/staging tokens" }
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
      { key: "businessId", label: "Business / Channel ID", placeholder: "AmazonShipping_IN", hint: "Default: AmazonShipping_IN (India marketplace A21TJRUUN4KGV)" }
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
      { key: "trackingUrlTemplate", label: "Customer Public Track URL Template", placeholder: "https://courier.in/track/{tracking}", hint: "Shown on customer orders & emails ({tracking} replaced with AWB)" }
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
export type AutoCourierRule = "cheapest" | "fastest" | "default_provider";
export type AutoDispatchState = "none" | "waiting_window" | "ready" | "assigned" | "skipped_manual" | "failed";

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
  /** Automatically request carrier pickup when auto-booking AWB */
  autoSchedulePickup: boolean;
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
  autoSchedulePickup: true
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
      rawRule === "fastest" || rawRule === "default_provider" || rawRule === "cheapest"
        ? rawRule
        : DEFAULT_LOGISTICS_SETTINGS.autoCourierRule,
    autoSchedulePickup:
      typeof r.autoSchedulePickup === "boolean" ? r.autoSchedulePickup : DEFAULT_LOGISTICS_SETTINGS.autoSchedulePickup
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
  codAvailable: boolean;
  prepaidAvailable: boolean;
  estimatedDays: number | null;
  etd: string | null;
  rating?: number | null;
  isSurface?: boolean;
  recommended?: boolean;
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

/**
 * Estimates real parcel dimensions & weight for Plusmark boards when explicit
 * variant weights are missing, factoring in flat board size + box padding.
 */
export function estimateParcelForItems(
  items: { quantity: number; variant_label?: string | null; weight_g?: number | null }[],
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

  for (const item of items) {
    const qty = Math.max(1, Number(item.quantity) || 1);
    const lbl = String(item.variant_label ?? "");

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
    } else {
      lCm = settings.defaultLengthCm;
      wCm = settings.defaultBreadthCm;
    }

    maxL = Math.max(maxL, Math.round(lCm + settings.packagePaddingCm));
    maxB = Math.max(maxB, Math.round(wCm + settings.packagePaddingCm));
    totalH += Math.min(qty * 3.2, 24);

    if (item.weight_g && Number(item.weight_g) > 0) {
      totalWeightG += Number(item.weight_g) * qty;
    } else {
      const areaSqFt = (lCm * wCm) / 929.03;
      const unitWeightG = Math.max(850, Math.round(areaSqFt * 650 + 450));
      totalWeightG += unitWeightG * qty;
    }
  }

  return {
    weightGrams: Math.max(500, Math.round(totalWeightG || settings.defaultWeightGrams)),
    lengthCm: Math.max(15, maxL || settings.defaultLengthCm),
    breadthCm: Math.max(15, maxB || settings.defaultBreadthCm),
    heightCm: Math.max(4, Math.min(90, Math.round(totalH + 3)))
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
