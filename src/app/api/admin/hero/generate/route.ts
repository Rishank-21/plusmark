import { NextResponse } from "next/server";
import { verifyCallerAdmin } from "@/lib/server/admin-auth";
import { consumeRateLimit, requestKey } from "@/lib/server/rate-limit";
import {
  GEMINI_DEFAULT_IMAGE_MODEL,
  createGeminiInteraction,
  extractInteractionImage
} from "@/lib/server/gemini-interactions";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

type ProviderChoice = "auto" | "gemini" | "openai";

interface Body {
  prompt?: string;
  width?: number;
  height?: number;
  openAiSize?: "1536x1024" | "1024x1024" | "1024x1536";
  geminiAspect?: "16:9" | "4:3" | "3:4" | "1:1";
  provider?: ProviderChoice;
  apiKey?: string;
}

async function generateWithGemini(prompt: string, aspectRatio: string, apiKey: string) {
  // Primary path: Gemini 3.1 Flash Lite Image (Nano Banana 2 Lite) via the Interactions API.
  const interaction = await createGeminiInteraction(
    apiKey,
    {
      model: GEMINI_DEFAULT_IMAGE_MODEL,
      input: [{ type: "text", text: `${prompt} (Composition aspect ratio ${aspectRatio})` }],
      response_format: {
        type: "image",
        mime_type: "image/png",
        aspect_ratio: aspectRatio
      },
      store: false
    },
    60_000
  );

  const img = extractInteractionImage(interaction);
  if (!img?.data) {
    throw new Error("Gemini did not return an image payload.");
  }
  return { base64: img.data, mimeType: img.mimeType, model: GEMINI_DEFAULT_IMAGE_MODEL };
}

async function generateWithOpenAi(prompt: string, size: string, apiKey: string) {
  const res = await fetch("https://api.openai.com/v1/images/generations", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`
    },
    body: JSON.stringify({
      model: "gpt-image-1",
      prompt,
      size,
      n: 1
    }),
    signal: AbortSignal.timeout(60_000)
  });

  const json = (await res.json().catch(() => ({}))) as {
    error?: { message?: string };
    data?: { b64_json?: string; url?: string }[];
  };

  if (!res.ok) {
    throw new Error(json.error?.message || `OpenAI image API returned HTTP ${res.status}.`);
  }
  const first = json.data?.[0];
  if (first?.b64_json) {
    return { base64: first.b64_json, mimeType: "image/png", model: "gpt-image-1" };
  }
  if (first?.url) {
    const imgRes = await fetch(first.url, { signal: AbortSignal.timeout(20_000) });
    if (!imgRes.ok) throw new Error("Could not download generated image URL.");
    const buf = Buffer.from(await imgRes.arrayBuffer());
    return { base64: buf.toString("base64"), mimeType: imgRes.headers.get("content-type") || "image/png", model: "gpt-image-1" };
  }
  throw new Error("OpenAI did not return an image.");
}

export async function POST(request: Request) {
  if (!consumeRateLimit(requestKey(request, "hero-ai-generate"), 15, 60_000)) {
    return NextResponse.json({ error: "Too many generation requests. Wait a minute and try again." }, { status: 429 });
  }

  const auth = await verifyCallerAdmin(request);
  if (!auth.ok) return auth.response;

  const body = (await request.json().catch(() => null)) as Body | null;
  const prompt = body?.prompt?.trim() ?? "";
  if (prompt.length < 5 || prompt.length > 1200) {
    return NextResponse.json({ error: "Write a prompt between 5 and 1200 characters." }, { status: 400 });
  }

  const width = Math.max(320, Math.min(2400, Math.round(Number(body?.width) || 1600)));
  const height = Math.max(320, Math.min(2400, Math.round(Number(body?.height) || 700)));
  const openAiSize = body?.openAiSize ?? (width === height ? "1024x1024" : width > height ? "1536x1024" : "1024x1536");
  const geminiAspect = body?.geminiAspect ?? (width === height ? "1:1" : width > height ? "16:9" : "3:4");

  const provider: ProviderChoice = body?.provider === "gemini" || body?.provider === "openai" ? body.provider : "auto";
  const inlineKey = body?.apiKey?.trim() || "";
  const geminiKey =
    (provider === "gemini" ? inlineKey : "") ||
    process.env.GEMINI_API_KEY?.trim() ||
    process.env.GOOGLE_API_KEY?.trim() ||
    (provider === "auto" && inlineKey && inlineKey.startsWith("AIza") ? inlineKey : "");
  const openAiKey =
    (provider === "openai" ? inlineKey : "") ||
    process.env.OPENAI_API_KEY?.trim() ||
    (provider === "auto" && inlineKey && !inlineKey.startsWith("AIza") ? inlineKey : "");

  if ((provider === "gemini" && !geminiKey) || (provider === "openai" && !openAiKey) || (!geminiKey && !openAiKey)) {
    return NextResponse.json(
      {
        code: "AI_NOT_CONFIGURED",
        error:
          "No AI image API key configured on the server. Add GEMINI_API_KEY or OPENAI_API_KEY to .env.local (or paste your key in the generator box for testing)."
      },
      { status: 503 }
    );
  }

  try {
    const useGemini = provider === "gemini" || (provider === "auto" && Boolean(geminiKey));
    const result = useGemini
      ? await generateWithGemini(prompt, geminiAspect, geminiKey)
      : await generateWithOpenAi(prompt, openAiSize, openAiKey);

    return NextResponse.json(
      {
        ...result,
        targetWidth: width,
        targetHeight: height
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Image generation failed." },
      { status: 502 }
    );
  }
}
