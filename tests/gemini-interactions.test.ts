import { afterEach, describe, expect, it, vi } from "vitest";
import {
  GEMINI_API_REVISION,
  GEMINI_DEFAULT_TEXT_MODEL,
  GEMINI_INTERACTIONS_ENDPOINT,
  createGeminiInteraction,
  extractInteractionFunctionCalls,
  extractInteractionImage,
  extractInteractionText,
  normalizeGeminiTextModel
} from "../src/lib/server/gemini-interactions";
import { defaultModelForProvider } from "../src/lib/server/admin-agent/providers";

describe("Gemini 3.5 Flash-Lite & Interactions API", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("defaults Gemini agent model to gemini-3.5-flash-lite and auto-upgrades retired models", () => {
    expect(defaultModelForProvider("gemini")).toBe(GEMINI_DEFAULT_TEXT_MODEL);
    expect(defaultModelForProvider("gemini")).toBe("gemini-3.5-flash-lite");
    expect(normalizeGeminiTextModel("gemini-2.5-flash")).toBe("gemini-3.5-flash-lite");
    expect(normalizeGeminiTextModel("models/gemini-2.5-flash")).toBe("gemini-3.5-flash-lite");
    expect(normalizeGeminiTextModel("models/gemini-3.5-flash-lite")).toBe("gemini-3.5-flash-lite");
    expect(normalizeGeminiTextModel("gemini-3.8-flash")).toBe("gemini-3.8-flash");
  });

  it("sends POST requests to /v1beta/interactions with Api-Revision 2026-05-20", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          id: "int_abc",
          status: "completed",
          steps: [
            {
              type: "model_output",
              content: [{ type: "text", text: "{\"seoTitle\":\"Magnetic Whiteboard | Plusmark\"}" }]
            }
          ]
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      )
    );
    vi.stubGlobal("fetch", fetchMock);

    const res = await createGeminiInteraction("AIzaTestKey123", {
      model: "gemini-3.5-flash-lite",
      input: "Optimize SEO"
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe(GEMINI_INTERACTIONS_ENDPOINT);
    expect((init.headers as Record<string, string>)["x-goog-api-key"]).toBe("AIzaTestKey123");
    expect((init.headers as Record<string, string>)["Api-Revision"]).toBe(GEMINI_API_REVISION);
    expect(extractInteractionText(res)).toContain("Magnetic Whiteboard");
  });

  it("extracts function_call steps and generated image content cleanly", () => {
    const toolTurn = extractInteractionFunctionCalls({
      id: "int_1",
      status: "requires_action",
      steps: [
        { type: "thought", signature: "sig" },
        { type: "function_call", id: "fc_1", name: "get_product", arguments: { productRef: "whiteboard-4x6" } }
      ]
    });
    expect(toolTurn).toEqual([
      { id: "fc_1", name: "get_product", arguments: { productRef: "whiteboard-4x6" } }
    ]);

    const img = extractInteractionImage({
      id: "int_img",
      status: "completed",
      steps: [
        {
          type: "model_output",
          content: [{ type: "image", mime_type: "image/png", data: "aGVsbG8=" }]
        }
      ]
    });
    expect(img).toEqual({ mimeType: "image/png", data: "aGVsbG8=" });
  });
});
