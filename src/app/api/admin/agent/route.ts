import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { verifyCallerAdmin } from "@/lib/server/admin-auth";
import { consumeRateLimit, requestKey } from "@/lib/server/rate-limit";
import {
  runAdminAiAgent,
  type AgentChatMessage,
  type AiAgentProvider
} from "@/lib/server/admin-agent/providers";
import { executeAdminTool } from "@/lib/server/admin-agent/tools-exec";
import { SUPABASE_ANON_KEY, SUPABASE_URL } from "@/lib/supabase/config";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

function bearerFrom(request: Request): string {
  const h = request.headers.get("authorization") ?? "";
  return h.toLowerCase().startsWith("bearer ") ? h.slice(7).trim() : "";
}

function envKeyFor(provider: AiAgentProvider, inlineKey: string): { key: string; provider: AiAgentProvider } {
  const geminiEnv = process.env.GEMINI_API_KEY?.trim() || process.env.GOOGLE_API_KEY?.trim() || "";
  const openaiEnv = process.env.OPENAI_API_KEY?.trim() || "";
  const anthropicEnv = process.env.ANTHROPIC_API_KEY?.trim() || "";

  if (inlineKey) return { key: inlineKey, provider };
  if (provider === "gemini" && geminiEnv) return { key: geminiEnv, provider: "gemini" };
  if (provider === "openai" && openaiEnv) return { key: openaiEnv, provider: "openai" };
  if (provider === "anthropic" && anthropicEnv) return { key: anthropicEnv, provider: "anthropic" };
  if (provider === "auto") {
    if (geminiEnv) return { key: geminiEnv, provider: "gemini" };
    if (openaiEnv) return { key: openaiEnv, provider: "openai" };
    if (anthropicEnv) return { key: anthropicEnv, provider: "anthropic" };
  }
  return { key: "", provider };
}

export async function POST(request: Request) {
  if (!consumeRateLimit(requestKey(request, "admin-agent"), 25, 60_000)) {
    return NextResponse.json({ error: "Too many AI requests. Wait a moment and try again." }, { status: 429 });
  }

  const auth = await verifyCallerAdmin(request);
  if (!auth.ok) return auth.response;
  const token = bearerFrom(request);

  const body = (await request.json().catch(() => null)) as {
    messages?: AgentChatMessage[];
    provider?: AiAgentProvider;
    model?: string | null;
    apiKey?: string;
    pageContext?: { pathname?: string; productSlug?: string | null; orderId?: string | null };
    confirmAction?: { toolName: string; args: Record<string, unknown>; prompt?: string };
  } | null;

  // Direct confirmation execution (destructive / refund / cancel)
  if (body?.confirmAction?.toolName) {
    const outcome = await executeAdminTool(
      body.confirmAction.toolName,
      { ...(body.confirmAction.args ?? {}), confirmDestructive: true },
      {
        token,
        userId: auth.userId,
        email: auth.email,
        prompt: body.confirmAction.prompt || `Confirm ${body.confirmAction.toolName}`
      }
    );
    return NextResponse.json(
      {
        reply: outcome.summary,
        actions: [
          {
            tool: body.confirmAction.toolName,
            ok: outcome.ok,
            summary: outcome.summary,
            mutated: outcome.mutated,
            mutatedSlug: outcome.mutatedSlug
          }
        ],
        mutated: Boolean(outcome.mutated),
        mutatedSlugs: outcome.mutatedSlug ? [outcome.mutatedSlug] : [],
        links: outcome.links ?? [],
        tables: outcome.tableRows?.length ? [{ title: outcome.tableTitle || body.confirmAction.toolName, rows: outcome.tableRows }] : [],
        pendingConfirmations: []
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  }

  const rawMessages = Array.isArray(body?.messages) ? body.messages : [];
  const messages: AgentChatMessage[] = rawMessages
    .filter(
      (m): m is AgentChatMessage =>
        Boolean(m) &&
        (m.role === "user" || m.role === "assistant") &&
        typeof m.content === "string" &&
        m.content.trim().length > 0
    )
    .slice(-16)
    .map((m) => ({ role: m.role, content: m.content.trim().slice(0, 6000) }));

  if (messages.length === 0 || messages[messages.length - 1].role !== "user") {
    return NextResponse.json({ error: "Write a command for Admin Copilot." }, { status: 400 });
  }

  let preferredProvider: AiAgentProvider =
    body?.provider === "gemini" || body?.provider === "openai" || body?.provider === "anthropic" ? body.provider : "auto";
  let modelOverride = typeof body?.model === "string" && body.model.trim() ? body.model.trim() : null;
  let storedDbKey = "";

  if (token && SUPABASE_URL && SUPABASE_ANON_KEY) {
    const client = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: { persistSession: false, autoRefreshToken: false },
      global: { headers: { Authorization: `Bearer ${token}` } }
    });
    const { data, error } = await client
      .from("admin_ai_settings")
      .select("provider,model,api_key")
      .eq("id", "default")
      .maybeSingle();
    if (!error && data) {
      if (!body?.provider && data.provider) preferredProvider = data.provider as AiAgentProvider;
      if (!modelOverride && data.model) modelOverride = data.model;
      if (data.api_key) storedDbKey = data.api_key;
    }
  }

  const resolved = envKeyFor(preferredProvider, body?.apiKey?.trim() || storedDbKey);
  if (!resolved.key) {
    return NextResponse.json(
      {
        code: "AI_NOT_CONFIGURED",
        error: "Add a Gemini, OpenAI, or Claude API key in the AI Copilot key bar to run commands."
      },
      { status: 503, headers: { "Cache-Control": "no-store" } }
    );
  }

  try {
    const result = await runAdminAiAgent({
      provider: resolved.provider,
      model: modelOverride,
      apiKey: resolved.key,
      messages,
      caller: {
        token,
        userId: auth.userId,
        email: auth.email,
        prompt: messages[messages.length - 1].content
      },
      pageContext: body?.pageContext
    });

    return NextResponse.json(result, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "AI agent execution failed." },
      { status: 502, headers: { "Cache-Control": "no-store" } }
    );
  }
}
