export const GEMINI_INTERACTIONS_ENDPOINT = "https://generativelanguage.googleapis.com/v1beta/interactions";
export const GEMINI_API_REVISION = "2026-05-20";
export const GEMINI_DEFAULT_TEXT_MODEL = "gemini-3.5-flash-lite";
export const GEMINI_DEFAULT_IMAGE_MODEL = "gemini-3.1-flash-lite-image";

const DEPRECATED_GEMINI_TEXT_MODELS = new Set([
  "gemini-2.5-flash",
  "gemini-2.5-flash-preview",
  "gemini-2.5-flash-preview-09-2025",
  "gemini-2.0-flash",
  "gemini-2.0-flash-lite",
  "gemini-1.5-flash",
  "gemini-1.5-pro"
]);

/**
 * Normalizes a Gemini model identifier for the Interactions API:
 * - defaults to `gemini-3.5-flash-lite`
 * - strips an optional `models/` resource prefix
 * - automatically upgrades retired `gemini-2.5-flash` and older Flash aliases
 */
export function normalizeGeminiTextModel(override?: string | null): string {
  let clean = (override ?? "").trim();
  if (clean.startsWith("models/")) {
    clean = clean.slice("models/".length).trim();
  }
  if (!clean) return GEMINI_DEFAULT_TEXT_MODEL;
  const lower = clean.toLowerCase();
  if (DEPRECATED_GEMINI_TEXT_MODELS.has(lower)) {
    return GEMINI_DEFAULT_TEXT_MODEL;
  }
  if (lower === "gemini-2.5-pro") {
    return "gemini-3.8-flash";
  }
  return clean;
}

export interface InteractionContentBlock {
  type: string;
  text?: string;
  data?: string;
  mime_type?: string;
  uri?: string;
  [k: string]: unknown;
}

export interface InteractionStep {
  type: string;
  status?: string;
  id?: string;
  name?: string;
  arguments?: Record<string, unknown>;
  call_id?: string;
  content?: string | InteractionContentBlock[];
  text?: string;
  data?: string;
  mime_type?: string;
  result?: unknown;
  [k: string]: unknown;
}

export interface InteractionResource {
  id?: string;
  status?: string;
  model?: string;
  steps?: InteractionStep[];
  outputs?: InteractionStep[];
  error?: { message?: string };
}

export interface InteractionFunctionCall {
  id: string;
  name: string;
  arguments: Record<string, unknown>;
}

/**
 * Sends a request to the Gemini Interactions API (`POST /v1beta/interactions`)
 * pinned to `Api-Revision: 2026-05-20`.
 */
export async function createGeminiInteraction(
  apiKey: string,
  payload: Record<string, unknown>,
  timeoutMs = 45_000
): Promise<InteractionResource> {
  const res = await fetch(GEMINI_INTERACTIONS_ENDPOINT, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-goog-api-key": apiKey,
      "Api-Revision": GEMINI_API_REVISION
    },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(timeoutMs)
  });

  const json = (await res.json().catch(() => ({}))) as InteractionResource & {
    error?: { message?: string };
  };

  if (!res.ok) {
    throw new Error(json.error?.message || `Gemini Interactions API returned HTTP ${res.status}.`);
  }

  return json;
}

/**
 * Extracts generated text across `model_output` steps (with legacy `outputs` fallback).
 */
export function extractInteractionText(interaction: InteractionResource): string {
  const stepTexts: string[] = [];
  for (const step of interaction.steps ?? []) {
    if (step.type !== "model_output") continue;
    if (typeof step.content === "string" && step.content.trim()) {
      stepTexts.push(step.content);
    } else if (Array.isArray(step.content)) {
      for (const block of step.content) {
        if (block?.type === "text" && typeof block.text === "string" && block.text) {
          stepTexts.push(block.text);
        }
      }
    }
  }
  if (stepTexts.length > 0) return stepTexts.join("\n\n");

  const outputTexts: string[] = [];
  for (const out of interaction.outputs ?? []) {
    if (out.type === "text" && typeof out.text === "string" && out.text) {
      outputTexts.push(out.text);
    }
  }
  return outputTexts.join("\n\n");
}

/**
 * Extracts `function_call` steps requested by the model for execution.
 */
export function extractInteractionFunctionCalls(interaction: InteractionResource): InteractionFunctionCall[] {
  const calls: InteractionFunctionCall[] = [];
  for (const step of interaction.steps ?? []) {
    if (step.type === "function_call" && typeof step.name === "string" && step.name) {
      calls.push({
        id: step.id || step.call_id || `fc_${calls.length + 1}`,
        name: step.name,
        arguments: (step.arguments && typeof step.arguments === "object" ? step.arguments : {}) as Record<string, unknown>
      });
    }
  }
  if (calls.length > 0) return calls;

  for (const out of interaction.outputs ?? []) {
    if (out.type === "function_call" && typeof out.name === "string" && out.name) {
      calls.push({
        id: out.id || out.call_id || `fc_${calls.length + 1}`,
        name: out.name,
        arguments: (out.arguments && typeof out.arguments === "object" ? out.arguments : {}) as Record<string, unknown>
      });
    }
  }
  return calls;
}

/**
 * Extracts a generated base64 image block from `model_output` steps (with `outputs` fallback).
 */
export function extractInteractionImage(
  interaction: InteractionResource
): { data: string; mimeType: string } | null {
  for (const step of interaction.steps ?? []) {
    if (step.type !== "model_output" || !Array.isArray(step.content)) continue;
    for (const block of step.content) {
      if (block?.type === "image" && typeof block.data === "string" && block.data) {
        return {
          data: block.data,
          mimeType: typeof block.mime_type === "string" && block.mime_type ? block.mime_type : "image/png"
        };
      }
    }
  }
  for (const out of interaction.outputs ?? []) {
    if (out.type === "image" && typeof out.data === "string" && out.data) {
      return {
        data: out.data,
        mimeType: typeof out.mime_type === "string" && out.mime_type ? out.mime_type : "image/png"
      };
    }
  }
  return null;
}
