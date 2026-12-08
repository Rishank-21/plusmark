import { NextResponse } from "next/server";
import {
  LOGISTICS_PROVIDER_CATALOG,
  LOGISTICS_SETTINGS_KEY,
  isMaskedPlaceholder,
  normalizeLogisticsSettings,
  type LogisticsProviderId,
  type ProviderMode
} from "@/lib/logistics/types";
import { verifyCallerAdmin } from "@/lib/server/admin-auth";
import { testProviderConnection } from "@/lib/server/logistics/providers";
import { adminBearerClient, bearerFromRequest, loadLogisticsState } from "@/lib/server/logistics/store";
import { SUPABASE_URL } from "@/lib/supabase/config";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const auth = await verifyCallerAdmin(request);
  if (!auth.ok) return auth.response;

  const client = adminBearerClient(bearerFromRequest(request));
  const state = await loadLogisticsState(client);
  const baseSb = SUPABASE_URL.replace(/\/$/, "");

  return NextResponse.json(
    {
      tableAvailable: state.tableAvailable,
      settings: state.settings,
      providers: state.publicProviders,
      webhookBaseUrl: baseSb ? `${baseSb}/functions/v1/logistics-webhook` : ""
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}

export async function POST(request: Request) {
  const auth = await verifyCallerAdmin(request);
  if (!auth.ok) return auth.response;

  const client = adminBearerClient(bearerFromRequest(request));
  const body = (await request.json().catch(() => ({}))) as {
    action?: "save_settings" | "save_provider" | "test_provider";
    settings?: unknown;
    provider?: {
      id: LogisticsProviderId;
      enabled?: boolean;
      mode?: ProviderMode;
      priority?: number;
      credentials?: Record<string, unknown>;
      webhookSecret?: string;
    };
  };

  if (body.action === "save_settings") {
    const clean = normalizeLogisticsSettings(body.settings);
    const { error } = await client
      .from("site_content")
      .upsert(
        {
          key: LOGISTICS_SETTINGS_KEY,
          value: clean,
          updated_at: new Date().toISOString()
        },
        { onConflict: "key" }
      );
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ ok: true, settings: clean });
  }

  if (body.action === "save_provider" || body.action === "test_provider") {
    const pInput = body.provider;
    if (!pInput || !LOGISTICS_PROVIDER_CATALOG[pInput.id]) {
      return NextResponse.json({ error: "Invalid logistics provider id." }, { status: 400 });
    }
    const curState = await loadLogisticsState(client);
    const existing = curState.providers.find((x) => x.id === pInput.id);
    if (!existing) {
      return NextResponse.json({ error: "Provider not found." }, { status: 404 });
    }

    const nextCreds: Record<string, string> = { ...existing.credentials };
    if (pInput.credentials && typeof pInput.credentials === "object") {
      for (const [k, rawVal] of Object.entries(pInput.credentials)) {
        if (typeof rawVal !== "string") continue;
        if (isMaskedPlaceholder(rawVal)) continue;
        const trimmed = rawVal.trim();
        if (trimmed) nextCreds[k] = trimmed;
        else delete nextCreds[k];
      }
    }

    let nextWebhookSecret = existing.webhook_secret;
    if (typeof pInput.webhookSecret === "string" && !isMaskedPlaceholder(pInput.webhookSecret)) {
      nextWebhookSecret = pInput.webhookSecret.trim() || null;
    }

    const nextMode: ProviderMode = pInput.mode === "live" ? "live" : "sandbox";
    const nextEnabled = pInput.enabled !== undefined ? Boolean(pInput.enabled) : existing.enabled;
    const nextPriority = Number.isFinite(Number(pInput.priority)) ? Number(pInput.priority) : existing.priority;

    if (body.action === "save_provider") {
      if (!curState.tableAvailable) {
        return NextResponse.json(
          { error: "Run database migration 20270101000022_logistics_3pl_integration.sql first." },
          { status: 503 }
        );
      }
      const { error } = await client
        .from("logistics_providers")
        .upsert(
          {
            id: pInput.id,
            name: LOGISTICS_PROVIDER_CATALOG[pInput.id].name,
            enabled: nextEnabled,
            mode: nextMode,
            priority: nextPriority,
            credentials: nextCreds,
            webhook_secret: nextWebhookSecret,
            updated_by: auth.userId
          },
          { onConflict: "id" }
        );
      if (error) return NextResponse.json({ error: error.message }, { status: 400 });
      const refreshed = await loadLogisticsState(client);
      return NextResponse.json({
        ok: true,
        provider: refreshed.publicProviders.find((x) => x.id === pInput.id)
      });
    }

    // test_provider
    try {
      const result = await testProviderConnection({
        ...existing,
        enabled: nextEnabled,
        mode: nextMode,
        priority: nextPriority,
        credentials: nextCreds,
        webhook_secret: nextWebhookSecret
      });
      return NextResponse.json(result);
    } catch (err) {
      return NextResponse.json(
        { ok: false, error: err instanceof Error ? err.message : "Provider connection test failed." },
        { status: 400 }
      );
    }
  }

  return NextResponse.json({ error: "Unknown action." }, { status: 400 });
}
