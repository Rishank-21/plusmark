import {
  LOGISTICS_PROVIDER_CATALOG,
  getProviderCatalogMeta,
  normalize3plStatus,
  resolveAdapterType,
  type BuiltinAdapterId,
  type LogisticsProviderId,
  type LogisticsSettings,
  type ParcelDimensions,
  type ProviderMode,
  type ServiceabilityQuote,
  type TrackingCheckpoint
} from "@/lib/logistics/types";
import type { ShipmentStatus } from "@/types";

export interface ProviderConfigRecord {
  id: LogisticsProviderId;
  adapterType?: BuiltinAdapterId;
  name: string;
  tagline?: string | null;
  isCustom?: boolean;
  enabled: boolean;
  mode: ProviderMode;
  priority: number;
  credentials: Record<string, string>;
  webhook_secret: string | null;
  persistInternalCreds?: (patch: Record<string, string>) => Promise<void>;
}

export interface RateLookupInput {
  pickupPincode: string;
  deliveryPincode: string;
  parcel: ParcelDimensions;
  isCod: boolean;
  declaredValueInr: number;
}

export interface BookShipmentInput {
  orderId: string;
  orderNumber: string;
  placedAt: string;
  paymentMethod: "razorpay" | "cod";
  totalInr: number;
  customerEmail: string;
  shippingAddress: {
    recipientName: string;
    phone: string;
    line1: string;
    line2?: string | null;
    city: string;
    state: string;
    pincode: string;
  };
  items: {
    name: string;
    sku: string;
    quantity: number;
    unitPriceInr: number;
    hsnCode?: string | null;
  }[];
  parcel: ParcelDimensions;
  courierCode?: string;
  serviceName?: string;
  schedulePickup?: boolean;
  notes?: string;
  existingProviderOrderId?: string | null;
  existingProviderShipmentId?: string | null;
}

export interface BookedShipmentOutput {
  provider: LogisticsProviderId;
  carrierId: string;
  carrierName: string;
  serviceName: string;
  awb: string;
  trackingUrl: string;
  providerOrderId: string | null;
  providerShipmentId: string | null;
  labelUrl: string | null;
  invoiceUrl?: string | null;
  manifestUrl: string | null;
  pickupToken: string | null;
  shippingCostInr: number | null;
  etaFrom: string | null;
  etaTo: string | null;
  raw: unknown;
}

export interface PincodeDetailsOutput {
  postcode: string;
  city: string | null;
  state: string | null;
  serviceable: boolean;
  codAvailable: boolean;
  courierCount: number;
  source: string;
}

export interface ShiprocketPickupLocation {
  id?: number;
  pickupLocation: string;
  pinCode: string;
  city: string;
  state: string;
  address: string;
  phone: string;
  status?: number;
}

export interface LiveTrackingOutput {
  provider: LogisticsProviderId;
  awb: string;
  status: ShipmentStatus;
  rawStatus: string;
  location: string | null;
  activity: string;
  eventTime: string;
  etaTo: string | null;
  checkpoints: TrackingCheckpoint[];
  raw: unknown;
}

/* -------------------------------------------------------------------------- */
/* Helpers: Volumetric Weight, Sandbox Simulation & Web Crypto AWS SigV4      */
/* -------------------------------------------------------------------------- */

const shiprocketTokenCache = new Map<string, { token: string; expiresAt: number }>();
const amazonTokenCache = new Map<string, { token: string; expiresAt: number }>();

function shiprocketCredHash(creds: Record<string, string>): string {
  const raw = `${shiprocketBaseUrl(creds)}|${(creds.email ?? "").trim()}|${(creds.password ?? "").trim()}`;
  let h = 2166136261;
  for (let i = 0; i < raw.length; i++) {
    h ^= raw.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(16);
}

function parseRetryDelayMs(res: Response, attempt: number): number {
  const retryAfter = res.headers.get("retry-after");
  if (retryAfter) {
    const sec = Number(retryAfter);
    if (Number.isFinite(sec) && sec > 0) return Math.min(2500, Math.max(200, Math.round(sec * 1000)));
  }
  return attempt === 0 ? 300 : 850;
}

async function fetchWith429Retry(url: string, init: RequestInit, maxRetries = 2): Promise<Response> {
  let attempt = 0;
  while (true) {
    const res = await fetch(url, init);
    if (
      attempt < maxRetries &&
      (res.status === 429 || res.status === 502 || res.status === 503 || res.status === 504)
    ) {
      await res.text().catch(() => "");
      const waitMs = parseRetryDelayMs(res, attempt);
      attempt += 1;
      await new Promise((r) => setTimeout(r, waitMs));
      continue;
    }
    return res;
  }
}

function chargeableWeightKg(parcel: ParcelDimensions): number {
  const actualKg = Math.max(0.5, parcel.weightGrams / 1000);
  const volumetricKg = Math.max(0, (parcel.lengthCm * parcel.breadthCm * parcel.heightCm) / 5000);
  return Math.max(actualKg, Math.round(volumetricKg * 100) / 100);
}

function zoneMultiplier(pickupPin: string, dropPin: string): { label: string; factor: number; days: number } {
  const p2 = pickupPin.slice(0, 2);
  const d2 = dropPin.slice(0, 2);
  if (p2 === d2) return { label: "Regional", factor: 1, days: 2 };
  if (["38", "39", "36", "37", "40", "41"].includes(d2)) return { label: "West Zone", factor: 1.2, days: 3 };
  if (["11", "12", "56", "60", "50", "70"].includes(d2)) return { label: "Metro", factor: 1.35, days: 4 };
  return { label: "Pan-India", factor: 1.55, days: 6 };
}

function addDaysIsoDate(days: number): string {
  const dt = new Date(Date.now() + days * 86_400_000);
  return dt.toISOString().slice(0, 10);
}

function trackingUrlFromTemplate(tpl: string | undefined, awb: string): string {
  const base = tpl || "https://www.delhivery.com/track/package/{tracking}";
  return base.replace(/\{tracking\}/gi, encodeURIComponent(awb));
}

function cleanPhone10(raw: string): string {
  const digits = String(raw ?? "").replace(/\D/g, "");
  return digits.length >= 10 ? digits.slice(-10) : digits.padStart(10, "9");
}

function sanitizeJsonError(resStatus: number, text: string): string {
  try {
    const j = JSON.parse(text) as Record<string, unknown>;
    const msg = j.message || j.error || j.errors || j.rmk;
    if (typeof msg === "string" && msg.trim()) return `${resStatus}: ${msg.trim()}`;
    if (msg) return `${resStatus}: ${JSON.stringify(msg).slice(0, 220)}`;
  } catch {
    /* fallback to slice */
  }
  return `HTTP ${resStatus}: ${text.slice(0, 220) || "Provider API error"}`;
}

async function sha256Hex(msg: string): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(msg));
  return Array.from(new Uint8Array(buf))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

async function hmacRaw(key: Uint8Array | string, data: string): Promise<Uint8Array> {
  const rawKey = typeof key === "string" ? new TextEncoder().encode(key) : key;
  const keyBuf = new Uint8Array(rawKey).buffer;
  const cryptoKey = await crypto.subtle.importKey(
    "raw",
    keyBuf,
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const sig = await crypto.subtle.sign("HMAC", cryptoKey, new TextEncoder().encode(data));
  return new Uint8Array(sig);
}

async function signAwsV4Headers(opts: {
  method: string;
  url: string;
  body: string;
  accessToken: string;
  awsAccessKeyId: string;
  awsSecretAccessKey: string;
  region?: string;
  service?: string;
}): Promise<Record<string, string>> {
  const region = opts.region ?? "eu-west-1";
  const service = opts.service ?? "execute-api";
  const parsed = new URL(opts.url);
  const now = new Date();
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, "");
  const dateStamp = amzDate.slice(0, 8);
  const payloadHash = await sha256Hex(opts.body);

  const canonicalHeaders =
    `host:${parsed.host}\n` +
    `x-amz-access-token:${opts.accessToken}\n` +
    `x-amz-date:${amzDate}\n`;
  const signedHeaders = "host;x-amz-access-token;x-amz-date";
  const canonicalQuery = Array.from(parsed.searchParams.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`)
    .join("&");

  const canonicalRequest = [
    opts.method.toUpperCase(),
    parsed.pathname,
    canonicalQuery,
    canonicalHeaders,
    signedHeaders,
    payloadHash
  ].join("\n");

  const scope = `${dateStamp}/${region}/${service}/aws4_request`;
  const stringToSign = ["AWS4-HMAC-SHA256", amzDate, scope, await sha256Hex(canonicalRequest)].join("\n");

  const kDate = await hmacRaw(`AWS4${opts.awsSecretAccessKey}`, dateStamp);
  const kRegion = await hmacRaw(kDate, region);
  const kService = await hmacRaw(kRegion, service);
  const kSigning = await hmacRaw(kService, "aws4_request");
  const sigBytes = await hmacRaw(kSigning, stringToSign);
  const signature = Array.from(sigBytes)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");

  return {
    "x-amz-access-token": opts.accessToken,
    "x-amz-date": amzDate,
    Authorization: `AWS4-HMAC-SHA256 Credential=${opts.awsAccessKeyId}/${scope}, SignedHeaders=${signedHeaders}, Signature=${signature}`
  };
}

/* -------------------------------------------------------------------------- */
/* Sandbox Simulator (Safe E2E test mode for all 4 providers)                 */
/* -------------------------------------------------------------------------- */

function simulateRates(
  cfg: ProviderConfigRecord,
  input: RateLookupInput
): ServiceabilityQuote[] {
  const adapter = resolveAdapterType(cfg.id, cfg.adapterType);
  const billKg = chargeableWeightKg(input.parcel);
  const zone = zoneMultiplier(input.pickupPincode, input.deliveryPincode);
  const codExtra = input.isCod ? 45 : 0;

  if (adapter === "shiprocket") {
    const base = Math.round((78 + billKg * 46) * zone.factor + codExtra);
    return [
      {
        provider: cfg.id,
        providerName: cfg.name,
        mode: "sandbox",
        courierCode: "SR_DELHIVERY_SURFACE",
        courierName: `${cfg.name} · Delhivery Surface`,
        serviceName: "Surface 5kg+",
        rateInr: base,
        codAvailable: true,
        prepaidAvailable: true,
        estimatedDays: zone.days + 1,
        etd: addDaysIsoDate(zone.days + 1),
        rating: 4.5,
        isSurface: true,
        recommended: true
      },
      {
        provider: cfg.id,
        providerName: cfg.name,
        mode: "sandbox",
        courierCode: "SR_BLUEDART_AIR",
        courierName: `${cfg.name} · Blue Dart Air`,
        serviceName: "Priority Air",
        rateInr: Math.round(base * 1.42),
        codAvailable: true,
        prepaidAvailable: true,
        estimatedDays: Math.max(2, zone.days - 1),
        etd: addDaysIsoDate(Math.max(2, zone.days - 1)),
        rating: 4.8,
        isSurface: false
      }
    ];
  }

  if (adapter === "delhivery") {
    const base = Math.round((72 + billKg * 44) * zone.factor + codExtra);
    return [
      {
        provider: cfg.id,
        providerName: cfg.name,
        mode: "sandbox",
        courierCode: "S",
        courierName: `${cfg.name} Surface`,
        serviceName: "Heavy Surface",
        rateInr: base,
        codAvailable: true,
        prepaidAvailable: true,
        estimatedDays: zone.days + 1,
        etd: addDaysIsoDate(zone.days + 1),
        rating: 4.6,
        isSurface: true
      },
      {
        provider: cfg.id,
        providerName: cfg.name,
        mode: "sandbox",
        courierCode: "E",
        courierName: `${cfg.name} Express`,
        serviceName: "Air Express",
        rateInr: Math.round(base * 1.38),
        codAvailable: true,
        prepaidAvailable: true,
        estimatedDays: Math.max(2, zone.days - 1),
        etd: addDaysIsoDate(Math.max(2, zone.days - 1)),
        rating: 4.7,
        isSurface: false
      }
    ];
  }

  if (adapter === "amazon_shipping") {
    const base = Math.round((85 + billKg * 49) * zone.factor + codExtra);
    return [
      {
        provider: cfg.id,
        providerName: cfg.name,
        mode: "sandbox",
        courierCode: "AMZN_IN_STD",
        courierName: cfg.name,
        serviceName: "ATS Standard",
        rateInr: base,
        codAvailable: true,
        prepaidAvailable: true,
        estimatedDays: zone.days,
        etd: addDaysIsoDate(zone.days),
        rating: 4.9,
        isSurface: true
      }
    ];
  }

  const label = cfg.credentials.displayName || cfg.name || "Custom 3PL Partner";
  return [
    {
      provider: cfg.id,
      providerName: label,
      mode: "sandbox",
      courierCode: `${cfg.id.toUpperCase()}_STD`,
      courierName: label,
      serviceName: "Standard Parcel",
      rateInr: Math.round((75 + billKg * 45) * zone.factor + codExtra),
      codAvailable: true,
      prepaidAvailable: true,
      estimatedDays: zone.days + 1,
      etd: addDaysIsoDate(zone.days + 1),
      rating: 4.3,
      isSurface: true
    }
  ];
}

function simulateBook(
  cfg: ProviderConfigRecord,
  input: BookShipmentInput,
  settings: LogisticsSettings
): BookedShipmentOutput {
  const adapter = resolveAdapterType(cfg.id, cfg.adapterType);
  const prefix =
    adapter === "shiprocket"
      ? "SR"
      : adapter === "delhivery"
        ? "DLV"
        : adapter === "amazon_shipping"
          ? "AMZ"
          : (cfg.id.replace(/[^a-z0-9]/gi, "").slice(0, 3).toUpperCase() || "C3P");
  const suffix = `${Date.now().toString().slice(-6)}${Math.floor(100 + Math.random() * 899)}`;
  const awb = `${prefix}${suffix}`;
  const quotes = simulateRates(cfg, {
    pickupPincode: settings.pincode,
    deliveryPincode: input.shippingAddress.pincode,
    parcel: input.parcel,
    isCod: input.paymentMethod === "cod",
    declaredValueInr: input.totalInr
  });
  const chosen = quotes.find((q) => q.courierCode === input.courierCode) ?? quotes[0];

  const meta = getProviderCatalogMeta(cfg.id, adapter, cfg.name);
  const tpl = cfg.credentials.trackingUrlTemplate || meta.trackingUrlTemplate;

  return {
    provider: cfg.id,
    carrierId: cfg.id,
    carrierName: chosen?.courierName || cfg.name,
    serviceName: chosen?.serviceName || input.serviceName || "Standard (Sandbox)",
    awb,
    trackingUrl: trackingUrlFromTemplate(tpl, awb),
    providerOrderId: `${prefix}-ORD-${input.orderNumber}`,
    providerShipmentId: `${prefix}-SHP-${suffix}`,
    labelUrl: null,
    manifestUrl: null,
    pickupToken: input.schedulePickup !== false ? `PKP-${suffix.slice(-5)}` : null,
    shippingCostInr: chosen?.rateInr ?? null,
    etaFrom: addDaysIsoDate(Math.max(2, (chosen?.estimatedDays ?? 4) - 1)),
    etaTo: chosen?.etd ?? addDaysIsoDate(5),
    raw: { sandbox: true, simulatedAt: new Date().toISOString(), carrier: chosen }
  };
}

function simulateTrack(
  cfg: ProviderConfigRecord,
  awb: string,
  currentStatus?: string | null
): LiveTrackingOutput {
  const nowIso = new Date().toISOString();
  const nextStatus: ShipmentStatus =
    currentStatus === "dispatched"
      ? "in_transit"
      : currentStatus === "in_transit"
        ? "out_for_delivery"
        : currentStatus === "out_for_delivery"
          ? "delivered"
          : currentStatus === "delivered"
            ? "delivered"
            : "in_transit";

  const activityMap: Record<ShipmentStatus, { activity: string; location: string }> = {
    pending: { activity: "Manifested at origin", location: "Ahmedabad Narolgam Hub" },
    dispatched: { activity: "Picked up from seller facility", location: "Ahmedabad Origin Facility" },
    in_transit: { activity: "In transit through regional sort hub", location: "West India Mother Hub" },
    out_for_delivery: { activity: "Out for delivery with field executive", location: "Destination Delivery Centre" },
    delivered: { activity: "Delivered and POD recorded", location: "Customer Delivery Address" },
    failed: { activity: "Delivery attempt exception", location: "Destination Hub" },
    returned: { activity: "RTO initiated to origin", location: "Return Transit Hub" }
  };

  const info = activityMap[nextStatus];
  return {
    provider: cfg.id,
    awb,
    status: nextStatus,
    rawStatus: `SANDBOX_${nextStatus.toUpperCase()}`,
    location: info.location,
    activity: info.activity,
    eventTime: nowIso,
    etaTo: addDaysIsoDate(nextStatus === "delivered" ? 0 : 2),
    checkpoints: [
      { at: nowIso, status: nextStatus.toUpperCase(), normalizedStatus: nextStatus, location: info.location, activity: info.activity },
      { at: new Date(Date.now() - 12 * 3600_000).toISOString(), status: "PICKED_UP", normalizedStatus: "dispatched", location: "Ahmedabad Hub", activity: "Shipment picked up from Plusmark" }
    ],
    raw: { sandbox: true, awb, syncedAt: nowIso, nextStatus }
  };
}

/* -------------------------------------------------------------------------- */
/* Shiprocket API Adapter (Supports both Sandbox Test Creds & Live Creds)     */
/* -------------------------------------------------------------------------- */

const DEFAULT_SHIPROCKET_BASE = "https://apiv2.shiprocket.in/v1/external";

export function shiprocketBaseUrl(creds: Record<string, string>): string {
  const custom = (creds.apiBaseUrl ?? "").trim().replace(/\/+$/, "");
  if (!custom) return DEFAULT_SHIPROCKET_BASE;
  return custom.endsWith("/v1/external") ? custom : `${custom}/v1/external`;
}

/** True when read-only endpoints (auth test, warehouses, pincodes, live rates) should call the real provider API. */
export function shouldUseRealProviderApi(cfg: ProviderConfigRecord): boolean {
  if (cfg.mode === "live") return true;
  const flag = (cfg.credentials.useRealApiInSandbox ?? "").trim().toLowerCase();
  if (flag === "false" || flag === "0" || flag === "no") return false;
  const adapter = resolveAdapterType(cfg.id, cfg.adapterType);
  if (adapter === "shiprocket") {
    return Boolean(cfg.credentials.email?.trim() && cfg.credentials.password?.trim());
  }
  if (adapter === "delhivery") {
    return flag === "true" && Boolean(cfg.credentials.apiToken?.trim());
  }
  if (adapter === "amazon_shipping") {
    return flag === "true" && Boolean(cfg.credentials.clientId?.trim() && cfg.credentials.refreshToken?.trim());
  }
  return flag === "true" && Boolean(cfg.credentials.bookUrl?.trim());
}

/**
 * True ONLY when mutating endpoints (order creation / AWB booking / real pickup / cancel)
 * are allowed to hit the real 3PL account. In Sandbox mode this stays FALSE by default so
 * real live keys can safely fetch pincodes & courier rates without creating real Shiprocket orders.
 */
export function shouldBookRealProviderShipment(cfg: ProviderConfigRecord): boolean {
  if (!shouldUseRealProviderApi(cfg)) return false;
  if (cfg.mode === "live") return true;
  const allow = (cfg.credentials.allowRealBookingInSandbox ?? "").trim().toLowerCase();
  return allow === "true" || allow === "1" || allow === "yes";
}

async function shiprocketToken(
  creds: Record<string, string>,
  opts?: { forceRefresh?: boolean; persist?: (patch: Record<string, string>) => Promise<void> }
): Promise<string> {
  const email = (creds.email ?? "").trim();
  const password = (creds.password ?? "").trim();
  const base = shiprocketBaseUrl(creds);
  if (!email || !password) {
    throw new Error("Shiprocket API User email & password are required.");
  }
  const fp = shiprocketCredHash(creds);
  const cacheKey = `${base}:${email}:${fp}`;
  if (!opts?.forceRefresh) {
    const cached = shiprocketTokenCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.token;
    }
    const dbToken = (creds._cachedToken ?? "").trim();
    const dbExp = Number(creds._cachedTokenExpiresAt ?? 0);
    if (dbToken && dbExp > Date.now() + 60_000 && creds._cachedTokenHash === fp) {
      shiprocketTokenCache.set(cacheKey, { token: dbToken, expiresAt: dbExp });
      return dbToken;
    }
  } else {
    shiprocketTokenCache.delete(cacheKey);
  }

  const res = await fetchWith429Retry(`${base}/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password })
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`Shiprocket Auth failed (${sanitizeJsonError(res.status, text)})`);
  const json = JSON.parse(text) as { token?: string };
  if (!json.token) throw new Error("Shiprocket auth returned no bearer token.");
  const expiresAt = Date.now() + 8 * 86_400_000;
  shiprocketTokenCache.set(cacheKey, { token: json.token, expiresAt });
  creds._cachedToken = json.token;
  creds._cachedTokenExpiresAt = String(expiresAt);
  creds._cachedTokenHash = fp;
  if (opts?.persist) {
    await opts.persist({
      _cachedToken: json.token,
      _cachedTokenExpiresAt: String(expiresAt),
      _cachedTokenHash: fp
    });
  }
  return json.token;
}

async function shiprocketAuthFetch(
  creds: Record<string, string>,
  path: string,
  init: RequestInit = {},
  persist?: (patch: Record<string, string>) => Promise<void>
): Promise<Response> {
  const base = shiprocketBaseUrl(creds);
  let token = await shiprocketToken(creds, { persist });
  const buildHeaders = (tk: string): HeadersInit => ({
    Accept: "application/json",
    ...(init.headers ?? {}),
    Authorization: `Bearer ${tk}`
  });
  let res = await fetchWith429Retry(`${base}${path}`, { ...init, headers: buildHeaders(token) });
  if (res.status === 401) {
    await res.text().catch(() => "");
    token = await shiprocketToken(creds, { forceRefresh: true, persist });
    res = await fetchWith429Retry(`${base}${path}`, { ...init, headers: buildHeaders(token) });
  }
  return res;
}

export async function shiprocketPickupLocations(
  creds: Record<string, string>,
  persist?: (patch: Record<string, string>) => Promise<void>
): Promise<ShiprocketPickupLocation[]> {
  const res = await shiprocketAuthFetch(creds, "/settings/company/pickup", {}, persist);
  const text = await res.text();
  if (!res.ok) throw new Error(`Shiprocket pickup lookup failed: ${sanitizeJsonError(res.status, text)}`);
  const json = JSON.parse(text) as {
    data?: {
      shipping_address?: {
        id?: number;
        pickup_location?: string;
        pin_code?: string;
        city?: string;
        state?: string;
        address?: string;
        phone?: string;
        status?: number;
      }[];
    };
  };
  return (json.data?.shipping_address ?? []).map((a) => ({
    id: a.id,
    pickupLocation: String(a.pickup_location ?? ""),
    pinCode: String(a.pin_code ?? ""),
    city: String(a.city ?? ""),
    state: String(a.state ?? ""),
    address: String(a.address ?? ""),
    phone: String(a.phone ?? ""),
    status: a.status
  }));
}

export async function shiprocketPostcodeLookup(
  creds: Record<string, string>,
  postcode: string
): Promise<{ city: string | null; state: string | null } | null> {
  const res = await shiprocketAuthFetch(
    creds,
    `/open/postcode/details?postcode=${encodeURIComponent(postcode)}`
  ).catch(() => null);
  if (!res || !res.ok) return null;
  const json = (await res.json().catch(() => ({}))) as {
    postcode_details?: { city?: string; district?: string; state?: string };
  };
  const d = json.postcode_details;
  if (!d) return null;
  return {
    city: String(d.city ?? d.district ?? "").trim() || null,
    state: String(d.state ?? "").trim() || null
  };
}

async function shiprocketRates(cfg: ProviderConfigRecord, input: RateLookupInput): Promise<ServiceabilityQuote[]> {
  const billKg = chargeableWeightKg(input.parcel);
  const qs = new URLSearchParams({
    pickup_postcode: input.pickupPincode,
    delivery_postcode: input.deliveryPincode,
    weight: String(billKg),
    cod: input.isCod ? "1" : "0",
    declared_value: String(Math.round(input.declaredValueInr || 1000)),
    length: String(Math.max(1, Math.round(input.parcel.lengthCm))),
    breadth: String(Math.max(1, Math.round(input.parcel.breadthCm))),
    height: String(Math.max(1, Math.round(input.parcel.heightCm)))
  });
  const res = await shiprocketAuthFetch(
    cfg.credentials,
    `/courier/serviceability/?${qs.toString()}`,
    {},
    cfg.persistInternalCreds
  );
  const text = await res.text();
  if (!res.ok) throw new Error(`Shiprocket serviceability error: ${sanitizeJsonError(res.status, text)}`);
  const json = JSON.parse(text) as {
    data?: {
      recommended_courier_company_id?: number;
      shiprocket_recommended_courier_id?: number;
      available_courier_companies?: {
        courier_company_id: number;
        courier_name: string;
        rate: number;
        freight_charge?: number;
        cod_charges?: number;
        rto_charges?: number;
        min_weight?: number | string;
        cod?: number;
        estimated_delivery_days?: string | number;
        etd?: string;
        rating?: number;
        is_surface?: boolean;
      }[];
    };
  };
  const companies = json.data?.available_courier_companies ?? [];
  const recId = json.data?.recommended_courier_company_id ?? json.data?.shiprocket_recommended_courier_id;
  return companies.slice(0, 25).map((c) => ({
    provider: cfg.id,
    providerName: cfg.name,
    mode: cfg.mode,
    courierCode: String(c.courier_company_id),
    courierName: `Shiprocket · ${c.courier_name}`,
    serviceName: c.is_surface ? "Surface" : "Air Express",
    rateInr: Math.round((Number(c.rate ?? c.freight_charge ?? 0)) * 100) / 100,
    freightChargeInr: c.freight_charge !== undefined ? Number(c.freight_charge) : null,
    codChargeInr: c.cod_charges !== undefined ? Number(c.cod_charges) : null,
    rtoChargeInr: c.rto_charges !== undefined ? Number(c.rto_charges) : null,
    minWeightKg: c.min_weight !== undefined ? Number(c.min_weight) || null : null,
    codAvailable: c.cod === 1,
    prepaidAvailable: true,
    estimatedDays: c.estimated_delivery_days ? Number(c.estimated_delivery_days) || null : null,
    etd: c.etd ? String(c.etd).slice(0, 10) : null,
    rating: c.rating ?? null,
    isSurface: Boolean(c.is_surface),
    recommended: recId !== undefined && c.courier_company_id === recId
  }));
}

async function resolveShiprocketPickupLocation(
  creds: Record<string, string>,
  settings: LogisticsSettings,
  persist?: (patch: Record<string, string>) => Promise<void>
): Promise<string> {
  const configured = creds.pickupLocation?.trim();
  if (configured) return configured;
  const fp = shiprocketCredHash(creds);
  if (creds._cachedPickupLocation?.trim() && creds._cachedPickupHash === fp) {
    return creds._cachedPickupLocation.trim();
  }
  try {
    const locations = await shiprocketPickupLocations(creds, persist);
    const active = locations.filter((l) => l.pickupLocation && (l.status === undefined || l.status === 2 || l.status === 1));
    const pool = active.length > 0 ? active : locations.filter((l) => Boolean(l.pickupLocation));
    const byName = pool.find((l) => l.pickupLocation.toLowerCase() === settings.pickupName.trim().toLowerCase());
    const byPin = pool.find((l) => l.pinCode.trim() === settings.pincode.trim());
    const chosen = byName?.pickupLocation || byPin?.pickupLocation || pool[0]?.pickupLocation || "";
    if (chosen) {
      creds._cachedPickupLocation = chosen;
      creds._cachedPickupHash = fp;
      if (persist) {
        await persist({ _cachedPickupLocation: chosen, _cachedPickupHash: fp });
      }
      return chosen;
    }
  } catch {
    // Fall back to configured warehouse label if Shiprocket pickup list cannot be fetched
  }
  return settings.pickupName?.trim() || "Primary";
}

async function buildShiprocketOrderPayload(
  cfg: ProviderConfigRecord,
  input: BookShipmentInput,
  settings: LogisticsSettings
): Promise<Record<string, unknown>> {
  const pickupLocation = await resolveShiprocketPickupLocation(
    cfg.credentials,
    settings,
    cfg.persistInternalCreds
  );
  return {
    order_id: input.orderNumber,
    order_date: new Date(input.placedAt).toISOString().slice(0, 16).replace("T", " "),
    pickup_location: pickupLocation,
    ...(cfg.credentials.channelId?.trim() ? { channel_id: cfg.credentials.channelId.trim() } : {}),
    billing_customer_name: input.shippingAddress.recipientName.split(" ")[0] || "Customer",
    billing_last_name: input.shippingAddress.recipientName.split(" ").slice(1).join(" ") || ".",
    billing_address: input.shippingAddress.line1,
    billing_address_2: input.shippingAddress.line2 || "",
    billing_city: input.shippingAddress.city,
    billing_pincode: input.shippingAddress.pincode,
    billing_state: input.shippingAddress.state,
    billing_country: "India",
    billing_email: input.customerEmail,
    billing_phone: cleanPhone10(input.shippingAddress.phone),
    shipping_is_billing: true,
    order_items: input.items.map((it) => ({
      name: it.name.slice(0, 180),
      sku: it.sku || "SKU-ITEM",
      units: it.quantity,
      selling_price: String(Math.max(1, Math.round(it.unitPriceInr))),
      hsn: it.hsnCode ? Number(it.hsnCode.replace(/\D/g, "")) || 96100000 : 96100000
    })),
    payment_method: input.paymentMethod === "cod" ? "COD" : "Prepaid",
    sub_total: Math.max(1, Math.round(input.totalInr)),
    length: Math.max(1, Math.round(input.parcel.lengthCm)),
    breadth: Math.max(1, Math.round(input.parcel.breadthCm)),
    height: Math.max(1, Math.round(input.parcel.heightCm)),
    weight: Math.max(0.5, Math.round((input.parcel.weightGrams / 1000) * 100) / 100)
  };
}

/**
 * Amazon-style Order Sync: creates ONLY the unshipped order in Shiprocket's
 * Orders tab (`orders/create/adhoc`) without generating an AWB or pickup yet.
 */
async function shiprocketCreateOrderOnly(
  cfg: ProviderConfigRecord,
  input: BookShipmentInput,
  settings: LogisticsSettings
): Promise<BookedShipmentOutput> {
  const orderPayload = await buildShiprocketOrderPayload(cfg, input, settings);

  const createRes = await shiprocketAuthFetch(
    cfg.credentials,
    "/orders/create/adhoc",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(orderPayload)
    },
    cfg.persistInternalCreds
  );
  const createTxt = await createRes.text();
  if (!createRes.ok) throw new Error(`Shiprocket order create failed: ${sanitizeJsonError(createRes.status, createTxt)}`);
  const created = JSON.parse(createTxt) as { order_id?: number; shipment_id?: number; message?: string };
  if (!created.shipment_id) {
    throw new Error(`Shiprocket did not return shipment_id: ${created.message || createTxt.slice(0, 180)}`);
  }

  return {
    provider: cfg.id,
    carrierId: cfg.id,
    carrierName: "Shiprocket (Orders Tab)",
    serviceName: "Awaiting AWB inside Shiprocket",
    awb: "",
    trackingUrl: "",
    providerOrderId: String(created.order_id ?? input.orderNumber),
    providerShipmentId: String(created.shipment_id),
    labelUrl: null,
    invoiceUrl: null,
    manifestUrl: null,
    pickupToken: null,
    shippingCostInr: null,
    etaFrom: null,
    etaTo: null,
    raw: { orderOnly: true, created }
  };
}

async function shiprocketBook(
  cfg: ProviderConfigRecord,
  input: BookShipmentInput,
  settings: LogisticsSettings
): Promise<BookedShipmentOutput> {
  const token = await shiprocketToken(cfg.credentials, { persist: cfg.persistInternalCreds });
  const base = shiprocketBaseUrl(cfg.credentials);
  const headers = { "Content-Type": "application/json", Authorization: `Bearer ${token}` };

  let created: { order_id?: number | string; shipment_id?: number | string; message?: string };
  const reuseShipId = (input.existingProviderShipmentId ?? "").trim();
  const reuseOrderId = (input.existingProviderOrderId ?? "").trim();

  if (reuseShipId) {
    const numShip = Number(reuseShipId);
    const numOrder = Number(reuseOrderId);
    created = {
      shipment_id: Number.isFinite(numShip) && numShip > 0 ? numShip : reuseShipId,
      order_id: reuseOrderId ? (Number.isFinite(numOrder) && numOrder > 0 ? numOrder : reuseOrderId) : undefined
    };
  } else {
    const orderPayload = await buildShiprocketOrderPayload(cfg, input, settings);
    const createRes = await shiprocketAuthFetch(
      cfg.credentials,
      "/orders/create/adhoc",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(orderPayload)
      },
      cfg.persistInternalCreds
    );
    const createTxt = await createRes.text();
    if (!createRes.ok) throw new Error(`Shiprocket order create failed: ${sanitizeJsonError(createRes.status, createTxt)}`);
    created = JSON.parse(createTxt) as { order_id?: number; shipment_id?: number; message?: string };
    if (!created.shipment_id) {
      throw new Error(`Shiprocket did not return shipment_id: ${created.message || createTxt.slice(0, 180)}`);
    }
  }

  const awbRes = await fetch(`${base}/courier/assign/awb`, {
    method: "POST",
    headers,
    body: JSON.stringify({
      shipment_id: created.shipment_id,
      ...(input.courierCode ? { courier_id: Number(input.courierCode) || input.courierCode } : {})
    })
  });
  const awbTxt = await awbRes.text();
  if (!awbRes.ok) throw new Error(`Shiprocket AWB assign failed: ${sanitizeJsonError(awbRes.status, awbTxt)}`);
  const awbJson = JSON.parse(awbTxt) as {
    awb_assign_status?: number;
    response?: {
      data?: {
        awb_code?: string;
        courier_name?: string;
        freight_charges?: number;
        pickup_scheduled_date?: string;
      };
    };
    message?: string;
  };
  const awbCode = awbJson.response?.data?.awb_code;
  if (!awbCode) {
    throw new Error(`Shiprocket AWB not generated: ${awbJson.message || awbTxt.slice(0, 200)}`);
  }

  let pickupToken: string | null = null;
  if (input.schedulePickup !== false) {
    const pkpRes = await fetch(`${base}/courier/generate/pickup`, {
      method: "POST",
      headers,
      body: JSON.stringify({ shipment_id: [created.shipment_id] })
    }).catch(() => null);
    if (pkpRes?.ok) {
      const pkpJson = (await pkpRes.json().catch(() => ({}))) as { response?: { pickup_token_number?: string } };
      pickupToken = pkpJson.response?.pickup_token_number ?? "SCHEDULED";
    }
  }

  const [lblRes, invRes, manRes] = await Promise.all([
    fetch(`${base}/courier/generate/label`, {
      method: "POST",
      headers,
      body: JSON.stringify({ shipment_id: [created.shipment_id] })
    }).catch(() => null),
    created.order_id
      ? fetch(`${base}/orders/print/invoice`, {
          method: "POST",
          headers,
          body: JSON.stringify({ ids: [Number(created.order_id) || created.order_id] })
        }).catch(() => null)
      : Promise.resolve(null),
    fetch(`${base}/manifests/generate`, {
      method: "POST",
      headers,
      body: JSON.stringify({ shipment_id: [created.shipment_id] })
    }).catch(() => null)
  ]);

  let labelUrl: string | null = null;
  if (lblRes?.ok) {
    const lblJson = (await lblRes.json().catch(() => ({}))) as { label_url?: string };
    labelUrl = lblJson.label_url ?? null;
  }

  let invoiceUrl: string | null = null;
  if (invRes?.ok) {
    const invJson = (await invRes.json().catch(() => ({}))) as { invoice_url?: string };
    invoiceUrl = invJson.invoice_url ?? null;
  }

  let manifestUrl: string | null = null;
  if (manRes?.ok) {
    const manJson = (await manRes.json().catch(() => ({}))) as { manifest_url?: string };
    manifestUrl = manJson.manifest_url ?? null;
  }

  return {
    provider: cfg.id,
    carrierId: cfg.id,
    carrierName: awbJson.response?.data?.courier_name
      ? `Shiprocket · ${awbJson.response.data.courier_name}`
      : "Shiprocket",
    serviceName: input.serviceName || "Courier Aggregator",
    awb: awbCode,
    trackingUrl: trackingUrlFromTemplate(LOGISTICS_PROVIDER_CATALOG.shiprocket.trackingUrlTemplate, awbCode),
    providerOrderId: String(created.order_id ?? input.orderNumber),
    providerShipmentId: String(created.shipment_id),
    labelUrl,
    invoiceUrl,
    manifestUrl,
    pickupToken,
    shippingCostInr: awbJson.response?.data?.freight_charges ?? null,
    etaFrom: null,
    etaTo: null,
    raw: { created, awb: awbJson, invoice_url: invoiceUrl, label_url: labelUrl, manifest_url: manifestUrl }
  };
}

/**
 * Fetches or regenerates a real PDF document URL directly from Shiprocket
 * (`label`, `invoice`, or `manifest`) when downloading for a live shipment.
 */
export async function fetchShiprocketDocumentUrl(
  cfg: ProviderConfigRecord,
  opts: {
    docType: "label" | "invoice" | "manifest";
    providerOrderId?: string | null;
    providerShipmentId?: string | null;
  }
): Promise<string | null> {
  if (!shouldBookRealProviderShipment(cfg)) return null;
  const token = await shiprocketToken(cfg.credentials);
  const base = shiprocketBaseUrl(cfg.credentials);
  const headers = { "Content-Type": "application/json", Authorization: `Bearer ${token}` };

  if (opts.docType === "invoice") {
    const rawOrderId = (opts.providerOrderId ?? "").trim();
    if (!rawOrderId) return null;
    const numericId = Number(rawOrderId);
    const idVal = Number.isFinite(numericId) && numericId > 0 ? numericId : rawOrderId;
    const res = await fetch(`${base}/orders/print/invoice`, {
      method: "POST",
      headers,
      body: JSON.stringify({ ids: [idVal] })
    });
    if (!res.ok) return null;
    const json = (await res.json().catch(() => ({}))) as { invoice_url?: string };
    return json.invoice_url?.trim() || null;
  }

  const rawShipId = (opts.providerShipmentId ?? "").trim();
  if (!rawShipId) return null;
  const numericShipId = Number(rawShipId);
  const shipIdVal = Number.isFinite(numericShipId) && numericShipId > 0 ? numericShipId : rawShipId;

  if (opts.docType === "label") {
    const res = await fetch(`${base}/courier/generate/label`, {
      method: "POST",
      headers,
      body: JSON.stringify({ shipment_id: [shipIdVal] })
    });
    if (!res.ok) return null;
    const json = (await res.json().catch(() => ({}))) as { label_url?: string };
    return json.label_url?.trim() || null;
  }

  const genRes = await fetch(`${base}/manifests/generate`, {
    method: "POST",
    headers,
    body: JSON.stringify({ shipment_id: [shipIdVal] })
  });
  if (genRes.ok) {
    const genJson = (await genRes.json().catch(() => ({}))) as { manifest_url?: string };
    if (genJson.manifest_url?.trim()) return genJson.manifest_url.trim();
  }
  const rawOrderId = (opts.providerOrderId ?? "").trim();
  if (rawOrderId) {
    const numericOrderId = Number(rawOrderId);
    const printRes = await fetch(`${base}/manifests/print`, {
      method: "POST",
      headers,
      body: JSON.stringify({ order_ids: [Number.isFinite(numericOrderId) && numericOrderId > 0 ? numericOrderId : rawOrderId] })
    }).catch(() => null);
    if (printRes?.ok) {
      const printJson = (await printRes.json().catch(() => ({}))) as { manifest_url?: string };
      if (printJson.manifest_url?.trim()) return printJson.manifest_url.trim();
    }
  }
  return null;
}

async function shiprocketTrack(cfg: ProviderConfigRecord, awb: string): Promise<LiveTrackingOutput> {
  const token = await shiprocketToken(cfg.credentials);
  const base = shiprocketBaseUrl(cfg.credentials);
  const res = await fetch(`${base}/courier/track/awb/${encodeURIComponent(awb)}`, {
    headers: { Authorization: `Bearer ${token}` }
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`Shiprocket tracking error: ${sanitizeJsonError(res.status, text)}`);
  const json = JSON.parse(text) as {
    tracking_data?: {
      shipment_status?: number;
      etd?: string;
      shipment_track?: { current_status?: string; delivered_date?: string; destination?: string }[];
      shipment_track_activities?: { date?: string; status?: string; activity?: string; location?: string }[];
    };
  };
  const td = json.tracking_data;
  const trackHead = td?.shipment_track?.[0];
  const rawStatus = trackHead?.current_status || String(td?.shipment_status ?? "");
  const activities = (td?.shipment_track_activities ?? []).map((a) => ({
    at: a.date ? new Date(a.date).toISOString() : new Date().toISOString(),
    status: String(a.status ?? ""),
    normalizedStatus: normalize3plStatus(a.status || a.activity),
    location: a.location ?? null,
    activity: a.activity || a.status || "Scan update"
  }));
  const latest = activities[0];
  return {
    provider: cfg.id,
    awb,
    status: normalize3plStatus(rawStatus || latest?.status),
    rawStatus: rawStatus || "UNKNOWN",
    location: latest?.location ?? trackHead?.destination ?? null,
    activity: latest?.activity ?? rawStatus ?? "Tracking updated",
    eventTime: latest?.at ?? new Date().toISOString(),
    etaTo: td?.etd ? String(td.etd).slice(0, 10) : null,
    checkpoints: activities,
    raw: json
  };
}

export interface ShiprocketOrderSyncOutput {
  providerOrderId: string;
  providerShipmentId: string | null;
  awb: string | null;
  courierName: string | null;
  trackingUrl: string | null;
  labelUrl: string | null;
  status: ShipmentStatus;
  rawStatus: string;
  activity: string;
  raw: unknown;
}

/**
 * Fetches an order pushed to Shiprocket (`orders/show/{id}`) to discover
 * whether Admin subsequently accepted & generated an AWB inside Shiprocket UI.
 */
async function shiprocketSyncOrderById(
  cfg: ProviderConfigRecord,
  providerOrderId: string
): Promise<ShiprocketOrderSyncOutput> {
  const token = await shiprocketToken(cfg.credentials);
  const base = shiprocketBaseUrl(cfg.credentials);
  const res = await fetch(`${base}/orders/show/${encodeURIComponent(providerOrderId)}`, {
    headers: { Authorization: `Bearer ${token}`, Accept: "application/json" }
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`Shiprocket order sync error: ${sanitizeJsonError(res.status, text)}`);
  const json = JSON.parse(text) as { data?: Record<string, unknown> } & Record<string, unknown>;
  const root = (json.data && typeof json.data === "object" ? json.data : json) as {
    id?: number | string;
    status?: string;
    shipments?:
      | {
          id?: number | string;
          shipment_id?: number | string;
          awb?: string | null;
          awb_code?: string | null;
          courier_name?: string | null;
          courier?: string | null;
          shipment_status?: string | null;
          status?: string | null;
        }
      | {
          id?: number | string;
          shipment_id?: number | string;
          awb?: string | null;
          awb_code?: string | null;
          courier_name?: string | null;
          courier?: string | null;
          shipment_status?: string | null;
          status?: string | null;
        }[];
  };
  const shNode = Array.isArray(root.shipments) ? root.shipments[0] : root.shipments;
  const awb = String(shNode?.awb || shNode?.awb_code || "").trim() || null;
  const courierRaw = String(shNode?.courier_name || shNode?.courier || "").trim();
  const providerShipmentId =
    shNode?.shipment_id !== undefined || shNode?.id !== undefined
      ? String(shNode?.shipment_id ?? shNode?.id)
      : null;
  const rawStatus = String(shNode?.shipment_status || shNode?.status || root.status || "NEW");
  const normalized: ShipmentStatus = awb ? normalize3plStatus(rawStatus) : "pending";
  const labelUrl =
    awb && providerShipmentId
      ? await fetchShiprocketDocumentUrl(cfg, {
          docType: "label",
          providerOrderId,
          providerShipmentId
        }).catch(() => null)
      : null;

  return {
    providerOrderId: String(root.id ?? providerOrderId),
    providerShipmentId,
    awb,
    courierName: courierRaw ? `Shiprocket · ${courierRaw}` : awb ? "Shiprocket" : null,
    trackingUrl: awb
      ? trackingUrlFromTemplate(LOGISTICS_PROVIDER_CATALOG.shiprocket.trackingUrlTemplate, awb)
      : null,
    labelUrl,
    status: normalized === "pending" && awb ? "dispatched" : normalized,
    rawStatus,
    activity: awb
      ? `AWB ${awb} assigned${courierRaw ? ` via ${courierRaw}` : ""} inside Shiprocket`
      : `In Shiprocket Orders (${rawStatus}) — awaiting AWB assignment`,
    raw: json
  };
}

async function shiprocketCancel(
  cfg: ProviderConfigRecord,
  awb: string,
  providerOrderId?: string | null
): Promise<void> {
  const token = await shiprocketToken(cfg.credentials);
  const base = shiprocketBaseUrl(cfg.credentials);
  const headers = { "Content-Type": "application/json", Authorization: `Bearer ${token}` };

  if (awb) {
    const res = await fetch(`${base}/orders/cancel/shipment/awbs`, {
      method: "POST",
      headers,
      body: JSON.stringify({ awbs: [awb] })
    });
    const text = await res.text();
    if (res.ok) return;
    if (!providerOrderId) {
      throw new Error(`Shiprocket cancel failed: ${sanitizeJsonError(res.status, text)}`);
    }
  }

  if (providerOrderId) {
    const numId = Number(providerOrderId);
    const ordRes = await fetch(`${base}/orders/cancel`, {
      method: "POST",
      headers,
      body: JSON.stringify({ ids: [Number.isFinite(numId) ? numId : providerOrderId] })
    });
    const ordTxt = await ordRes.text();
    if (!ordRes.ok) {
      throw new Error(`Shiprocket order cancel failed: ${sanitizeJsonError(ordRes.status, ordTxt)}`);
    }
  }
}

/* -------------------------------------------------------------------------- */
/* Delhivery Live API Adapter                                                 */
/* -------------------------------------------------------------------------- */

function delhiveryHost(creds: Record<string, string>): string {
  return String(creds.useStaging ?? "").trim().toLowerCase() === "true"
    ? "https://staging-express.delhivery.com"
    : "https://track.delhivery.com";
}

function delhiveryToken(creds: Record<string, string>): string {
  const tok = (creds.apiToken ?? "").trim();
  if (!tok) throw new Error("Delhivery API token is required in Live mode.");
  return tok;
}

async function delhiveryRates(cfg: ProviderConfigRecord, input: RateLookupInput): Promise<ServiceabilityQuote[]> {
  const token = delhiveryToken(cfg.credentials);
  const host = delhiveryHost(cfg.credentials);
  const headers = { Authorization: `Token ${token}`, Accept: "application/json" };

  const pinRes = await fetch(`${host}/c/api/pin-codes/json/?filter_codes=${encodeURIComponent(input.deliveryPincode)}`, { headers });
  const pinTxt = await pinRes.text();
  if (!pinRes.ok) throw new Error(`Delhivery serviceability error: ${sanitizeJsonError(pinRes.status, pinTxt)}`);
  const pinJson = JSON.parse(pinTxt) as {
    delivery_codes?: { postal_code?: { pre_paid?: string; cod?: string; pickup?: string; repl?: string; is_oda?: string } }[];
  };
  const postal = pinJson.delivery_codes?.[0]?.postal_code;
  if (!postal) return [];

  const codOk = postal.cod === "Y";
  const prepaidOk = postal.pre_paid === "Y";
  if (input.isCod && !codOk) return [];
  if (!input.isCod && !prepaidOk) return [];

  const weightGrams = Math.round(chargeableWeightKg(input.parcel) * 1000);
  const quotes: ServiceabilityQuote[] = [];
  const zone = zoneMultiplier(input.pickupPincode, input.deliveryPincode);

  for (const mode of [
    { md: "S", label: "Surface", daysDelta: 1, surface: true },
    { md: "E", label: "Express Air", daysDelta: -1, surface: false }
  ]) {
    const qs = new URLSearchParams({
      md: mode.md,
      ss: "Delivered",
      d_pin: input.deliveryPincode,
      o_pin: input.pickupPincode,
      cgm: String(weightGrams),
      pt: input.isCod ? "COD" : "Pre-paid",
      cod: input.isCod ? String(Math.round(input.declaredValueInr)) : "0"
    });
    const chargeRes = await fetch(`${host}/api/kinko/v1/invoice/charges/.json?${qs.toString()}`, { headers }).catch(() => null);
    let rate = 0;
    if (chargeRes?.ok) {
      const cData = (await chargeRes.json().catch(() => [])) as { total_amount?: number }[];
      if (Array.isArray(cData) && cData[0]?.total_amount != null) {
        rate = Math.round(Number(cData[0].total_amount) * 100) / 100;
      }
    }
    const estDays = Math.max(2, zone.days + mode.daysDelta);
    quotes.push({
      provider: cfg.id,
      providerName: cfg.name,
      mode: "live",
      courierCode: mode.md,
      courierName: `Delhivery ${mode.label}`,
      serviceName: mode.label,
      rateInr: rate,
      codAvailable: codOk,
      prepaidAvailable: prepaidOk,
      estimatedDays: estDays,
      etd: addDaysIsoDate(estDays),
      rating: 4.6,
      isSurface: mode.surface
    });
  }
  return quotes;
}

async function delhiveryBook(
  cfg: ProviderConfigRecord,
  input: BookShipmentInput,
  settings: LogisticsSettings
): Promise<BookedShipmentOutput> {
  const token = delhiveryToken(cfg.credentials);
  const host = delhiveryHost(cfg.credentials);
  const pickupName = cfg.credentials.pickupLocation?.trim() || settings.pickupName;
  if (!pickupName) {
    throw new Error("Delhivery Registered Warehouse Name is required.");
  }

  const shippingMode = input.courierCode === "E" ? "Express" : "Surface";
  const weightG = Math.max(500, Math.round(chargeableWeightKg(input.parcel) * 1000));

  const cmuData = {
    shipments: [
      {
        name: input.shippingAddress.recipientName,
        add: `${input.shippingAddress.line1}${input.shippingAddress.line2 ? `, ${input.shippingAddress.line2}` : ""}`,
        pin: input.shippingAddress.pincode,
        city: input.shippingAddress.city,
        state: input.shippingAddress.state,
        country: "India",
        phone: cleanPhone10(input.shippingAddress.phone),
        order: input.orderNumber,
        payment_mode: input.paymentMethod === "cod" ? "COD" : "Prepaid",
        return_pin: settings.pincode,
        return_city: settings.city,
        return_phone: cleanPhone10(settings.phone),
        return_add: `${settings.addressLine1}${settings.addressLine2 ? `, ${settings.addressLine2}` : ""}`,
        return_state: settings.state,
        return_country: "India",
        products_desc: input.items.map((i) => `${i.name} x${i.quantity}`).join(", ").slice(0, 200),
        hsn_code: input.items[0]?.hsnCode || "96100000",
        cod_amount: input.paymentMethod === "cod" ? String(Math.round(input.totalInr)) : "0",
        order_date: new Date(input.placedAt).toISOString(),
        total_amount: String(Math.round(input.totalInr)),
        seller_add: settings.addressLine1,
        seller_name: settings.contactName || "Plusmark",
        seller_inv: input.orderNumber,
        quantity: String(input.items.reduce((s, i) => s + i.quantity, 0)),
        waybill: "",
        shipment_width: String(Math.round(input.parcel.breadthCm)),
        shipment_height: String(Math.round(input.parcel.heightCm)),
        shipment_length: String(Math.round(input.parcel.lengthCm)),
        weight: String(weightG),
        seller_gst_tin: settings.gstin || "",
        shipping_mode: shippingMode,
        address_type: "home"
      }
    ],
    pickup_location: {
      name: pickupName,
      add: `${settings.addressLine1}${settings.addressLine2 ? `, ${settings.addressLine2}` : ""}`,
      city: settings.city,
      pin_code: Number(settings.pincode),
      country: "India",
      phone: cleanPhone10(settings.phone)
    }
  };

  const formBody = new URLSearchParams({
    format: "json",
    data: JSON.stringify(cmuData)
  });

  const cmuRes = await fetch(`${host}/api/cmu/create.json`, {
    method: "POST",
    headers: {
      Authorization: `Token ${token}`,
      Accept: "application/json",
      "Content-Type": "application/x-www-form-urlencoded"
    },
    body: formBody.toString()
  });
  const cmuTxt = await cmuRes.text();
  if (!cmuRes.ok) throw new Error(`Delhivery manifest failed: ${sanitizeJsonError(cmuRes.status, cmuTxt)}`);
  const cmuJson = JSON.parse(cmuTxt) as {
    success?: boolean;
    rmk?: string;
    packages?: { waybill?: string; status?: string; remarks?: string[] }[];
  };
  const pkg = cmuJson.packages?.[0];
  if (!cmuJson.success || !pkg?.waybill) {
    throw new Error(`Delhivery rejected order: ${cmuJson.rmk || pkg?.remarks?.join("; ") || cmuTxt.slice(0, 220)}`);
  }

  let pickupToken: string | null = null;
  if (input.schedulePickup !== false) {
    const tomorrow = new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);
    const pkpRes = await fetch(`${host}/fm/request/new/`, {
      method: "POST",
      headers: { Authorization: `Token ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        pickup_time: "14:00:00",
        pickup_date: tomorrow,
        pickup_location: pickupName,
        expected_package_count: 1
      })
    }).catch(() => null);
    if (pkpRes?.ok) {
      const pkpJson = (await pkpRes.json().catch(() => ({}))) as { pickup_id?: string | number };
      pickupToken = pkpJson.pickup_id ? String(pkpJson.pickup_id) : tomorrow;
    }
  }

  return {
    provider: cfg.id,
    carrierId: cfg.id,
    carrierName: `Delhivery ${shippingMode}`,
    serviceName: shippingMode,
    awb: pkg.waybill,
    trackingUrl: trackingUrlFromTemplate(LOGISTICS_PROVIDER_CATALOG.delhivery.trackingUrlTemplate, pkg.waybill),
    providerOrderId: input.orderNumber,
    providerShipmentId: pkg.waybill,
    labelUrl: null,
    manifestUrl: null,
    pickupToken,
    shippingCostInr: null,
    etaFrom: null,
    etaTo: null,
    raw: cmuJson
  };
}

async function delhiveryTrack(cfg: ProviderConfigRecord, awb: string): Promise<LiveTrackingOutput> {
  const token = delhiveryToken(cfg.credentials);
  const host = delhiveryHost(cfg.credentials);
  const res = await fetch(`${host}/api/v1/packages/json/?waybill=${encodeURIComponent(awb)}`, {
    headers: { Authorization: `Token ${token}`, Accept: "application/json" }
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`Delhivery track failed: ${sanitizeJsonError(res.status, text)}`);
  const json = JSON.parse(text) as {
    ShipmentData?: {
      Shipment?: {
        ExpectedDeliveryDate?: string;
        Status?: { Status?: string; StatusLocation?: string; Instructions?: string; StatusDateTime?: string };
        Scans?: { ScanDetail?: { Scan?: string; ScanDateTime?: string; ScannedLocation?: string; Instructions?: string } }[];
      };
    }[];
  };
  const sh = json.ShipmentData?.[0]?.Shipment;
  const st = sh?.Status;
  const rawStatus = st?.Status || "Unknown";
  const checkpoints: TrackingCheckpoint[] = (sh?.Scans ?? [])
    .map((s) => s.ScanDetail)
    .filter(Boolean)
    .reverse()
    .map((d) => ({
      at: d?.ScanDateTime ? new Date(d.ScanDateTime).toISOString() : new Date().toISOString(),
      status: String(d?.Scan ?? ""),
      normalizedStatus: normalize3plStatus(d?.Scan || d?.Instructions),
      location: d?.ScannedLocation ?? null,
      activity: d?.Instructions || d?.Scan || "Scan update"
    }));
  return {
    provider: cfg.id,
    awb,
    status: normalize3plStatus(rawStatus),
    rawStatus,
    location: st?.StatusLocation ?? checkpoints[0]?.location ?? null,
    activity: st?.Instructions || rawStatus,
    eventTime: st?.StatusDateTime ? new Date(st.StatusDateTime).toISOString() : new Date().toISOString(),
    etaTo: sh?.ExpectedDeliveryDate ? String(sh.ExpectedDeliveryDate).slice(0, 10) : null,
    checkpoints,
    raw: json
  };
}

async function delhiveryCancel(cfg: ProviderConfigRecord, awb: string): Promise<void> {
  const token = delhiveryToken(cfg.credentials);
  const host = delhiveryHost(cfg.credentials);
  const res = await fetch(`${host}/api/p/edit`, {
    method: "POST",
    headers: { Authorization: `Token ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ waybill: awb, cancellation: "true" })
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`Delhivery cancel failed: ${sanitizeJsonError(res.status, text)}`);
}

/* -------------------------------------------------------------------------- */
/* Amazon Shipping v2 (SP-API LWA + Optional AWS SigV4) Adapter               */
/* -------------------------------------------------------------------------- */

async function amazonAccessToken(creds: Record<string, string>): Promise<string> {
  const clientId = (creds.clientId ?? "").trim();
  const clientSecret = (creds.clientSecret ?? "").trim();
  const refreshToken = (creds.refreshToken ?? "").trim();
  if (!clientId || !clientSecret || !refreshToken) {
    throw new Error("Amazon Shipping LWA Client ID, Client Secret, and Refresh Token are required in Live mode.");
  }
  const cacheKey = `${clientId}:${refreshToken.slice(-8)}`;
  const cached = amazonTokenCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.token;
  }
  const body = new URLSearchParams({
    grant_type: "refresh_token",
    refresh_token: refreshToken,
    client_id: clientId,
    client_secret: clientSecret
  });
  const res = await fetch("https://api.amazon.com/auth/o2/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: body.toString()
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`Amazon LWA Auth failed (${sanitizeJsonError(res.status, text)})`);
  const json = JSON.parse(text) as { access_token?: string; expires_in?: number };
  if (!json.access_token) throw new Error("Amazon LWA returned no access_token.");
  amazonTokenCache.set(cacheKey, {
    token: json.access_token,
    expiresAt: Date.now() + Math.max(60, (json.expires_in ?? 3600) - 120) * 1000
  });
  return json.access_token;
}

async function amazonFetch(
  creds: Record<string, string>,
  method: "GET" | "POST" | "PUT",
  path: string,
  payload?: unknown
): Promise<Response> {
  const token = await amazonAccessToken(creds);
  const host = "https://sellingpartnerapi-eu.amazon.com";
  const url = `${host}${path}`;
  const bodyStr = payload !== undefined ? JSON.stringify(payload) : "";
  const baseHeaders: Record<string, string> = {
    "x-amz-access-token": token,
    "x-amzn-shipping-business-id": creds.businessId?.trim() || "AmazonShipping_IN",
    "Content-Type": "application/json",
    Accept: "application/json"
  };

  if (creds.awsAccessKeyId?.trim() && creds.awsSecretAccessKey?.trim()) {
    const signed = await signAwsV4Headers({
      method,
      url,
      body: bodyStr,
      accessToken: token,
      awsAccessKeyId: creds.awsAccessKeyId.trim(),
      awsSecretAccessKey: creds.awsSecretAccessKey.trim(),
      region: "eu-west-1",
      service: "execute-api"
    });
    Object.assign(baseHeaders, signed);
  }

  return fetch(url, {
    method,
    headers: baseHeaders,
    ...(method !== "GET" ? { body: bodyStr } : {})
  });
}

async function amazonRates(
  cfg: ProviderConfigRecord,
  input: RateLookupInput,
  settings: LogisticsSettings
): Promise<ServiceabilityQuote[]> {
  const payload = {
    shipFrom: {
      name: settings.contactName || "Plusmark",
      addressLine1: settings.addressLine1,
      city: settings.city,
      stateOrRegion: settings.state,
      postalCode: input.pickupPincode,
      countryCode: "IN",
      phoneNumber: cleanPhone10(settings.phone)
    },
    shipTo: {
      name: "Customer",
      addressLine1: "Delivery Address",
      city: "City",
      stateOrRegion: "IN",
      postalCode: input.deliveryPincode,
      countryCode: "IN",
      phoneNumber: "9999999999"
    },
    packages: [
      {
        dimensions: {
          length: Math.round(input.parcel.lengthCm),
          width: Math.round(input.parcel.breadthCm),
          height: Math.round(input.parcel.heightCm),
          unit: "CENTIMETER"
        },
        weight: {
          value: Math.round(chargeableWeightKg(input.parcel) * 100) / 100,
          unit: "KILOGRAM"
        },
        insuredValue: { value: Math.max(1, Math.round(input.declaredValueInr)), unit: "INR" },
        packageClientReferenceId: `rate-${Date.now()}`
      }
    ],
    channelDetails: { channelType: "EXTERNAL" },
    ...(input.isCod
      ? {
          valueAddedServices: {
            collectOnDelivery: { amount: { value: Math.round(input.declaredValueInr), unit: "INR" } }
          }
        }
      : {})
  };
  const res = await amazonFetch(cfg.credentials, "POST", "/shipping/v2/shipments/rates", payload);
  const text = await res.text();
  if (!res.ok) throw new Error(`Amazon Shipping rates error: ${sanitizeJsonError(res.status, text)}`);
  const json = JSON.parse(text) as {
    payload?: {
      rates?: {
        rateId: string;
        carrierName?: string;
        serviceName?: string;
        totalCharge?: { value?: number };
        promise?: { deliveryWindow?: { end?: string } };
      }[];
    };
  };
  return (json.payload?.rates ?? []).map((r) => {
    const etdDate = r.promise?.deliveryWindow?.end ? String(r.promise.deliveryWindow.end).slice(0, 10) : null;
    const estDays = etdDate ? Math.max(1, Math.ceil((new Date(etdDate).getTime() - Date.now()) / 86_400_000)) : null;
    return {
      provider: cfg.id,
      providerName: cfg.name,
      mode: "live",
      courierCode: r.rateId,
      courierName: r.carrierName || "Amazon Shipping",
      serviceName: r.serviceName || "Amazon Standard",
      rateInr: Number(r.totalCharge?.value ?? 0),
      codAvailable: true,
      prepaidAvailable: true,
      estimatedDays: estDays,
      etd: etdDate,
      rating: 4.9,
      isSurface: true
    };
  });
}

async function amazonBook(
  cfg: ProviderConfigRecord,
  input: BookShipmentInput,
  settings: LogisticsSettings
): Promise<BookedShipmentOutput> {
  const payload = {
    shipFrom: {
      name: settings.contactName || "Plusmark",
      addressLine1: settings.addressLine1,
      ...(settings.addressLine2 ? { addressLine2: settings.addressLine2 } : {}),
      city: settings.city,
      stateOrRegion: settings.state,
      postalCode: settings.pincode,
      countryCode: "IN",
      email: settings.email,
      phoneNumber: cleanPhone10(settings.phone)
    },
    shipTo: {
      name: input.shippingAddress.recipientName,
      addressLine1: input.shippingAddress.line1,
      ...(input.shippingAddress.line2 ? { addressLine2: input.shippingAddress.line2 } : {}),
      city: input.shippingAddress.city,
      stateOrRegion: input.shippingAddress.state,
      postalCode: input.shippingAddress.pincode,
      countryCode: "IN",
      email: input.customerEmail,
      phoneNumber: cleanPhone10(input.shippingAddress.phone)
    },
    packages: [
      {
        dimensions: {
          length: Math.round(input.parcel.lengthCm),
          width: Math.round(input.parcel.breadthCm),
          height: Math.round(input.parcel.heightCm),
          unit: "CENTIMETER"
        },
        weight: {
          value: Math.round(chargeableWeightKg(input.parcel) * 100) / 100,
          unit: "KILOGRAM"
        },
        insuredValue: { value: Math.max(1, Math.round(input.totalInr)), unit: "INR" },
        packageClientReferenceId: input.orderNumber,
        items: input.items.map((it, idx) => ({
          itemIdentifier: it.sku || String(idx + 1),
          quantity: it.quantity,
          itemValue: { value: Math.max(1, Math.round(it.unitPriceInr)), unit: "INR" },
          description: it.name.slice(0, 120)
        }))
      }
    ],
    channelDetails: { channelType: "EXTERNAL" },
    labelSpecifications: {
      format: "PDF",
      size: { width: 4, length: 6, unit: "INCH" },
      dpi: 203,
      pageLayout: "DEFAULT",
      needFileJoining: false,
      requestedDocumentTypes: ["LABEL"]
    },
    serviceSelection: {
      serviceId: input.courierCode ? [input.courierCode] : ["SWA-IN-OA"]
    },
    ...(input.paymentMethod === "cod"
      ? {
          valueAddedServices: {
            collectOnDelivery: { amount: { value: Math.round(input.totalInr), unit: "INR" } }
          }
        }
      : {})
  };
  const res = await amazonFetch(cfg.credentials, "POST", "/shipping/v2/oneClickShipment", payload);
  const text = await res.text();
  if (!res.ok) throw new Error(`Amazon Shipping booking failed: ${sanitizeJsonError(res.status, text)}`);
  const json = JSON.parse(text) as {
    payload?: {
      shipmentId?: string;
      packageDocumentDetails?: {
        trackingId?: string;
        packageDocuments?: { contents?: string; format?: string }[];
      }[];
      carrier?: { name?: string };
      service?: { name?: string };
      totalCharge?: { value?: number };
    };
  };
  const p = json.payload;
  const doc = p?.packageDocumentDetails?.[0];
  const awb = doc?.trackingId;
  if (!awb || !p?.shipmentId) {
    throw new Error(`Amazon Shipping response missing trackingId/shipmentId: ${text.slice(0, 200)}`);
  }
  const pdfBase64 = doc?.packageDocuments?.[0]?.contents;
  return {
    provider: cfg.id,
    carrierId: cfg.id,
    carrierName: p.carrier?.name || "Amazon Shipping",
    serviceName: p.service?.name || input.serviceName || "Amazon Shipping Standard",
    awb,
    trackingUrl: trackingUrlFromTemplate(LOGISTICS_PROVIDER_CATALOG.amazon_shipping.trackingUrlTemplate, awb),
    providerOrderId: input.orderNumber,
    providerShipmentId: p.shipmentId,
    labelUrl: pdfBase64 ? `data:application/pdf;base64,${pdfBase64}` : null,
    manifestUrl: null,
    pickupToken: p.shipmentId,
    shippingCostInr: p.totalCharge?.value ?? null,
    etaFrom: null,
    etaTo: null,
    raw: json
  };
}

async function amazonTrack(cfg: ProviderConfigRecord, awb: string): Promise<LiveTrackingOutput> {
  const qs = new URLSearchParams({ trackingId: awb, carrierId: "AMZN_IN" });
  const res = await amazonFetch(cfg.credentials, "GET", `/shipping/v2/tracking?${qs.toString()}`);
  const text = await res.text();
  if (!res.ok) throw new Error(`Amazon Shipping track failed: ${sanitizeJsonError(res.status, text)}`);
  const json = JSON.parse(text) as {
    payload?: {
      summary?: { status?: string; trackingDetailCodes?: { forward?: string[] } };
      promisedDeliveryDate?: string;
      eventHistory?: {
        eventCode?: string;
        eventTime?: string;
        location?: { city?: string; stateOrRegion?: string };
      }[];
    };
  };
  const p = json.payload;
  const rawStatus = p?.summary?.status || "InTransit";
  const checkpoints: TrackingCheckpoint[] = (p?.eventHistory ?? [])
    .slice()
    .reverse()
    .map((e) => ({
      at: e.eventTime ? new Date(e.eventTime).toISOString() : new Date().toISOString(),
      status: String(e.eventCode ?? ""),
      normalizedStatus: normalize3plStatus(e.eventCode),
      location: e.location ? [e.location.city, e.location.stateOrRegion].filter(Boolean).join(", ") : null,
      activity: String(e.eventCode ?? "Scan event").replace(/([A-Z])/g, " $1").trim()
    }));
  const latest = checkpoints[0];
  return {
    provider: cfg.id,
    awb,
    status: normalize3plStatus(rawStatus),
    rawStatus,
    location: latest?.location ?? null,
    activity: latest?.activity ?? rawStatus,
    eventTime: latest?.at ?? new Date().toISOString(),
    etaTo: p?.promisedDeliveryDate ? String(p.promisedDeliveryDate).slice(0, 10) : null,
    checkpoints,
    raw: json
  };
}

async function amazonCancel(cfg: ProviderConfigRecord, shipmentIdOrAwb: string): Promise<void> {
  const res = await amazonFetch(
    cfg.credentials,
    "PUT",
    `/shipping/v2/shipments/${encodeURIComponent(shipmentIdOrAwb)}/cancel`,
    {}
  );
  const text = await res.text();
  if (!res.ok) throw new Error(`Amazon Shipping cancel failed: ${sanitizeJsonError(res.status, text)}`);
}

/* -------------------------------------------------------------------------- */
/* Custom 3PL / Direct Courier REST Adapter                                   */
/* -------------------------------------------------------------------------- */

function customHeaders(creds: Record<string, string>): Record<string, string> {
  const headers: Record<string, string> = { "Content-Type": "application/json", Accept: "application/json" };
  if (creds.extraHeadersJson?.trim()) {
    try {
      const parsed = JSON.parse(creds.extraHeadersJson.trim()) as Record<string, unknown>;
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        for (const [k, v] of Object.entries(parsed)) {
          if (typeof v === "string" && k.trim()) headers[k.trim()] = v;
        }
      }
    } catch {
      /* ignore invalid optional header JSON */
    }
  }
  if (creds.authHeader?.trim()) headers.Authorization = creds.authHeader.trim();
  return headers;
}

async function customRates(cfg: ProviderConfigRecord, input: RateLookupInput): Promise<ServiceabilityQuote[]> {
  const url = cfg.credentials.serviceabilityUrl?.trim();
  if (!url) throw new Error(`${cfg.name}: Serviceability Endpoint URL is required in Live mode.`);
  const res = await fetch(url, {
    method: "POST",
    headers: customHeaders(cfg.credentials),
    body: JSON.stringify(input)
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`${cfg.name} rate error: ${sanitizeJsonError(res.status, text)}`);
  const json = JSON.parse(text) as { quotes?: Partial<ServiceabilityQuote>[]; rate?: number; estimatedDays?: number };
  const label = cfg.credentials.displayName || cfg.name;
  const list = Array.isArray(json.quotes)
    ? json.quotes
    : [{ rateInr: json.rate ?? 0, estimatedDays: json.estimatedDays ?? 4 }];
  return list.map((q, idx) => ({
    provider: cfg.id,
    providerName: label,
    mode: "live",
    courierCode: String(q.courierCode || `${cfg.id.toUpperCase()}_${idx + 1}`),
    courierName: String(q.courierName || label),
    serviceName: String(q.serviceName || "Standard"),
    rateInr: Number(q.rateInr ?? 0),
    codAvailable: q.codAvailable ?? true,
    prepaidAvailable: q.prepaidAvailable ?? true,
    estimatedDays: q.estimatedDays ?? null,
    etd: q.etd ?? null
  }));
}

async function customBook(
  cfg: ProviderConfigRecord,
  input: BookShipmentInput,
  settings: LogisticsSettings
): Promise<BookedShipmentOutput> {
  const url = cfg.credentials.bookUrl?.trim();
  if (!url) throw new Error(`${cfg.name}: Book Shipment Endpoint URL is required in Live mode.`);
  const res = await fetch(url, {
    method: "POST",
    headers: customHeaders(cfg.credentials),
    body: JSON.stringify({ order: input, pickup: settings })
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`${cfg.name} booking error: ${sanitizeJsonError(res.status, text)}`);
  const json = JSON.parse(text) as {
    awb?: string;
    waybill?: string;
    tracking_number?: string;
    tracking_url?: string;
    label_url?: string;
    shipment_id?: string;
    carrier_name?: string;
    rate?: number;
  };
  const awb = json.awb || json.tracking_number || json.waybill;
  if (!awb) throw new Error(`${cfg.name} book response did not return an 'awb', 'waybill', or 'tracking_number'.`);
  const label = cfg.credentials.displayName || cfg.name;
  return {
    provider: cfg.id,
    carrierId: cfg.id,
    carrierName: json.carrier_name || label,
    serviceName: input.serviceName || "Standard",
    awb,
    trackingUrl: json.tracking_url || trackingUrlFromTemplate(cfg.credentials.trackingUrlTemplate, awb),
    providerOrderId: input.orderNumber,
    providerShipmentId: json.shipment_id || awb,
    labelUrl: json.label_url ?? null,
    manifestUrl: null,
    pickupToken: null,
    shippingCostInr: json.rate ?? null,
    etaFrom: null,
    etaTo: null,
    raw: json
  };
}

async function customTrack(cfg: ProviderConfigRecord, awb: string): Promise<LiveTrackingOutput> {
  const tpl = cfg.credentials.trackUrl?.trim();
  if (!tpl) throw new Error(`${cfg.name}: Track Endpoint URL is required in Live mode.`);
  const url = tpl.replace(/\{tracking\}/gi, encodeURIComponent(awb));
  const res = await fetch(url, { headers: customHeaders(cfg.credentials) });
  const text = await res.text();
  if (!res.ok) throw new Error(`${cfg.name} track error: ${sanitizeJsonError(res.status, text)}`);
  const json = JSON.parse(text) as {
    status?: string;
    location?: string;
    activity?: string;
    eta?: string;
    checkpoints?: TrackingCheckpoint[];
  };
  return {
    provider: cfg.id,
    awb,
    status: normalize3plStatus(json.status),
    rawStatus: json.status || "IN_TRANSIT",
    location: json.location ?? null,
    activity: json.activity || json.status || "Scan updated",
    eventTime: new Date().toISOString(),
    etaTo: json.eta ?? null,
    checkpoints: Array.isArray(json.checkpoints) ? json.checkpoints : [],
    raw: json
  };
}

async function customCancel(
  cfg: ProviderConfigRecord,
  awb: string,
  options?: { action?: "cancel" | "rto"; reason?: string }
): Promise<void> {
  const action = options?.action ?? "cancel";
  const url =
    (action === "rto" ? cfg.credentials.rtoUrl?.trim() : "") ||
    cfg.credentials.cancelUrl?.trim();
  if (!url) throw new Error(`${cfg.name}: ${action === "rto" ? "RTO / " : ""}Cancel Endpoint URL is required in Live mode.`);
  const res = await fetch(url, {
    method: "POST",
    headers: customHeaders(cfg.credentials),
    body: JSON.stringify({ awb, action, reason: options?.reason ?? "Cancelled" })
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`${cfg.name} ${action} error: ${sanitizeJsonError(res.status, text)}`);
}

/* -------------------------------------------------------------------------- */
/* Unified Dispatch API                                                       */
/* -------------------------------------------------------------------------- */

export async function testProviderConnection(
  cfg: ProviderConfigRecord
): Promise<{ ok: boolean; message: string; pickupLocations?: ShiprocketPickupLocation[] }> {
  const adapter = resolveAdapterType(cfg.id, cfg.adapterType);
  if (!shouldUseRealProviderApi(cfg)) {
    return {
      ok: true,
      message: `${cfg.name} is running in Offline Sandbox Simulator mode (no keys configured or Use Real API disabled).`
    };
  }
  if (adapter === "shiprocket") {
    const locations = await shiprocketPickupLocations(cfg.credentials);
    const summary = locations.length
      ? ` Found ${locations.length} pickup location${locations.length === 1 ? "" : "s"} (${locations
          .slice(0, 3)
          .map((l) => `${l.pickupLocation} · ${l.pinCode}`)
          .join(", ")}).`
      : " Connected! Remember to configure a Pickup Address inside Shiprocket Settings.";
    return {
      ok: true,
      message: `${cfg.name} (${cfg.mode === "sandbox" ? "Sandbox API Test" : "Live API"}) authenticated!${summary}`,
      pickupLocations: locations
    };
  }
  if (adapter === "delhivery") {
    const token = delhiveryToken(cfg.credentials);
    const host = delhiveryHost(cfg.credentials);
    const res = await fetch(`${host}/c/api/pin-codes/json/?filter_codes=382405`, {
      headers: { Authorization: `Token ${token}`, Accept: "application/json" }
    });
    if (!res.ok) throw new Error(`Delhivery returned HTTP ${res.status}`);
    return { ok: true, message: `${cfg.name} token verified against ${host}.` };
  }
  if (adapter === "amazon_shipping") {
    await amazonAccessToken(cfg.credentials);
    return { ok: true, message: `${cfg.name} LWA OAuth refresh token verified.` };
  }
  if (!cfg.credentials.bookUrl?.trim()) throw new Error("Enter at least the Create Shipment / AWB Endpoint URL.");
  return { ok: true, message: `${cfg.name} endpoint configuration verified.` };
}

export async function fetchProviderRates(
  cfg: ProviderConfigRecord,
  input: RateLookupInput,
  settings: LogisticsSettings
): Promise<ServiceabilityQuote[]> {
  if (!shouldUseRealProviderApi(cfg)) return simulateRates(cfg, input);
  const adapter = resolveAdapterType(cfg.id, cfg.adapterType);
  if (adapter === "shiprocket") return shiprocketRates(cfg, input);
  if (adapter === "delhivery") return delhiveryRates(cfg, input);
  if (adapter === "amazon_shipping") return amazonRates(cfg, input, settings);
  return customRates(cfg, input);
}

export async function createOrderOnlyWithProvider(
  cfg: ProviderConfigRecord,
  input: BookShipmentInput,
  settings: LogisticsSettings
): Promise<BookedShipmentOutput> {
  const adapter = resolveAdapterType(cfg.id, cfg.adapterType);
  if (adapter !== "shiprocket") {
    throw new Error(`Order-tab sync without AWB is currently supported for Shiprocket only (got ${cfg.name}).`);
  }
  if (!shouldBookRealProviderShipment(cfg)) {
    const suffix = `${Date.now().toString().slice(-6)}${Math.floor(10 + Math.random() * 89)}`;
    return {
      provider: cfg.id,
      carrierId: cfg.id,
      carrierName: `${cfg.name} (Sandbox Order Tab)`,
      serviceName: "Sandbox Simulated Order Sync (No AWB)",
      awb: "",
      trackingUrl: "",
      providerOrderId: `SR-ORD-${input.orderNumber}`,
      providerShipmentId: `SR-SHP-${suffix}`,
      labelUrl: null,
      invoiceUrl: null,
      manifestUrl: null,
      pickupToken: null,
      shippingCostInr: null,
      etaFrom: null,
      etaTo: null,
      raw: { sandbox: true, orderOnly: true }
    };
  }
  return shiprocketCreateOrderOnly(cfg, input, settings);
}

export async function syncShiprocketOrderWithProvider(
  cfg: ProviderConfigRecord,
  providerOrderId: string
): Promise<ShiprocketOrderSyncOutput> {
  if (!shouldBookRealProviderShipment(cfg)) {
    return {
      providerOrderId,
      providerShipmentId: null,
      awb: null,
      courierName: null,
      trackingUrl: null,
      labelUrl: null,
      status: "pending",
      rawStatus: "SANDBOX_NEW",
      activity: "Sandbox order awaiting AWB (switch Shiprocket to Live mode for real Shiprocket dashboard orders)",
      raw: { sandbox: true, orderOnly: true }
    };
  }
  return shiprocketSyncOrderById(cfg, providerOrderId);
}

export async function bookWithProvider(
  cfg: ProviderConfigRecord,
  input: BookShipmentInput,
  settings: LogisticsSettings
): Promise<BookedShipmentOutput> {
  if (!shouldBookRealProviderShipment(cfg)) return simulateBook(cfg, input, settings);
  const adapter = resolveAdapterType(cfg.id, cfg.adapterType);
  if (adapter === "shiprocket") return shiprocketBook(cfg, input, settings);
  if (adapter === "delhivery") return delhiveryBook(cfg, input, settings);
  if (adapter === "amazon_shipping") return amazonBook(cfg, input, settings);
  return customBook(cfg, input, settings);
}

export async function trackWithProvider(
  cfg: ProviderConfigRecord,
  awb: string,
  currentStatus?: string | null
): Promise<LiveTrackingOutput> {
  if (!shouldBookRealProviderShipment(cfg)) return simulateTrack(cfg, awb, currentStatus);
  const adapter = resolveAdapterType(cfg.id, cfg.adapterType);
  if (adapter === "shiprocket") return shiprocketTrack(cfg, awb);
  if (adapter === "delhivery") return delhiveryTrack(cfg, awb);
  if (adapter === "amazon_shipping") return amazonTrack(cfg, awb);
  return customTrack(cfg, awb);
}

export async function cancelWithProvider(
  cfg: ProviderConfigRecord,
  awb: string,
  providerShipmentId?: string | null,
  options?: { action?: "cancel" | "rto"; reason?: string; providerOrderId?: string | null }
): Promise<void> {
  if (!shouldBookRealProviderShipment(cfg)) return;
  const adapter = resolveAdapterType(cfg.id, cfg.adapterType);
  if (adapter === "shiprocket") return shiprocketCancel(cfg, awb, options?.providerOrderId);
  if (adapter === "delhivery") return delhiveryCancel(cfg, awb);
  if (adapter === "amazon_shipping") return amazonCancel(cfg, providerShipmentId || awb);
  return customCancel(cfg, awb, options);
}
