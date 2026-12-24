import type { SupabaseClient } from "npm:@supabase/supabase-js@2";
import { adminClient } from "./common.ts";

const BASE = "https://api.razorpay.com/v1";
const CACHE_TTL_MS = 10_000;

export interface RazorpayConfig {
  source: "db" | "env";
  profileId: string | null;
  label: string;
  mode: "test" | "live";
  keyId: string;
  keySecret: string;
  webhookSecret: string;
}

let cachedConfig: { value: RazorpayConfig; expiresAt: number } | null = null;

export function clearRazorpayConfigCache() {
  cachedConfig = null;
}

function envFallbackConfig(): RazorpayConfig {
  const keyId = (Deno.env.get("RAZORPAY_KEY_ID") ?? "").trim();
  const keySecret = (Deno.env.get("RAZORPAY_KEY_SECRET") ?? "").trim();
  const webhookSecret = (Deno.env.get("RAZORPAY_WEBHOOK_SECRET") ?? "").trim();
  if (!keyId || !keySecret) {
    throw new Error("Razorpay keys are not configured (set them in Admin → Payments → Razorpay Keys).");
  }
  return {
    source: "env",
    profileId: null,
    label: "Environment default",
    mode: keyId.startsWith("rzp_test_") ? "test" : "live",
    keyId,
    keySecret,
    webhookSecret,
  };
}

/**
 * Loads the active Razorpay key profile from `public.payment_gateway_profiles`
 * (service_role only), falling back seamlessly to Edge Function env vars if none is active.
 */
export async function getRazorpayConfig(db?: SupabaseClient): Promise<RazorpayConfig> {
  if (cachedConfig && cachedConfig.expiresAt > Date.now()) {
    return cachedConfig.value;
  }

  let resolved: RazorpayConfig | null = null;
  try {
    const client = db ?? adminClient();
    const { data, error } = await client
      .from("payment_gateway_profiles")
      .select("id,label,mode,key_id,key_secret,webhook_secret")
      .eq("provider", "razorpay")
      .eq("is_active", true)
      .limit(1)
      .maybeSingle();

    if (!error && data?.key_id && data?.key_secret) {
      resolved = {
        source: "db",
        profileId: String(data.id),
        label: String(data.label ?? "Razorpay"),
        mode: data.mode === "test" ? "test" : "live",
        keyId: String(data.key_id).trim(),
        keySecret: String(data.key_secret).trim(),
        webhookSecret: String(data.webhook_secret ?? "").trim() || (Deno.env.get("RAZORPAY_WEBHOOK_SECRET") ?? "").trim(),
      };
    }
  } catch {
    // Gracefully fall back to env vars if migration 000039 is not yet applied
  }

  const finalCfg = resolved ?? envFallbackConfig();
  cachedConfig = { value: finalCfg, expiresAt: Date.now() + CACHE_TTL_MS };
  return finalCfg;
}

export async function getRazorpayWebhookSecrets(db?: SupabaseClient): Promise<string[]> {
  const secrets = new Set<string>();
  try {
    const cfg = await getRazorpayConfig(db);
    if (cfg.webhookSecret) secrets.add(cfg.webhookSecret);
  } catch {
    // Ignore if no API key_id/secret configured, still check env webhook secret below
  }
  const envSecret = (Deno.env.get("RAZORPAY_WEBHOOK_SECRET") ?? "").trim();
  if (envSecret) secrets.add(envSecret);
  return Array.from(secrets);
}

// deno-lint-ignore no-explicit-any
async function callWithConfig(cfg: RazorpayConfig, path: string, method: string, body?: unknown): Promise<any> {
  const auth = "Basic " + btoa(`${cfg.keyId}:${cfg.keySecret}`);
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: { Authorization: auth, "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  // deno-lint-ignore no-explicit-any
  let data: any = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = { raw: text };
  }
  if (!res.ok) {
    const msg = data?.error?.description ?? `Razorpay ${method} ${path} failed (${res.status})`;
    const err = new Error(msg) as Error & { status?: number; code?: string };
    err.status = res.status;
    err.code = data?.error?.code;
    throw err;
  }
  return data;
}

export function razorpayFor(cfg: RazorpayConfig) {
  return {
    keyId: () => cfg.keyId,
    keySecret: () => cfg.keySecret,
    mode: () => cfg.mode,
    createOrder: (amountPaise: number, receipt: string, notes: Record<string, string>) =>
      callWithConfig(cfg, "/orders", "POST", { amount: amountPaise, currency: "INR", receipt: receipt.slice(0, 40), notes }),
    fetchPayment: (id: string) => callWithConfig(cfg, `/payments/${encodeURIComponent(id)}`, "GET"),
    capture: (id: string, amountPaise: number) =>
      callWithConfig(cfg, `/payments/${encodeURIComponent(id)}/capture`, "POST", { amount: amountPaise, currency: "INR" }),
    refund: (paymentId: string, amountPaise: number, notes: Record<string, string>) =>
      callWithConfig(cfg, `/payments/${encodeURIComponent(paymentId)}/refund`, "POST", {
        amount: amountPaise,
        speed: "normal",
        notes,
      }),
    testConnection: () => callWithConfig(cfg, "/orders?count=1", "GET"),
  };
}
