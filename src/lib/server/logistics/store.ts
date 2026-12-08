import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import {
  DEFAULT_LOGISTICS_SETTINGS,
  LOGISTICS_PROVIDER_CATALOG,
  LOGISTICS_SETTINGS_KEY,
  maskSecret,
  normalizeLogisticsSettings,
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

function envCredsFor(id: LogisticsProviderId): { credentials: Record<string, string>; webhookSecret: string | null } {
  if (id === "shiprocket") {
    return {
      credentials: {
        ...(process.env.SHIPROCKET_EMAIL ? { email: process.env.SHIPROCKET_EMAIL.trim() } : {}),
        ...(process.env.SHIPROCKET_PASSWORD ? { password: process.env.SHIPROCKET_PASSWORD.trim() } : {}),
        ...(process.env.SHIPROCKET_PICKUP_LOCATION ? { pickupLocation: process.env.SHIPROCKET_PICKUP_LOCATION.trim() } : {})
      },
      webhookSecret: process.env.SHIPROCKET_WEBHOOK_SECRET?.trim() || null
    };
  }
  if (id === "delhivery") {
    return {
      credentials: {
        ...(process.env.DELHIVERY_API_TOKEN ? { apiToken: process.env.DELHIVERY_API_TOKEN.trim() } : {}),
        ...(process.env.DELHIVERY_PICKUP_LOCATION ? { pickupLocation: process.env.DELHIVERY_PICKUP_LOCATION.trim() } : {})
      },
      webhookSecret: process.env.DELHIVERY_WEBHOOK_SECRET?.trim() || null
    };
  }
  if (id === "amazon_shipping") {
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
  { id: "shiprocket", name: "Shiprocket", enabled: true, mode: "sandbox", priority: 1, credentials: {}, webhook_secret: null },
  { id: "delhivery", name: "Delhivery", enabled: true, mode: "sandbox", priority: 2, credentials: {}, webhook_secret: null },
  { id: "amazon_shipping", name: "Amazon Shipping", enabled: true, mode: "sandbox", priority: 3, credentials: {}, webhook_secret: null },
  { id: "custom", name: "Custom 3PL / Webhook Courier", enabled: false, mode: "sandbox", priority: 4, credentials: {}, webhook_secret: null }
];

export interface PublicProviderView {
  id: LogisticsProviderId;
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
  const dbRows = (provRes.error ? [] : provRes.data ?? []) as {
    id: LogisticsProviderId;
    name: string;
    enabled: boolean;
    mode: ProviderMode;
    priority: number;
    credentials: Record<string, unknown> | null;
    webhook_secret: string | null;
    updated_at?: string | null;
  }[];

  const byId = new Map(dbRows.map((r) => [r.id, r]));
  const providers: ProviderConfigRecord[] = [];
  const publicProviders: PublicProviderView[] = [];

  for (const def of DEFAULT_PROVIDERS) {
    const row = byId.get(def.id);
    const meta = LOGISTICS_PROVIDER_CATALOG[def.id];
    const env = envCredsFor(def.id);
    const mergedCreds: Record<string, string> = { ...env.credentials };
    if (row?.credentials && typeof row.credentials === "object") {
      for (const [k, v] of Object.entries(row.credentials)) {
        if (typeof v === "string" && v.trim()) {
          mergedCreds[k] = v.trim();
        }
      }
    }

    const rec: ProviderConfigRecord = {
      id: def.id,
      name: row?.name || meta.name,
      enabled: row ? Boolean(row.enabled) : def.enabled,
      mode: row?.mode === "live" ? "live" : "sandbox",
      priority: row?.priority ?? def.priority,
      credentials: mergedCreds,
      webhook_secret: row?.webhook_secret || env.webhookSecret
    };
    providers.push(rec);

    const maskedCreds: Record<string, string> = {};
    const hasSecretKeys: Record<string, boolean> = {};
    for (const f of meta.fields) {
      const val = rec.credentials[f.key] ?? "";
      if (f.secret) {
        hasSecretKeys[f.key] = Boolean(val);
        maskedCreds[f.key] = val ? maskSecret(val) : "";
      } else {
        hasSecretKeys[f.key] = Boolean(val);
        maskedCreds[f.key] = val;
      }
    }

    const liveReady = meta.fields
      .filter((f) => f.requiredInLive)
      .every((f) => Boolean(rec.credentials[f.key]?.trim()));

    publicProviders.push({
      id: rec.id,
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
    });
  }

  providers.sort((a, b) => a.priority - b.priority);
  publicProviders.sort((a, b) => a.priority - b.priority);

  return { tableAvailable, settings, providers, publicProviders };
}
