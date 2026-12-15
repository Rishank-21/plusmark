import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { verifyCallerAdmin } from "@/lib/server/admin-auth";
import { consumeRateLimit, requestKey } from "@/lib/server/rate-limit";
import { detectProviderFromKey, type AiAgentProvider } from "@/lib/server/admin-agent/providers";
import {
  createGeminiInteraction,
  extractInteractionText,
  normalizeGeminiTextModel
} from "@/lib/server/gemini-interactions";
import { buildRuleBasedSeoSuggestion } from "@/lib/seo-meta";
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

interface SeoSuggestion {
  seoTitle: string;
  seoDescription: string;
  blurb: string;
  keywords: string[];
  googleProductCategory: string;
}

function parseJsonResponse(text: string): Partial<SeoSuggestion> | null {
  const cleaned = text
    .replace(/^```json\s*/i, "")
    .replace(/^```\s*/i, "")
    .replace(/```\s*$/i, "")
    .trim();
  const match = cleaned.match(/\{[\s\S]*\}/);
  if (!match) return null;
  try {
    return JSON.parse(match[0]) as Partial<SeoSuggestion>;
  } catch {
    return null;
  }
}

async function generateWithGemini(apiKey: string, model: string, prompt: string): Promise<Partial<SeoSuggestion> | null> {
  try {
    const interaction = await createGeminiInteraction(apiKey, {
      model: normalizeGeminiTextModel(model),
      input: prompt,
      store: false,
      response_format: {
        type: "text",
        mime_type: "application/json",
        schema: {
          type: "object",
          properties: {
            seoTitle: { type: "string" },
            seoDescription: { type: "string" },
            blurb: { type: "string" },
            keywords: { type: "array", items: { type: "string" } },
            googleProductCategory: { type: "string" }
          },
          required: ["seoTitle", "seoDescription", "blurb", "keywords", "googleProductCategory"]
        }
      }
    });
    return parseJsonResponse(extractInteractionText(interaction));
  } catch {
    return null;
  }
}

async function generateWithOpenAi(apiKey: string, model: string, prompt: string): Promise<Partial<SeoSuggestion> | null> {
  const m = model || "gpt-4o-mini";
  const res = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
    body: JSON.stringify({
      model: m,
      response_format: { type: "json_object" },
      messages: [{ role: "user", content: prompt }],
      temperature: 0.4
    })
  });
  if (!res.ok) return null;
  const json = (await res.json()) as { choices?: { message?: { content?: string } }[] };
  return parseJsonResponse(json.choices?.[0]?.message?.content ?? "");
}

async function generateWithAnthropic(apiKey: string, model: string, prompt: string): Promise<Partial<SeoSuggestion> | null> {
  const m = model || "claude-3-5-sonnet-latest";
  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": apiKey,
      "anthropic-version": "2023-06-01"
    },
    body: JSON.stringify({
      model: m,
      max_tokens: 800,
      messages: [{ role: "user", content: prompt }]
    })
  });
  if (!res.ok) return null;
  const json = (await res.json()) as { content?: { text?: string }[] };
  return parseJsonResponse(json.content?.[0]?.text ?? "");
}

export async function POST(request: Request) {
  if (!consumeRateLimit(requestKey(request, "admin-seo-suggest"), 35, 60_000)) {
    return NextResponse.json({ error: "Too many SEO suggest requests. Wait a moment." }, { status: 429 });
  }

  const auth = await verifyCallerAdmin(request);
  if (!auth.ok) return auth.response;
  const token = bearerFrom(request);

  const body = (await request.json().catch(() => null)) as {
    name?: string;
    slug?: string;
    categoryId?: string;
    categoryName?: string;
    seriesName?: string | null;
    surface?: string | null;
    frame?: string | null;
    corners?: string | null;
    magnetic?: boolean;
    doubleSided?: boolean;
    sizes?: string[];
    minPriceInr?: number | null;
    description?: string | null;
    apiKey?: string;
    provider?: AiAgentProvider;
    model?: string;
  } | null;

  const name = String(body?.name ?? "").trim();
  if (!name) {
    return NextResponse.json({ error: "Enter a product name first to generate SEO details." }, { status: 400 });
  }

  const fallback = buildRuleBasedSeoSuggestion({
    name,
    slug: body?.slug,
    categoryId: String(body?.categoryId ?? "white-boards"),
    categoryName: body?.categoryName,
    seriesName: body?.seriesName,
    surface: body?.surface,
    frame: body?.frame,
    magnetic: Boolean(body?.magnetic),
    doubleSided: Boolean(body?.doubleSided),
    sizes: Array.isArray(body?.sizes) ? body.sizes : [],
    minPriceInr: typeof body?.minPriceInr === "number" ? body.minPriceInr : null
  });

  let preferredProvider: AiAgentProvider =
    body?.provider === "gemini" || body?.provider === "openai" || body?.provider === "anthropic" ? body.provider : "auto";
  let modelOverride = typeof body?.model === "string" && body.model.trim() ? body.model.trim() : "";
  let storedDbKey = "";

  if (token && SUPABASE_URL && SUPABASE_ANON_KEY) {
    const client = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: { persistSession: false, autoRefreshToken: false },
      global: { headers: { Authorization: `Bearer ${token}` } }
    });
    const { data } = await client
      .from("admin_ai_settings")
      .select("provider,model,api_key")
      .eq("id", "default")
      .maybeSingle();
    if (data) {
      if (!body?.provider && data.provider) preferredProvider = data.provider as AiAgentProvider;
      if (!modelOverride && data.model) modelOverride = data.model;
      if (data.api_key) storedDbKey = data.api_key;
    }
  }

  const resolved = envKeyFor(preferredProvider, body?.apiKey?.trim() || storedDbKey);
  if (!resolved.key) {
    return NextResponse.json({
      ok: true,
      source: "smart-template",
      suggestion: fallback
    });
  }

  const provider = detectProviderFromKey(resolved.key, resolved.provider);
  const prompt = [
    "You are an ecommerce SEO & Google Merchant Center specialist for Plusmark Display System (Ahmedabad, India — writing boards, chalkboards, notice boards, stands, classroom benches).",
    "Return strictly valid JSON with keys: seoTitle, seoDescription, blurb, keywords, googleProductCategory.",
    "Rules:",
    "- seoTitle: 48-62 chars, high-intent Indian Google Search title ending with '| Plusmark' or '| Plusmark Boards', mention sizes/frame/surface cleanly without ALL CAPS spam.",
    "- seoDescription: 130-158 chars, actionable meta description with key materials, pan-India shipping & GST invoice benefit.",
    "- blurb: crisp 1-line subtitle (under 110 chars) shown below product title.",
    "- keywords: array of 8-12 specific lowercase Indian search keywords buyers search on Google (include size, surface, school/office use cases, India/Ahmedabad).",
    "- googleProductCategory: exact Google Merchant taxonomy path (e.g. 'Office Supplies > Presentation Supplies > Dry-Erase Boards').",
    "",
    `Product: ${name}`,
    `Category: ${body?.categoryName || body?.categoryId || "Boards"}`,
    body?.seriesName ? `Frame Series: ${body.seriesName}` : "",
    body?.surface ? `Surface: ${body.surface}` : "",
    body?.frame ? `Frame: ${body.frame}` : "",
    `Magnetic: ${Boolean(body?.magnetic)}`,
    `Double-Sided: ${Boolean(body?.doubleSided)}`,
    body?.sizes?.length ? `Sizes: ${body.sizes.join(", ")}` : "",
    body?.minPriceInr ? `Starting Price INR: ${body.minPriceInr}` : "",
    body?.description ? `Existing notes: ${String(body.description).slice(0, 400)}` : ""
  ]
    .filter(Boolean)
    .join("\n");

  try {
    const aiOut =
      provider === "gemini"
        ? await generateWithGemini(resolved.key, modelOverride, prompt)
        : provider === "anthropic"
          ? await generateWithAnthropic(resolved.key, modelOverride, prompt)
          : await generateWithOpenAi(resolved.key, modelOverride, prompt);

    if (!aiOut) {
      return NextResponse.json({ ok: true, source: "smart-template", suggestion: fallback });
    }

    return NextResponse.json({
      ok: true,
      source: `ai:${provider}`,
      suggestion: {
        seoTitle: (typeof aiOut.seoTitle === "string" && aiOut.seoTitle.trim()) || fallback.seoTitle,
        seoDescription: (typeof aiOut.seoDescription === "string" && aiOut.seoDescription.trim()) || fallback.seoDescription,
        blurb: (typeof aiOut.blurb === "string" && aiOut.blurb.trim()) || fallback.blurb,
        keywords:
          Array.isArray(aiOut.keywords) && aiOut.keywords.length > 0
            ? Array.from(
                new Set([
                  ...aiOut.keywords.map((k) => String(k).trim().toLowerCase()).filter(Boolean),
                  ...fallback.keywords
                ])
              )
            : fallback.keywords,
        googleProductCategory:
          (typeof aiOut.googleProductCategory === "string" && aiOut.googleProductCategory.trim()) ||
          fallback.googleProductCategory
      }
    });
  } catch {
    return NextResponse.json({ ok: true, source: "smart-template", suggestion: fallback });
  }
}
