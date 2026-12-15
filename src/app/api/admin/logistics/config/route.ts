import { NextResponse } from "next/server";
import {
  BUILTIN_PROVIDER_IDS,
  LOGISTICS_SETTINGS_KEY,
  getProviderCatalogMeta,
  isMaskedPlaceholder,
  normalizeLogisticsSettings,
  resolveAdapterType,
  slugifyProviderId,
  type BuiltinAdapterId,
  type LogisticsProviderId,
  type ProviderMode
} from "@/lib/logistics/types";
import { verifyCallerAdmin } from "@/lib/server/admin-auth";
import { testProviderConnection } from "@/lib/server/logistics/providers";
import { adminBearerClient, bearerFromRequest, loadLogisticsState } from "@/lib/server/logistics/store";
import { SUPABASE_URL } from "@/lib/supabase/config";

export const dynamic = "force-dynamic";

function mergeCredentialEdits(
  existing: Record<string, string>,
  incoming: Record<string, unknown> | undefined
): Record<string, string> {
  const nextCreds: Record<string, string> = { ...existing };
  let invalidateTokenCache = false;
  if (incoming && typeof incoming === "object") {
    for (const [k, rawVal] of Object.entries(incoming)) {
      if (k.startsWith("_") || typeof rawVal !== "string") continue;
      if (isMaskedPlaceholder(rawVal)) continue;
      const trimmed = rawVal.trim();
      if (k === "email" || k === "password" || k === "apiBaseUrl" || k === "pickupLocation") {
        if ((nextCreds[k] ?? "") !== trimmed) invalidateTokenCache = true;
      }
      if (trimmed) nextCreds[k] = trimmed;
      else delete nextCreds[k];
    }
  }
  if (invalidateTokenCache) {
    delete nextCreds._cachedToken;
    delete nextCreds._cachedTokenExpiresAt;
    delete nextCreds._cachedTokenHash;
    delete nextCreds._cachedPickupLocation;
    delete nextCreds._cachedPickupHash;
  }
  return nextCreds;
}

export async function GET(request: Request) {
  const auth = await verifyCallerAdmin(request);
  if (!auth.ok) return auth.response;

  const client = adminBearerClient(bearerFromRequest(request));
  const [state, ssRes] = await Promise.all([
    loadLogisticsState(client),
    client.from("store_settings").select("cod_enabled,cod_fee_inr").eq("id", true).maybeSingle()
  ]);
  const baseSb = SUPABASE_URL.replace(/\/$/, "");

  return NextResponse.json(
    {
      tableAvailable: state.tableAvailable,
      settings: state.settings,
      codEnabled: ssRes.data ? Boolean(ssRes.data.cod_enabled) : true,
      codFeeInr: Number(ssRes.data?.cod_fee_inr ?? 0),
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
    action?: "save_settings" | "save_provider" | "create_provider" | "delete_provider" | "test_provider";
    settings?: unknown;
    codEnabled?: boolean;
    codFeeInr?: number;
    provider?: {
      id?: LogisticsProviderId;
      adapterType?: BuiltinAdapterId;
      name?: string;
      tagline?: string;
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

    if (typeof body.codEnabled === "boolean" || typeof body.codFeeInr === "number") {
      const patch: Record<string, unknown> = {};
      if (typeof body.codEnabled === "boolean") patch.cod_enabled = body.codEnabled;
      if (typeof body.codFeeInr === "number" && Number.isFinite(body.codFeeInr)) {
        patch.cod_fee_inr = Math.max(0, Math.round(body.codFeeInr * 100) / 100);
      }
      const { error: ssErr } = await client.from("store_settings").update(patch).eq("id", true);
      if (ssErr) return NextResponse.json({ error: ssErr.message }, { status: 400 });
    }

    return NextResponse.json({
      ok: true,
      settings: clean,
      codEnabled: typeof body.codEnabled === "boolean" ? body.codEnabled : undefined
    });
  }

  if (body.action === "delete_provider") {
    const id = String(body.provider?.id ?? "").trim().toLowerCase();
    if (!id || (BUILTIN_PROVIDER_IDS as readonly string[]).includes(id)) {
      return NextResponse.json({ error: "Built-in providers cannot be deleted (disable them instead)." }, { status: 400 });
    }
    const { error } = await client.from("logistics_providers").delete().eq("id", id);
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ ok: true });
  }

  if (body.action === "create_provider") {
    const pInput = body.provider;
    const rawName = (pInput?.name ?? "").trim();
    if (!rawName) {
      return NextResponse.json({ error: "Courier / provider name is required." }, { status: 400 });
    }
    const rawId = slugifyProviderId(pInput?.id?.trim() || rawName);
    if (!/^[a-z0-9][a-z0-9_-]{1,40}$/.test(rawId)) {
      return NextResponse.json({ error: "Provider ID must be at least 2 characters (letters, numbers, _ or -)." }, { status: 400 });
    }

    const curState = await loadLogisticsState(client);
    if (!curState.tableAvailable) {
      return NextResponse.json({ error: "Logistics tables are not initialized yet." }, { status: 503 });
    }
    if (curState.providers.some((x) => x.id === rawId)) {
      return NextResponse.json({ error: `A provider with ID "${rawId}" already exists.` }, { status: 409 });
    }

    const adapterType = resolveAdapterType(rawId, pInput?.adapterType);
    const creds = mergeCredentialEdits({}, pInput?.credentials);
    if (!creds.displayName && rawName) creds.displayName = rawName;
    const webhookSecret = pInput?.webhookSecret?.trim() || null;
    const nextMode: ProviderMode = pInput?.mode === "live" ? "live" : "sandbox";
    const nextEnabled = pInput?.enabled !== undefined ? Boolean(pInput.enabled) : true;
    const nextPriority = Number.isFinite(Number(pInput?.priority))
      ? Number(pInput?.priority)
      : curState.providers.length + 1;

    const { error } = await client.from("logistics_providers").insert({
      id: rawId,
      adapter_type: adapterType,
      name: rawName,
      tagline: pInput?.tagline?.trim() || null,
      enabled: nextEnabled,
      mode: nextMode,
      priority: nextPriority,
      credentials: creds,
      webhook_secret: webhookSecret,
      updated_by: auth.userId
    });
    if (error) {
      return NextResponse.json(
        {
          error: /constraint|adapter_type|logistics_providers_id_check/i.test(error.message)
            ? `Database schema update needed: ${error.message}`
            : error.message
        },
        { status: 400 }
      );
    }

    // Sync into carriers table so new courier is also available for manual tracking & public tracking URLs
    const meta = getProviderCatalogMeta(rawId, adapterType, rawName, pInput?.tagline);
    const trackingTpl = creds.trackingUrlTemplate?.trim() || meta.trackingUrlTemplate || null;
    await client.from("carriers").upsert(
      {
        id: rawId,
        name: rawName,
        tracking_url_template: trackingTpl,
        active: nextEnabled
      },
      { onConflict: "id" }
    );

    const refreshed = await loadLogisticsState(client);
    return NextResponse.json({
      ok: true,
      provider: refreshed.publicProviders.find((x) => x.id === rawId)
    });
  }

  if (body.action === "save_provider" || body.action === "test_provider") {
    const pInput = body.provider;
    const id = String(pInput?.id ?? "").trim().toLowerCase();
    if (!id) {
      return NextResponse.json({ error: "Provider ID is required." }, { status: 400 });
    }
    const curState = await loadLogisticsState(client);
    const existing = curState.providers.find((x) => x.id === id);
    if (!existing) {
      return NextResponse.json({ error: "Provider not found." }, { status: 404 });
    }

    const adapterType = resolveAdapterType(id, pInput?.adapterType ?? existing.adapterType);
    const nextName = pInput?.name?.trim() || existing.name;
    const nextTagline = pInput?.tagline !== undefined ? pInput.tagline.trim() || null : existing.tagline ?? null;
    const nextCreds = mergeCredentialEdits(existing.credentials, pInput?.credentials);

    let nextWebhookSecret = existing.webhook_secret;
    if (typeof pInput?.webhookSecret === "string" && !isMaskedPlaceholder(pInput.webhookSecret)) {
      nextWebhookSecret = pInput.webhookSecret.trim() || null;
    }

    const nextMode: ProviderMode = pInput?.mode === "live" ? "live" : "sandbox";
    const nextEnabled = pInput?.enabled !== undefined ? Boolean(pInput.enabled) : existing.enabled;
    const nextPriority = Number.isFinite(Number(pInput?.priority)) ? Number(pInput?.priority) : existing.priority;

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
            id,
            adapter_type: adapterType,
            name: nextName,
            tagline: nextTagline,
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

      // Keep carriers row synced cleanly for public tracking URLs
      const meta = getProviderCatalogMeta(id, adapterType, nextName, nextTagline);
      const trackingTpl = nextCreds.trackingUrlTemplate?.trim() || meta.trackingUrlTemplate || null;
      await client.from("carriers").upsert(
        { id, name: nextName, tracking_url_template: trackingTpl, active: nextEnabled },
        { onConflict: "id" }
      );

      const refreshed = await loadLogisticsState(client);
      return NextResponse.json({
        ok: true,
        provider: refreshed.publicProviders.find((x) => x.id === id)
      });
    }

    // test_provider
    try {
      const result = await testProviderConnection({
        ...existing,
        adapterType,
        name: nextName,
        tagline: nextTagline,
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
