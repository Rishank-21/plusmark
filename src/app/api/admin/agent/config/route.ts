import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { verifyCallerAdmin } from "@/lib/server/admin-auth";
import { consumeRateLimit, requestKey } from "@/lib/server/rate-limit";
import { detectProviderFromKey, type AiAgentProvider } from "@/lib/server/admin-agent/providers";
import { SUPABASE_ANON_KEY, SUPABASE_URL } from "@/lib/supabase/config";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

function maskKey(key: string | null | undefined): string | null {
  const clean = key?.trim() ?? "";
  if (!clean) return null;
  if (clean.length <= 8) return "••••••••";
  return `${clean.slice(0, 4)}••••••${clean.slice(-4)}`;
}

function bearerFrom(request: Request): string {
  const h = request.headers.get("authorization") ?? "";
  return h.toLowerCase().startsWith("bearer ") ? h.slice(7).trim() : "";
}

function envKeyStatus() {
  const gemini = Boolean(process.env.GEMINI_API_KEY?.trim() || process.env.GOOGLE_API_KEY?.trim());
  const openai = Boolean(process.env.OPENAI_API_KEY?.trim());
  const anthropic = Boolean(process.env.ANTHROPIC_API_KEY?.trim());
  return { gemini, openai, anthropic, any: gemini || openai || anthropic };
}

function tokenClient(token: string) {
  return createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } }
  });
}

export async function GET(request: Request) {
  const auth = await verifyCallerAdmin(request);
  if (!auth.ok) return auth.response;

  const token = bearerFrom(request);
  const env = envKeyStatus();
  let dbProvider: AiAgentProvider = "auto";
  let dbModel: string | null = null;
  let dbKey: string | null = null;
  let tableAvailable = false;

  if (token && SUPABASE_URL && SUPABASE_ANON_KEY) {
    const { data, error } = await tokenClient(token)
      .from("admin_ai_settings")
      .select("provider,model,api_key")
      .eq("id", "default")
      .maybeSingle();
    if (!error) {
      tableAvailable = true;
      if (data) {
        dbProvider = (data.provider as AiAgentProvider) || "auto";
        dbModel = data.model ?? null;
        dbKey = data.api_key ?? null;
      }
    }
  }

  return NextResponse.json(
    {
      configured: Boolean(dbKey) || env.any,
      source: dbKey ? "db" : env.any ? "env" : "none",
      tableAvailable,
      provider: dbProvider,
      resolvedProvider: dbKey ? detectProviderFromKey(dbKey, dbProvider) : env.gemini ? "gemini" : env.openai ? "openai" : env.anthropic ? "anthropic" : null,
      model: dbModel,
      maskedKey: maskKey(dbKey),
      envProviders: { gemini: env.gemini, openai: env.openai, anthropic: env.anthropic }
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}

export async function POST(request: Request) {
  if (!consumeRateLimit(requestKey(request, "admin-agent-config"), 20, 60_000)) {
    return NextResponse.json({ error: "Too many key updates. Try again in a minute." }, { status: 429 });
  }
  const auth = await verifyCallerAdmin(request);
  if (!auth.ok) return auth.response;

  const body = (await request.json().catch(() => ({}))) as {
    apiKey?: string;
    provider?: AiAgentProvider;
    model?: string | null;
  };
  const provider: AiAgentProvider =
    body.provider === "gemini" || body.provider === "openai" || body.provider === "anthropic" ? body.provider : "auto";
  const model = typeof body.model === "string" && body.model.trim() ? body.model.trim().slice(0, 80) : null;
  const apiKey = typeof body.apiKey === "string" ? body.apiKey.trim() : undefined;

  const token = bearerFrom(request);
  let storedInDb = false;

  if (token && SUPABASE_URL && SUPABASE_ANON_KEY) {
    const client = tokenClient(token);
    const { data: existing, error: selErr } = await client
      .from("admin_ai_settings")
      .select("api_key")
      .eq("id", "default")
      .maybeSingle();

    if (!selErr) {
      const nextKey = apiKey !== undefined ? (apiKey || null) : existing?.api_key ?? null;
      const { error: upErr } = await client.from("admin_ai_settings").upsert(
        {
          id: "default",
          provider,
          model,
          api_key: nextKey,
          updated_by: auth.userId,
          updated_at: new Date().toISOString()
        },
        { onConflict: "id" }
      );
      if (!upErr) storedInDb = true;
    }
  }

  const effectiveProvider = apiKey ? detectProviderFromKey(apiKey, provider) : provider === "auto" ? null : provider;
  return NextResponse.json(
    {
      ok: true,
      storedInDb,
      provider,
      resolvedProvider: effectiveProvider,
      model,
      maskedKey: maskKey(apiKey)
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}

export async function DELETE(request: Request) {
  const auth = await verifyCallerAdmin(request);
  if (!auth.ok) return auth.response;

  const token = bearerFrom(request);
  if (token && SUPABASE_URL && SUPABASE_ANON_KEY) {
    await tokenClient(token)
      .from("admin_ai_settings")
      .update({ api_key: null, updated_by: auth.userId, updated_at: new Date().toISOString() })
      .eq("id", "default");
  }
  return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
}
