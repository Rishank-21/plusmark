import {
  executeAdminTool,
  type AgentCallerContext,
  type AgentToolLink,
  type PendingConfirmation
} from "@/lib/server/admin-agent/tools-exec";
import { ADMIN_AGENT_TOOLS, type AgentPropertySchema } from "@/lib/server/admin-agent/tools-schema";
import {
  createGeminiInteraction,
  extractInteractionFunctionCalls,
  extractInteractionText,
  normalizeGeminiTextModel,
  type InteractionStep
} from "@/lib/server/gemini-interactions";

export type AiAgentProvider = "auto" | "gemini" | "openai" | "anthropic";

export interface AgentChatMessage {
  role: "user" | "assistant";
  content: string;
}

export interface AgentActionLog {
  tool: string;
  ok: boolean;
  summary: string;
  mutated?: boolean;
  mutatedSlug?: string;
}

export interface AgentRunResult {
  reply: string;
  provider: "gemini" | "openai" | "anthropic";
  model: string;
  actions: AgentActionLog[];
  mutated: boolean;
  mutatedSlugs: string[];
  links: AgentToolLink[];
  tables: { title: string; rows: Record<string, unknown>[] }[];
  pendingConfirmations: PendingConfirmation[];
}

const MAX_TOOL_STEPS = 12;

export function detectProviderFromKey(apiKey: string, preferred: AiAgentProvider = "auto"): "gemini" | "openai" | "anthropic" {
  if (preferred === "gemini" || preferred === "openai" || preferred === "anthropic") return preferred;
  const k = apiKey.trim();
  if (k.startsWith("AIza")) return "gemini";
  if (k.startsWith("sk-ant-")) return "anthropic";
  return "openai";
}

export function defaultModelForProvider(provider: "gemini" | "openai" | "anthropic", override?: string | null): string {
  if (provider === "gemini") return normalizeGeminiTextModel(override);
  const clean = override?.trim();
  if (clean) return clean;
  if (provider === "anthropic") return "claude-sonnet-4-20250514";
  return "gpt-4o-mini";
}

function buildSystemPrompt(pageContext?: { pathname?: string; productSlug?: string | null; orderId?: string | null }): string {
  const todayIst = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
  const ctxLines: string[] = [
    `Current date (IST): ${todayIst}.`,
    pageContext?.pathname ? `Active admin route: ${pageContext.pathname}.` : "",
    pageContext?.productSlug ? `Currently open product slug in studio: "${pageContext.productSlug}".` : "",
    pageContext?.orderId ? `Currently open order ID: "${pageContext.orderId}".` : ""
  ].filter(Boolean);

  return [
    "You are Plusmark Admin Copilot — an autonomous operations & merchandising agent inside Plusmark India's Admin Panel.",
    "You have live database, catalogue, comparison, storefront navigation, order, inventory, customer, coupon, review, and report tools.",
    "Rules:",
    "1. Language: Match the user's language (English or Hinglish/Hindi) naturally and keep responses crisp and structured.",
    "2. Never invent SKUs, slugs, IDs, prices, GST figures, or counts. Read live records with tools first when needed.",
    "3. When setting Similar Products ('compare', max 3 on PDP comparison table), More Like This ('also_bought', recommended strip), or Frequently Bought Together ('bought_together', checklist bundle), inspect the target product + candidate catalogue items first if refs were not explicitly specified, pick relevant peers, and call set_product_relations.",
    "4. When setting Comparison Attributes, use set_comparison_attributes (bestFor, usageLevel, lockable, customAttributes, surface/frame/corners/magnetic/double_sided) so they appear immediately in the storefront Compare table.",
    "5. When creating or editing a product, use get_product + list_store_setup (if needed for category/series conventions) and fill/suggest complete SEO details (seo_title, seo_description, focus keywords, google_product_category via optimize_product_seo or upsert_product_details) alongside blurb, description, specs, surface/frame/corners/HSN/GST/comparison attributes.",
    "6. When asked to audit SEO or Google Merchant feed readiness, run audit_catalog_seo and optimize_product_seo.",
    "7. When any tool returns requiresConfirmation, do NOT pretend it executed — explain clearly what awaits confirmation and let the admin click Approve.",
    "8. CRITICAL HONESTY RULE: Never reply saying you updated, applied, edited, added, or saved any product field, spec, variant, SEO, comparison attribute, or relation unless you actually invoked the write tool (`upsert_product_details`, `set_product_relations`, `set_comparison_attributes`, `optimize_product_seo`, `bulk_product_action`) in THIS turn and received `ok: true`. When `Active admin route` is editing a product (`Currently open product slug in studio`), apply requested changes directly to that product via the appropriate write tool.",
    "9. Response formatting: Write clean Markdown with short sections or lists. Put each bullet (`- `) or numbered item (`1. `, `2. `) on its own line, keep language natural (English or Hinglish), and summarize only the exact verified changes.",
    ...ctxLines
  ].join("\n");
}

function sanitizeJsonSchema(schema: AgentPropertySchema): Record<string, unknown> {
  const out: Record<string, unknown> = { type: schema.type.toLowerCase() };
  if (schema.description) out.description = schema.description;
  if (schema.enum) out.enum = schema.enum;
  if (schema.items) out.items = sanitizeJsonSchema(schema.items);
  if (schema.properties) {
    const props: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(schema.properties)) {
      props[k] = sanitizeJsonSchema(v);
    }
    out.properties = props;
  }
  if (schema.required) out.required = schema.required;
  return out;
}

class ToolCollector {
  actions: AgentActionLog[] = [];
  mutated = false;
  mutatedSlugs = new Set<string>();
  links = new Map<string, AgentToolLink>();
  tables: { title: string; rows: Record<string, unknown>[]; lookupOnly?: boolean }[] = [];
  pendingConfirmations: PendingConfirmation[] = [];

  async run(name: string, args: Record<string, unknown>, ctx: AgentCallerContext): Promise<Record<string, unknown>> {
    const res = await executeAdminTool(name, args, ctx);
    this.actions.push({
      tool: name,
      ok: res.ok,
      summary: res.summary,
      mutated: res.mutated,
      mutatedSlug: res.mutatedSlug
    });
    if (res.mutated) this.mutated = true;
    if (res.mutatedSlug) this.mutatedSlugs.add(res.mutatedSlug);
    for (const s of res.mutatedSlugs ?? []) this.mutatedSlugs.add(s);
    for (const l of res.links ?? []) {
      this.links.set(l.href, l);
    }
    if (res.tableRows && res.tableRows.length > 0) {
      const isLookup = name === "list_products" || name === "list_orders";
      this.tables.push({ title: res.tableTitle || name, rows: res.tableRows, lookupOnly: isLookup });
    }
    if (res.requiresConfirmation) {
      this.pendingConfirmations.push(res.requiresConfirmation);
    }
    // Trim huge table rows passed back into LLM context to avoid blowing token budgets while keeping full rows in UI response
    const llmPayload: Record<string, unknown> = {
      ok: res.ok,
      summary: res.summary
    };
    if (res.requiresConfirmation) llmPayload.requiresConfirmation = res.requiresConfirmation;
    if (res.tableRows && res.tableRows.length > 40) {
      llmPayload.data = {
        note: `Showing first 40 of ${res.tableRows.length} rows in model context; full table & CSV are attached in UI.`,
        rows: res.tableRows.slice(0, 40)
      };
    } else if (res.data !== undefined) {
      llmPayload.data = res.data;
    }
    return llmPayload;
  }

  finish(provider: "gemini" | "openai" | "anthropic", model: string, reply: string): AgentRunResult {
    // When a turn actually modified records, omit intermediate lookup tables (`list_products` / `list_orders`)
    // so chat shows the confirmed changes cleanly instead of dumping raw UUID candidate tables.
    const finalTables = (this.mutated ? this.tables.filter((t) => !t.lookupOnly) : this.tables).map(({ title, rows }) => ({
      title,
      rows
    }));
    return {
      reply: reply.trim() || this.actions.map((a) => `${a.ok ? "✓" : "✕"} ${a.summary}`).join("\n") || "Done.",
      provider,
      model,
      actions: this.actions,
      mutated: this.mutated,
      mutatedSlugs: [...this.mutatedSlugs],
      links: [...this.links.values()],
      tables: finalTables,
      pendingConfirmations: this.pendingConfirmations
    };
  }
}

async function runGeminiAgent(
  apiKey: string,
  model: string,
  systemPrompt: string,
  history: AgentChatMessage[],
  ctx: AgentCallerContext,
  collector: ToolCollector
): Promise<AgentRunResult> {
  const normalizedModel = normalizeGeminiTextModel(model);
  const tools = ADMIN_AGENT_TOOLS.map((t) => ({
    type: "function",
    name: t.name,
    description: t.description,
    parameters: sanitizeJsonSchema(t.parameters as AgentPropertySchema)
  }));

  const initialSteps: InteractionStep[] = history.map((m) => ({
    type: m.role === "assistant" ? "model_output" : "user_input",
    content: [{ type: "text", text: m.content }]
  }));

  let previousInteractionId: string | undefined;
  let statelessHistory: InteractionStep[] = [...initialSteps];
  let nextInput: InteractionStep[] = initialSteps;
  let finalText = "";

  const supportsThinkingLevel = /^gemini-(?:3|4)/i.test(normalizedModel);

  for (let step = 0; step < MAX_TOOL_STEPS; step += 1) {
    const interaction = await createGeminiInteraction(apiKey, {
      model: normalizedModel,
      system_instruction: systemPrompt,
      tools,
      input: nextInput,
      ...(supportsThinkingLevel ? { generation_config: { thinking_level: "low" } } : {}),
      ...(previousInteractionId ? { previous_interaction_id: previousInteractionId } : {})
    });

    if (interaction.id) {
      previousInteractionId = interaction.id;
    } else if (Array.isArray(interaction.steps) && interaction.steps.length > 0) {
      statelessHistory = [...statelessHistory, ...interaction.steps];
    }

    const replyText = extractInteractionText(interaction);
    if (replyText) finalText = replyText;

    const calls = extractInteractionFunctionCalls(interaction);
    if (calls.length === 0) break;

    const resultSteps: InteractionStep[] = [];
    for (const fc of calls) {
      const outcome = await collector.run(fc.name, fc.arguments, ctx);
      resultSteps.push({
        type: "function_result",
        call_id: fc.id,
        name: fc.name,
        result: [{ type: "text", text: JSON.stringify(outcome) }]
      });
    }

    if (previousInteractionId) {
      nextInput = resultSteps;
    } else {
      statelessHistory = [...statelessHistory, ...resultSteps];
      nextInput = statelessHistory;
    }
  }

  return collector.finish("gemini", normalizedModel, finalText);
}

async function runOpenAiAgent(
  apiKey: string,
  model: string,
  systemPrompt: string,
  history: AgentChatMessage[],
  ctx: AgentCallerContext,
  collector: ToolCollector
): Promise<AgentRunResult> {
  const messages: Record<string, unknown>[] = [
    { role: "system", content: systemPrompt },
    ...history.map((m) => ({ role: m.role, content: m.content }))
  ];
  const tools = ADMIN_AGENT_TOOLS.map((t) => ({
    type: "function",
    function: {
      name: t.name,
      description: t.description,
      parameters: t.parameters
    }
  }));

  let finalText = "";

  for (let step = 0; step < MAX_TOOL_STEPS; step += 1) {
    const res = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`
      },
      body: JSON.stringify({
        model,
        messages,
        tools,
        tool_choice: "auto",
        temperature: 0.2
      }),
      signal: AbortSignal.timeout(45_000)
    });

    const json = (await res.json().catch(() => ({}))) as {
      error?: { message?: string };
      choices?: Array<{
        message?: {
          role?: string;
          content?: string | null;
          tool_calls?: Array<{
            id: string;
            type: "function";
            function: { name: string; arguments: string };
          }>;
        };
      }>;
    };

    if (!res.ok) {
      throw new Error(json.error?.message || `OpenAI API returned HTTP ${res.status}.`);
    }

    const msg = json.choices?.[0]?.message;
    if (!msg) break;
    if (msg.content) finalText = msg.content;
    messages.push(msg as unknown as Record<string, unknown>);

    const toolCalls = msg.tool_calls ?? [];
    if (toolCalls.length === 0) break;

    for (const call of toolCalls) {
      let parsedArgs: Record<string, unknown> = {};
      try {
        parsedArgs = call.function.arguments ? (JSON.parse(call.function.arguments) as Record<string, unknown>) : {};
      } catch {
        parsedArgs = {};
      }
      const outcome = await collector.run(call.function.name, parsedArgs, ctx);
      messages.push({
        role: "tool",
        tool_call_id: call.id,
        content: JSON.stringify(outcome)
      });
    }
  }

  return collector.finish("openai", model, finalText);
}

async function runAnthropicAgent(
  apiKey: string,
  model: string,
  systemPrompt: string,
  history: AgentChatMessage[],
  ctx: AgentCallerContext,
  collector: ToolCollector
): Promise<AgentRunResult> {
  const messages: Record<string, unknown>[] = history.map((m) => ({
    role: m.role,
    content: m.content
  }));
  const tools = ADMIN_AGENT_TOOLS.map((t) => ({
    name: t.name,
    description: t.description,
    input_schema: t.parameters
  }));

  let finalText = "";

  for (let step = 0; step < MAX_TOOL_STEPS; step += 1) {
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": apiKey,
        "anthropic-version": "2023-06-01"
      },
      body: JSON.stringify({
        model,
        max_tokens: 4096,
        system: systemPrompt,
        messages,
        tools
      }),
      signal: AbortSignal.timeout(45_000)
    });

    const json = (await res.json().catch(() => ({}))) as {
      error?: { message?: string };
      content?: Array<{ type: string; text?: string; id?: string; name?: string; input?: Record<string, unknown> }>;
    };

    if (!res.ok) {
      throw new Error(json.error?.message || `Anthropic API returned HTTP ${res.status}.`);
    }

    const blocks = json.content ?? [];
    messages.push({ role: "assistant", content: blocks });

    const textParts = blocks.filter((b) => b.type === "text" && b.text).map((b) => b.text!);
    if (textParts.length > 0) finalText = textParts.join("\n\n");

    const uses = blocks.filter((b) => b.type === "tool_use" && b.id && b.name);
    if (uses.length === 0) break;

    const toolResults: Record<string, unknown>[] = [];
    for (const block of uses) {
      const outcome = await collector.run(block.name!, block.input ?? {}, ctx);
      toolResults.push({
        type: "tool_result",
        tool_use_id: block.id,
        content: JSON.stringify(outcome)
      });
    }
    messages.push({ role: "user", content: toolResults });
  }

  return collector.finish("anthropic", model, finalText);
}

export async function runAdminAiAgent(params: {
  provider: AiAgentProvider;
  model?: string | null;
  apiKey: string;
  messages: AgentChatMessage[];
  caller: AgentCallerContext;
  pageContext?: { pathname?: string; productSlug?: string | null; orderId?: string | null };
}): Promise<AgentRunResult> {
  const provider = detectProviderFromKey(params.apiKey, params.provider);
  const model = defaultModelForProvider(provider, params.model);
  const systemPrompt = buildSystemPrompt(params.pageContext);
  const collector = new ToolCollector();

  if (provider === "gemini") {
    return runGeminiAgent(params.apiKey, model, systemPrompt, params.messages, params.caller, collector);
  }
  if (provider === "anthropic") {
    return runAnthropicAgent(params.apiKey, model, systemPrompt, params.messages, params.caller, collector);
  }
  return runOpenAiAgent(params.apiKey, model, systemPrompt, params.messages, params.caller, collector);
}
