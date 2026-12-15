import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import {
  BUILTIN_PROVIDER_IDS,
  DEFAULT_LOGISTICS_SETTINGS,
  LOGISTICS_SETTINGS_KEY,
  getProviderCatalogMeta,
  maskSecret,
  normalizeLogisticsSettings,
  resolveAdapterType,
  type BuiltinAdapterId,
  type LogisticsProviderId,
  type LogisticsSettings,
  type ProviderMode
} from "@/lib/logistics/types";
import type { ProviderConfigRecord } from "@/lib/server/logistics/providers";
import { SUPABASE_ANON_KEY, SUPABASE_URL } from "@/lib/supabase/config";

export function bearerFromRequest(request: Request): string {
  const h = request.headers.get("authorization") ?? "";
  return h.toLowerCase().startsWith("bearer ") ? h.slice(7).trim() : "";
}

export function adminBearerClient(token: string): SupabaseClient {
  if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
    throw new Error("Supabase URL / anon key not configured.");
  }
  return createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } }
  });
}

function envCredsFor(adapter: BuiltinAdapterId): { credentials: Record<string, string>; webhookSecret: string | null } {
  if (adapter === "shiprocket") {
    return {
      credentials: {
        ...(process.env.SHIPROCKET_EMAIL ? { email: process.env.SHIPROCKET_EMAIL.trim() } : {}),
        ...(process.env.SHIPROCKET_PASSWORD ? { password: process.env.SHIPROCKET_PASSWORD.trim() } : {}),
        ...(process.env.SHIPROCKET_PICKUP_LOCATION ? { pickupLocation: process.env.SHIPROCKET_PICKUP_LOCATION.trim() } : {})
      },
      webhookSecret: process.env.SHIPROCKET_WEBHOOK_SECRET?.trim() || null
    };
  }
  if (adapter === "delhivery") {
    return {
      credentials: {
        ...(process.env.DELHIVERY_API_TOKEN ? { apiToken: process.env.DELHIVERY_API_TOKEN.trim() } : {}),
        ...(process.env.DELHIVERY_PICKUP_LOCATION ? { pickupLocation: process.env.DELHIVERY_PICKUP_LOCATION.trim() } : {})
      },
      webhookSecret: process.env.DELHIVERY_WEBHOOK_SECRET?.trim() || null
    };
  }
  if (adapter === "amazon_shipping") {
    return {
      credentials: {
        ...(process.env.AMAZON_SHIPPING_CLIENT_ID ? { clientId: process.env.AMAZON_SHIPPING_CLIENT_ID.trim() } : {}),
        ...(process.env.AMAZON_SHIPPING_CLIENT_SECRET ? { clientSecret: process.env.AMAZON_SHIPPING_CLIENT_SECRET.trim() } : {}),
        ...(process.env.AMAZON_SHIPPING_REFRESH_TOKEN ? { refreshToken: process.env.AMAZON_SHIPPING_REFRESH_TOKEN.trim() } : {}),
        ...(process.env.AMAZON_SHIPPING_AWS_ACCESS_KEY ? { awsAccessKeyId: process.env.AMAZON_SHIPPING_AWS_ACCESS_KEY.trim() } : {}),
        ...(process.env.AMAZON_SHIPPING_AWS_SECRET_KEY ? { awsSecretAccessKey: process.env.AMAZON_SHIPPING_AWS_SECRET_KEY.trim() } : {})
      },
      webhookSecret: process.env.AMAZON_SHIPPING_WEBHOOK_SECRET?.trim() || null
    };
  }
  return { credentials: {}, webhookSecret: process.env.CUSTOM_LOGISTICS_WEBHOOK_SECRET?.trim() || null };
}

const DEFAULT_PROVIDERS: ProviderConfigRecord[] = [
  { id: "shiprocket", adapterType: "shiprocket", name: "Shiprocket", tagline: null, isCustom: false, enabled: true, mode: "sandbox", priority: 1, credentials: {}, webhook_secret: null },
  { id: "delhivery", adapterType: "delhivery", name: "Delhivery", tagline: null, isCustom: false, enabled: true, mode: "sandbox", priority: 2, credentials: {}, webhook_secret: null },
  { id: "amazon_shipping", adapterType: "amazon_shipping", name: "Amazon Shipping", tagline: null, isCustom: false, enabled: true, mode: "sandbox", priority: 3, credentials: {}, webhook_secret: null },
  { id: "custom", adapterType: "custom", name: "Custom 3PL / Webhook Courier", tagline: null, isCustom: false, enabled: false, mode: "sandbox", priority: 4, credentials: {}, webhook_secret: null }
];

export interface PublicProviderView {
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

interface DbProviderRow {
  id: string;
  adapter_type?: string | null;
  name: string;
  tagline?: string | null;
  enabled: boolean;
  mode: ProviderMode;
  priority: number;
  credentials: Record<string, unknown> | null;
  webhook_secret: string | null;
  updated_at?: string | null;
}

function buildProviderPair(
  id: string,
  row: DbProviderRow | undefined,
  fallback?: ProviderConfigRecord,
  persistInternalCreds?: (patch: Record<string, string>) => Promise<void>
): { rec: ProviderConfigRecord; pub: PublicProviderView } {
  const adapterType = resolveAdapterType(id, row?.adapter_type ?? fallback?.adapterType);
  const isBuiltin = (BUILTIN_PROVIDER_IDS as readonly string[]).includes(id);
  const meta = getProviderCatalogMeta(id, adapterType, row?.name || fallback?.name, row?.tagline ?? fallback?.tagline);
  const env = isBuiltin ? envCredsFor(adapterType) : { credentials: {}, webhookSecret: null };

  const mergedCreds: Record<string, string> = { ...env.credentials };
  if (row?.credentials && typeof row.credentials === "object") {
    for (const [k, v] of Object.entries(row.credentials)) {
      if (typeof v === "string" && v.trim()) {
        mergedCreds[k] = v.trim();
      }
    }
  }

  const rec: ProviderConfigRecord = {
    id,
    adapterType,
    name: row?.name || meta.name,
    tagline: row?.tagline ?? null,
    isCustom: !isBuiltin,
    enabled: row ? Boolean(row.enabled) : Boolean(fallback?.enabled),
    mode: row?.mode === "live" ? "live" : "sandbox",
    priority: row?.priority ?? fallback?.priority ?? 20,
    credentials: mergedCreds,
    webhook_secret: row?.webhook_secret || env.webhookSecret,
    ...(persistInternalCreds ? { persistInternalCreds } : {})
  };

  const maskedCreds: Record<string, string> = {};
  const hasSecretKeys: Record<string, boolean> = {};
  for (const f of meta.fields) {
    const val = rec.credentials[f.key] ?? "";
    hasSecretKeys[f.key] = Boolean(val);
    maskedCreds[f.key] = f.secret && val ? maskSecret(val) : val;
  }

  const liveReady = meta.fields
    .filter((f) => f.requiredInLive)
    .every((f) => Boolean(rec.credentials[f.key]?.trim()));

  return {
    rec,
    pub: {
      id: rec.id,
      adapterType,
      isCustom: !isBuiltin,
      name: rec.name,
      tagline: meta.tagline,
      enabled: rec.enabled,
      mode: rec.mode,
      priority: rec.priority,
      liveReady,
      credentials: maskedCreds,
      hasSecretKeys,
      maskedWebhookSecret: rec.webhook_secret ? maskSecret(rec.webhook_secret) : "",
      updatedAt: row?.updated_at ?? null
    }
  };
}

export async function loadLogisticsState(client: SupabaseClient): Promise<{
  tableAvailable: boolean;
  settings: LogisticsSettings;
  providers: ProviderConfigRecord[];
  publicProviders: PublicProviderView[];
}> {
  const [contentRes, provRes, storeRes] = await Promise.all([
    client.from("site_content").select("value").eq("key", LOGISTICS_SETTINGS_KEY).maybeSingle(),
    client.from("logistics_providers").select("*").order("priority"),
    client.from("store_settings").select("seller_name,seller_gstin,seller_state,seller_address,seller_phone,seller_email").maybeSingle()
  ]);

  let settings = normalizeLogisticsSettings(contentRes.data?.value);
  if (!contentRes.data?.value && storeRes.data) {
    const s = storeRes.data as Record<string, unknown>;
    settings = {
      ...DEFAULT_LOGISTICS_SETTINGS,
      ...(typeof s.seller_name === "string" && s.seller_name ? { contactName: s.seller_name } : {}),
      ...(typeof s.seller_gstin === "string" && s.seller_gstin ? { gstin: s.seller_gstin } : {}),
      ...(typeof s.seller_state === "string" && s.seller_state ? { state: s.seller_state } : {}),
      ...(typeof s.seller_address === "string" && s.seller_address ? { addressLine1: s.seller_address } : {}),
      ...(typeof s.seller_phone === "string" && s.seller_phone ? { phone: s.seller_phone } : {}),
      ...(typeof s.seller_email === "string" && s.seller_email ? { email: s.seller_email } : {})
    };
  }

  const tableAvailable = !provRes.error;
  const dbRows = (provRes.error ? [] : provRes.data ?? []) as DbProviderRow[];
  const byId = new Map(dbRows.map((r) => [r.id, r]));

  const providers: ProviderConfigRecord[] = [];
  const publicProviders: PublicProviderView[] = [];
  const seenIds = new Set<string>();

  const makePersister = (id: string, row: DbProviderRow | undefined) =>
    row
      ? async (patch: Record<string, string>) => {
          try {
            const baseCreds =
              row.credentials && typeof row.credentials === "object"
                ? ({ ...row.credentials } as Record<string, unknown>)
                : {};
            Object.assign(baseCreds, patch);
            row.credentials = baseCreds;
            await client.from("logistics_providers").update({ credentials: baseCreds }).eq("id", id);
          } catch {
            /* ignore token cache persistence failures */
          }
        }
      : undefined;

  for (const def of DEFAULT_PROVIDERS) {
    const row = byId.get(def.id);
    const { rec, pub } = buildProviderPair(def.id, row, def, makePersister(def.id, row));
    providers.push(rec);
    publicProviders.push(pub);
    seenIds.add(def.id);
  }

  for (const row of dbRows) {
    if (seenIds.has(row.id)) continue;
    const { rec, pub } = buildProviderPair(row.id, row, undefined, makePersister(row.id, row));
    providers.push(rec);
    publicProviders.push(pub);
  }

  providers.sort((a, b) => a.priority - b.priority);
  publicProviders.sort((a, b) => a.priority - b.priority);

  return { tableAvailable, settings, providers, publicProviders };
}

export interface VariantBoxRecord {
  id: string;
  weight_g: number | null;
  length_cm: number | null;
  breadth_cm: number | null;
  height_cm: number | null;
}

/**
 * Loads parcel weight & optional box dimensions for order variants, gracefully falling back
 * to weight_g only if migration 20270101000030 has not been applied on Postgres yet.
 */
export async function fetchVariantDimensionsMap(
  client: SupabaseClient,
  variantIds: string[]
): Promise<Map<string, VariantBoxRecord>> {
  const map = new Map<string, VariantBoxRecord>();
  const cleanIds = Array.from(new Set(variantIds.filter(Boolean)));
  if (cleanIds.length === 0) return map;

  const fullRes = await client
    .from("product_variants")
    .select("id,weight_g,length_cm,breadth_cm,height_cm")
    .in("id", cleanIds);

  if (!fullRes.error) {
    for (const r of (fullRes.data ?? []) as VariantBoxRecord[]) {
      map.set(r.id, r);
    }
    return map;
  }

  // Fallback before migration 000030 is applied
  const weightRes = await client
    .from("product_variants")
    .select("id,weight_g")
    .in("id", cleanIds);
  for (const r of (weightRes.data ?? []) as { id: string; weight_g: number | null }[]) {
    map.set(r.id, {
      id: r.id,
      weight_g: r.weight_g,
      length_cm: null,
      breadth_cm: null,
      height_cm: null
    });
  }
  return map;
}
