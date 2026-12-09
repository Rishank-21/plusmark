"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  ChevronDown,
  Download,
  KeyRound,
  Send,
  Sparkles,
  Trash2,
  X,
  XCircle
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import { db, downloadText, revalidateStorefront, toCsv } from "@/lib/backend/admin";
import { classNames } from "@/lib/format";
import { parseCopilotBlocks, parseInlineTokens } from "@/lib/format-copilot";
import { useToast } from "@/state/toast";

type AiProviderChoice = "auto" | "gemini" | "openai" | "anthropic";

interface ActionLog {
  tool: string;
  ok: boolean;
  summary: string;
  mutated?: boolean;
  mutatedSlug?: string;
}

interface PendingConfirm {
  toolName: string;
  args: Record<string, unknown>;
  summary: string;
}

interface ReportTable {
  title: string;
  rows: Record<string, unknown>[];
}

interface ChatEntry {
  id: string;
  role: "user" | "assistant";
  content: string;
  provider?: string;
  model?: string;
  mutated?: boolean;
  actions?: ActionLog[];
  links?: { label: string; href: string }[];
  tables?: ReportTable[];
  pendingConfirmations?: PendingConfirm[];
  error?: boolean;
}

function InlineFormattedRuns({
  text,
  onNavigate
}: {
  text: string;
  onNavigate?: () => void;
}) {
  const tokens = parseInlineTokens(text);
  return (
    <>
      {tokens.map((tok, i) => {
        if (tok.type === "bold") {
          return (
            <strong key={i} className="font-semibold text-ink">
              {tok.text}
            </strong>
          );
        }
        if (tok.type === "italic") {
          return (
            <em key={i} className="italic">
              {tok.text}
            </em>
          );
        }
        if (tok.type === "code") {
          return (
            <code
              key={i}
              className="rounded-md bg-subtle/80 px-1.5 py-0.5 font-mono text-[0.8em] text-ink"
            >
              {tok.text}
            </code>
          );
        }
        if (tok.type === "link" && tok.href) {
          const isInternal = tok.href.startsWith("/");
          if (isInternal) {
            return (
              <Link
                key={i}
                href={tok.href}
                onClick={onNavigate}
                className="font-medium text-ink underline decoration-line-strong underline-offset-2 hover:text-primary"
              >
                {tok.text}
              </Link>
            );
          }
          return (
            <a
              key={i}
              href={tok.href}
              target="_blank"
              rel="noopener noreferrer"
              className="font-medium text-ink underline decoration-line-strong underline-offset-2 hover:text-primary"
            >
              {tok.text}
            </a>
          );
        }
        return <span key={i}>{tok.text}</span>;
      })}
    </>
  );
}

function CopilotFormattedContent({
  content,
  onNavigate
}: {
  content: string;
  onNavigate?: () => void;
}) {
  const blocks = parseCopilotBlocks(content);
  if (blocks.length === 0) {
    return <p className="text-body-sm leading-relaxed">{content}</p>;
  }

  return (
    <div className="flex flex-col gap-2 text-body-sm leading-relaxed text-ink">
      {blocks.map((block, idx) => {
        if (block.type === "heading") {
          return (
            <h4
              key={idx}
              className={classNames(
                "font-semibold text-ink",
                block.level === 2 ? "mt-1 text-[0.95rem]" : "text-body-sm"
              )}
            >
              <InlineFormattedRuns text={block.text} onNavigate={onNavigate} />
            </h4>
          );
        }
        if (block.type === "ol") {
          return (
            <ol key={idx} className="flex list-decimal flex-col gap-1.5 pl-5">
              {block.items.map((item, j) => (
                <li key={j} className="pl-0.5 leading-snug">
                  <InlineFormattedRuns text={item} onNavigate={onNavigate} />
                </li>
              ))}
            </ol>
          );
        }
        if (block.type === "ul") {
          return (
            <ul key={idx} className="flex list-disc flex-col gap-1.5 pl-5">
              {block.items.map((item, j) => (
                <li key={j} className="pl-0.5 leading-snug">
                  <InlineFormattedRuns text={item} onNavigate={onNavigate} />
                </li>
              ))}
            </ul>
          );
        }
        if (block.type === "code") {
          return (
            <pre
              key={idx}
              className="overflow-x-auto rounded-xl bg-subtle/75 p-3 font-mono text-[0.75rem] leading-relaxed text-ink"
            >
              <code>{block.text}</code>
            </pre>
          );
        }
        return (
          <p key={idx} className="leading-relaxed">
            <InlineFormattedRuns text={block.text} onNavigate={onNavigate} />
          </p>
        );
      })}
    </div>
  );
}

interface ConfigStatus {
  configured: boolean;
  source: "db" | "env" | "none";
  tableAvailable?: boolean;
  provider: AiProviderChoice;
  resolvedProvider: string | null;
  model: string | null;
  maskedKey: string | null;
}

const LOCAL_KEY_STORAGE = "plusmark.admin.ai.config.v1";

function loadLocalConfig(): { apiKey: string; provider: AiProviderChoice; model: string } {
  if (typeof window === "undefined") return { apiKey: "", provider: "auto", model: "" };
  try {
    const raw = window.localStorage.getItem(LOCAL_KEY_STORAGE);
    if (!raw) return { apiKey: "", provider: "auto", model: "" };
    const parsed = JSON.parse(raw) as { apiKey?: string; provider?: AiProviderChoice; model?: string };
    return {
      apiKey: typeof parsed.apiKey === "string" ? parsed.apiKey : "",
      provider:
        parsed.provider === "gemini" || parsed.provider === "openai" || parsed.provider === "anthropic"
          ? parsed.provider
          : "auto",
      model: typeof parsed.model === "string" ? parsed.model : ""
    };
  } catch {
    return { apiKey: "", provider: "auto", model: "" };
  }
}

function saveLocalConfig(cfg: { apiKey: string; provider: AiProviderChoice; model: string }): void {
  if (typeof window === "undefined") return;
  try {
    if (!cfg.apiKey && cfg.provider === "auto" && !cfg.model) {
      window.localStorage.removeItem(LOCAL_KEY_STORAGE);
    } else {
      window.localStorage.setItem(LOCAL_KEY_STORAGE, JSON.stringify(cfg));
    }
  } catch {
    // Ignore storage quota restrictions
  }
}

async function authHeaders(): Promise<Record<string, string>> {
  const { data } = await db().auth.getSession();
  const token = data.session?.access_token ?? "";
  return {
    "Content-Type": "application/json",
    ...(token ? { Authorization: `Bearer ${token}` } : {})
  };
}

function maskLocal(key: string): string {
  const k = key.trim();
  if (!k) return "";
  if (k.length <= 8) return "••••••••";
  return `${k.slice(0, 4)}••••••${k.slice(-4)}`;
}

export function AdminAiCopilot({
  variant = "page",
  onClose
}: {
  variant?: "page" | "drawer";
  onClose?: () => void;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const toast = useToast();
  const scrollRef = useRef<HTMLDivElement>(null);

  const pageContext = useMemo(() => {
    const productMatch = pathname.match(/^\/admin\/products\/([^/]+)\/edit$/);
    const orderMatch = pathname.match(/^\/admin\/orders\/([^/]+)$/);
    return {
      pathname,
      productSlug: productMatch ? decodeURIComponent(productMatch[1]) : null,
      orderId: orderMatch ? decodeURIComponent(orderMatch[1]) : null
    };
  }, [pathname]);

  const [messages, setMessages] = useState<ChatEntry[]>([]);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);

  const [configOpen, setConfigOpen] = useState(false);
  const [config, setConfig] = useState<ConfigStatus | null>(null);
  const [localCfg, setLocalCfg] = useState<{ apiKey: string; provider: AiProviderChoice; model: string }>({
    apiKey: "",
    provider: "auto",
    model: ""
  });
  const [keyInput, setKeyInput] = useState("");
  const [providerInput, setProviderInput] = useState<AiProviderChoice>("auto");
  const [modelInput, setModelInput] = useState("");
  const [savingKey, setSavingKey] = useState(false);
  const [expandedSteps, setExpandedSteps] = useState<Record<string, boolean>>({});
  const [expandedTables, setExpandedTables] = useState<Record<string, boolean>>({});

  const loadConfig = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/agent/config", { headers: await authHeaders() });
      const data = (await res.json().catch(() => null)) as ConfigStatus | null;
      if (res.ok && data) {
        setConfig(data);
        if (data.provider && data.provider !== "auto") setProviderInput(data.provider);
        if (data.model) setModelInput(data.model);
      }
    } catch {
      // Offline or unauthenticated
    }
  }, []);

  useEffect(() => {
    const saved = loadLocalConfig();
    setLocalCfg(saved);
    if (saved.provider !== "auto") setProviderInput(saved.provider);
    if (saved.model) setModelInput(saved.model);
    void loadConfig();
  }, [loadConfig]);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, busy]);

  const hasKeyReady = Boolean(config?.configured || localCfg.apiKey.trim());
  const activeKeyBadge = config?.maskedKey
    ? `${config.resolvedProvider ?? "AI"} · ${config.maskedKey}`
    : localCfg.apiKey.trim()
      ? `Saved key · ${maskLocal(localCfg.apiKey)}`
      : config?.source === "env"
        ? `Server ${config.resolvedProvider ?? "AI"} key`
        : "Add API key";

  const quickPrompts = useMemo(() => {
    if (pageContext.productSlug) {
      return [
        `Product "${pageContext.productSlug}" ki SEO title, meta description, search keywords aur Google Merchant category optimize karo`,
        `Product "${pageContext.productSlug}" ki missing basic details, description aur specs cleanly fill karo`,
        `Product "${pageContext.productSlug}" ke top 3 Similar Products aur 4 More Like This items auto-pick karke set karo`,
        `Product "${pageContext.productSlug}" ke comparison attributes (Best for, Usage level, aur custom rows) set karo`
      ];
    }
    return [
      "Audit catalog SEO & Google Merchant readiness scores across products",
      "Pichhle 30 din ki sales, top products aur GST summary dikhao",
      "Jis products ki basic details ya specs adhoori hain unhe find karke list karo",
      "Sabhi active white boards me similar products aur comparison attributes fill karo"
    ];
  }, [pageContext.productSlug]);

  const saveKeySettings = async (event: React.FormEvent) => {
    event.preventDefault();
    if (savingKey) return;
    setSavingKey(true);
    try {
      const cleanKey = keyInput.trim();
      const nextLocal = {
        apiKey: cleanKey || localCfg.apiKey,
        provider: providerInput,
        model: modelInput.trim()
      };
      const res = await fetch("/api/admin/agent/config", {
        method: "POST",
        headers: await authHeaders(),
        body: JSON.stringify({
          ...(cleanKey ? { apiKey: cleanKey } : {}),
          provider: providerInput,
          model: modelInput.trim() || null
        })
      });
      const data = (await res.json().catch(() => ({}))) as { ok?: boolean; storedInDb?: boolean; error?: string };
      if (!res.ok || !data.ok) throw new Error(data.error || "Could not save AI settings.");

      // Always keep local encrypted-transport fallback if remote SQL table isn't migrated yet; wipe raw key if saved in DB
      saveLocalConfig(data.storedInDb ? { apiKey: "", provider: providerInput, model: modelInput.trim() } : nextLocal);
      setLocalCfg(data.storedInDb ? { apiKey: "", provider: providerInput, model: modelInput.trim() } : nextLocal);
      setKeyInput("");
      await loadConfig();
      setConfigOpen(false);
      toast.push(data.storedInDb ? "AI API key securely saved." : "AI API key saved for your admin browser.", "success");
    } catch (e) {
      toast.push((e as Error).message, "error");
    } finally {
      setSavingKey(false);
    }
  };

  const clearKey = async () => {
    setSavingKey(true);
    try {
      await fetch("/api/admin/agent/config", { method: "DELETE", headers: await authHeaders() });
      saveLocalConfig({ apiKey: "", provider: "auto", model: "" });
      setLocalCfg({ apiKey: "", provider: "auto", model: "" });
      setKeyInput("");
      setModelInput("");
      setProviderInput("auto");
      await loadConfig();
      toast.push("Saved AI key removed.", "info");
    } finally {
      setSavingKey(false);
    }
  };

  const notifyMutations = useCallback(
    (slugs: string[], tools: string[] = []) => {
      const cleanSlugs = Array.from(new Set(slugs.filter(Boolean)));
      const detail = { slugs: cleanSlugs, slug: cleanSlugs[0], tools, at: Date.now() };
      window.dispatchEvent(new CustomEvent("pm-admin-mutated", { detail }));
      try {
        if (typeof BroadcastChannel !== "undefined") {
          const ch = new BroadcastChannel("pm-admin-mutated");
          ch.postMessage(detail);
          ch.close();
        }
      } catch {
        /* BroadcastChannel unavailable */
      }
      try {
        window.localStorage.setItem("pm-admin-mutated-ping", JSON.stringify(detail));
      } catch {
        /* localStorage unavailable */
      }
      if (cleanSlugs.length > 0) {
        for (const s of cleanSlugs) void revalidateStorefront("all", s);
      } else {
        void revalidateStorefront("all");
      }
      router.refresh();
    },
    [router]
  );

  const sendPrompt = async (text: string) => {
    const clean = text.trim();
    if (!clean || busy) return;
    if (!hasKeyReady) {
      setConfigOpen(true);
      toast.push("Add your Gemini, OpenAI, or Claude API key first.", "info");
      return;
    }

    const userMsg: ChatEntry = { id: `u-${Date.now()}`, role: "user", content: clean };
    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setDraft("");
    setBusy(true);

    try {
      const historyPayload = nextHistory.map((m) => {
        if (m.role !== "assistant" || !m.actions?.length) {
          return { role: m.role, content: m.content };
        }
        const tag = m.actions
          .map((a) => `${a.tool}:${a.ok ? (a.mutated ? "saved" : "read") : "error"}`)
          .join(", ");
        return { role: m.role, content: `${m.content}\n\n[Executed in this turn: ${tag}]` };
      });

      const res = await fetch("/api/admin/agent", {
        method: "POST",
        headers: await authHeaders(),
        body: JSON.stringify({
          messages: historyPayload,
          provider: providerInput,
          model: modelInput.trim() || null,
          ...(localCfg.apiKey.trim() ? { apiKey: localCfg.apiKey.trim() } : {}),
          pageContext
        })
      });

      const body = (await res.json().catch(() => ({}))) as {
        code?: string;
        error?: string;
        reply?: string;
        provider?: string;
        model?: string;
        actions?: ActionLog[];
        mutated?: boolean;
        mutatedSlugs?: string[];
        links?: { label: string; href: string }[];
        tables?: ReportTable[];
        pendingConfirmations?: PendingConfirm[];
      };

      if (!res.ok) {
        if (body.code === "AI_NOT_CONFIGURED") setConfigOpen(true);
        throw new Error(body.error || "AI Copilot could not process that command.");
      }

      const assistantMsg: ChatEntry = {
        id: `a-${Date.now()}`,
        role: "assistant",
        content: body.reply || "Done.",
        provider: body.provider,
        model: body.model,
        mutated: Boolean(body.mutated),
        actions: body.actions,
        links: body.links,
        tables: body.tables,
        pendingConfirmations: body.pendingConfirmations
      };
      setMessages((cur) => [...cur, assistantMsg]);

      if (body.mutated) {
        const mutatedTools = (body.actions ?? []).filter((a) => a.ok && a.mutated).map((a) => a.tool);
        notifyMutations(body.mutatedSlugs ?? [], mutatedTools);
      }
    } catch (e) {
      setMessages((cur) => [
        ...cur,
        {
          id: `e-${Date.now()}`,
          role: "assistant",
          content: (e as Error).message,
          error: true
        }
      ]);
    } finally {
      setBusy(false);
    }
  };

  const confirmAndExecute = async (msgId: string, item: PendingConfirm) => {
    if (busy) return;
    setBusy(true);
    try {
      const res = await fetch("/api/admin/agent", {
        method: "POST",
        headers: await authHeaders(),
        body: JSON.stringify({
          confirmAction: { toolName: item.toolName, args: item.args, prompt: item.summary }
        })
      });
      const body = (await res.json().catch(() => ({}))) as {
        error?: string;
        reply?: string;
        actions?: ActionLog[];
        mutated?: boolean;
        mutatedSlugs?: string[];
        links?: { label: string; href: string }[];
      };
      if (!res.ok) throw new Error(body.error || "Action failed.");

      setMessages((cur) =>
        cur.map((m) =>
          m.id === msgId
            ? {
                ...m,
                pendingConfirmations: (m.pendingConfirmations ?? []).filter((c) => c !== item)
              }
            : m
        )
      );
      setMessages((cur) => [
        ...cur,
        {
          id: `c-${Date.now()}`,
          role: "assistant",
          content: body.reply || `Executed: ${item.summary}`,
          mutated: Boolean(body.mutated),
          actions: body.actions,
          links: body.links
        }
      ]);
      if (body.mutated) {
        const mutatedTools = (body.actions ?? []).filter((a) => a.ok && a.mutated).map((a) => a.tool);
        notifyMutations(body.mutatedSlugs ?? [], mutatedTools);
      }
      toast.push("Confirmed action completed.", "success");
    } catch (e) {
      toast.push((e as Error).message, "error");
    } finally {
      setBusy(false);
    }
  };

  const isDrawer = variant === "drawer";

  return (
    <div className={classNames("flex flex-col bg-page", isDrawer ? "h-full" : "min-h-[calc(100dvh-11rem)] rounded-3xl bg-subtle/40 p-4 sm:p-6")}>
      {/* Header bar */}
      <div className={classNames("flex flex-wrap items-center justify-between gap-2 pb-3", isDrawer && "px-4 pt-4 sm:px-5")}>
        <div className="flex items-center gap-2.5">
          <div className="flex size-9 items-center justify-center rounded-full bg-ink text-surface">
            <Sparkles className="size-4" aria-hidden />
          </div>
          <div>
            <h2 className="font-display text-body font-bold text-ink">Admin Copilot</h2>
            <p className="text-[0.75rem] text-muted">
              {pageContext.productSlug
                ? `Focused on product: ${pageContext.productSlug}`
                : "Full agentic control · Products, Compare, More Like This & Reports"}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setConfigOpen((v) => !v)}
            className={classNames(
              "inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-[0.75rem] font-medium transition-colors",
              hasKeyReady ? "bg-subtle text-ink hover:bg-hair" : "bg-amber-100 text-amber-950 hover:bg-amber-200"
            )}
          >
            <KeyRound className="size-3.5" aria-hidden />
            <span>{activeKeyBadge}</span>
          </button>

          {messages.length > 0 && (
            <button
              type="button"
              onClick={() => setMessages([])}
              title="Clear chat"
              className="inline-flex size-8 items-center justify-center rounded-full bg-subtle text-muted transition-colors hover:bg-hair hover:text-ink"
            >
              <Trash2 className="size-3.5" aria-hidden />
            </button>
          )}

          {isDrawer && onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close AI Copilot"
              className="inline-flex size-8 items-center justify-center rounded-full bg-subtle text-ink transition-colors hover:bg-hair"
            >
              <X className="size-4" aria-hidden />
            </button>
          )}
        </div>
      </div>

      {/* Collapsible API Key drawer */}
      {configOpen && (
        <form
          onSubmit={(e) => void saveKeySettings(e)}
          className={classNames(
            "mb-3 flex flex-col gap-3 rounded-2xl bg-surface p-4",
            isDrawer && "mx-4 sm:mx-5"
          )}
        >
          <div className="flex items-center justify-between gap-2">
            <p className="text-caption font-semibold text-ink">AI Provider &amp; API Key</p>
            <span className="text-[0.6875rem] text-muted">Gemini, OpenAI, or Anthropic Claude</span>
          </div>
          <div className="grid gap-2.5 sm:grid-cols-[9rem_1fr_11rem]">
            <select
              value={providerInput}
              onChange={(e) => setProviderInput(e.target.value as AiProviderChoice)}
              className="h-9 rounded-xl border-0 bg-subtle/60 px-3 text-caption text-ink"
            >
              <option value="auto">Auto detect</option>
              <option value="gemini">Google Gemini</option>
              <option value="openai">OpenAI</option>
              <option value="anthropic">Claude</option>
            </select>
            <input
              type="password"
              autoComplete="off"
              value={keyInput}
              onChange={(e) => setKeyInput(e.target.value)}
              placeholder={config?.maskedKey || localCfg.apiKey ? "Paste new key to replace saved key…" : "Paste AIza… / sk-… API key"}
              className="h-9 rounded-xl border-0 bg-subtle/60 px-3 text-caption text-ink focus:bg-subtle focus:outline-none focus:ring-2 focus:ring-ink/15"
            />
            <input
              value={modelInput}
              onChange={(e) => setModelInput(e.target.value)}
              placeholder="gemini-3.5-flash-lite (auto)"
              className="h-9 rounded-xl border-0 bg-subtle/60 px-3 text-caption text-ink focus:bg-subtle focus:outline-none focus:ring-2 focus:ring-ink/15"
            />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-[0.6875rem] text-muted">
              Key stays restricted to signed-in admins only — never exposed on storefront.
            </p>
            <div className="flex items-center gap-2">
              {hasKeyReady && (
                <Button type="button" size="sm" variant="quiet" onClick={() => void clearKey()} disabled={savingKey}>
                  Clear key
                </Button>
              )}
              <Button type="submit" size="sm" className="rounded-full px-4" loading={savingKey} disabled={savingKey}>
                Save key
              </Button>
            </div>
          </div>
        </form>
      )}

      {/* Message stream */}
      <div
        ref={scrollRef}
        className={classNames(
          "flex flex-1 flex-col gap-4 overflow-y-auto py-3",
          isDrawer ? "px-4 sm:px-5" : "min-h-[24rem]"
        )}
      >
        {messages.length === 0 ? (
          <div className="my-auto flex flex-col gap-4 py-6">
            <div className="rounded-2xl bg-surface p-5">
              <p className="text-body-sm font-semibold text-ink">Batao kya update ya report chahiye</p>
              <p className="mt-1 text-caption leading-relaxed text-muted">
                Natural language me likhein — product details, specs, similar products, More Like This, comparison attributes,
                categories, collections, navigation, inventory, orders, coupons, settings ya koi bhi sales/GST report.
              </p>
            </div>

            <div className="grid gap-2 sm:grid-cols-2">
              {quickPrompts.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  onClick={() => void sendPrompt(prompt)}
                  className="rounded-2xl bg-surface p-3.5 text-left text-caption leading-snug text-ink transition-colors hover:bg-subtle"
                >
                  {prompt}
                </button>
              ))}
            </div>
          </div>
        ) : (
          messages.map((msg) => {
            const hasActions = Boolean(msg.actions && msg.actions.length > 0);
            const hasWrite = Boolean(msg.actions?.some((a) => a.ok && a.mutated));
            const hasFailed = Boolean(msg.actions?.some((a) => !a.ok));
            const stepsOpen = expandedSteps[msg.id] ?? hasFailed;

            return (
              <div
                key={msg.id}
                className={classNames("flex flex-col gap-2", msg.role === "user" ? "items-end" : "items-start")}
              >
                <div
                  className={classNames(
                    "max-w-[92%] rounded-2xl px-4 py-3 text-body-sm leading-relaxed",
                    msg.role === "user"
                      ? "whitespace-pre-wrap bg-ink text-surface"
                      : msg.error
                        ? "bg-danger-soft text-danger"
                        : "bg-surface text-ink shadow-[0_1px_2px_rgba(18,16,14,0.03)]"
                  )}
                >
                  {msg.role === "assistant" && !msg.error ? (
                    <CopilotFormattedContent
                      content={msg.content}
                      onNavigate={() => {
                        if (isDrawer && onClose) onClose();
                      }}
                    />
                  ) : (
                    msg.content
                  )}
                </div>

                {hasActions && msg.actions && (
                  <div className="flex w-full max-w-[95%] flex-col gap-1.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={classNames(
                          "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[0.6875rem] font-semibold",
                          hasFailed
                            ? "bg-red-50 text-danger"
                            : hasWrite
                              ? "bg-emerald-50 text-emerald-800"
                              : "bg-surface text-muted ring-1 ring-line/70"
                        )}
                      >
                        {hasFailed ? (
                          <XCircle className="size-3 shrink-0" aria-hidden />
                        ) : (
                          <CheckCircle2 className="size-3 shrink-0" aria-hidden />
                        )}
                        {hasFailed
                          ? "Step error"
                          : hasWrite
                            ? "Applied to database"
                            : "Read-only (no edits written)"}
                      </span>

                      <button
                        type="button"
                        aria-expanded={stepsOpen}
                        onClick={() =>
                          setExpandedSteps((cur) => ({ ...cur, [msg.id]: !stepsOpen }))
                        }
                        className="inline-flex items-center gap-1 rounded-full bg-surface px-2.5 py-0.5 text-[0.6875rem] font-medium text-ink-soft ring-1 ring-line/70 hover:bg-subtle hover:text-ink"
                      >
                        <ChevronDown
                          className={classNames("size-3 transition-transform", stepsOpen && "rotate-180")}
                          aria-hidden
                        />
                        {stepsOpen ? `Hide steps (${msg.actions.length})` : `Steps (${msg.actions.length})`}
                      </button>
                    </div>

                    {stepsOpen && (
                      <div className="flex flex-col gap-1 rounded-2xl border border-line/60 bg-surface p-2.5">
                        {msg.actions.map((act, idx) => (
                          <div
                            key={`${msg.id}-act-${idx}`}
                            className="flex items-start gap-2 rounded-xl bg-subtle/40 px-2.5 py-1.5 text-[0.75rem] text-ink-soft"
                          >
                            {act.ok ? (
                              <CheckCircle2 className="mt-0.5 size-3.5 shrink-0 text-success" aria-hidden />
                            ) : (
                              <XCircle className="mt-0.5 size-3.5 shrink-0 text-danger" aria-hidden />
                            )}
                            <span className="leading-snug">{act.summary}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {msg.pendingConfirmations && msg.pendingConfirmations.length > 0 && (
                  <div className="flex w-full max-w-[95%] flex-col gap-2 rounded-2xl bg-warning-soft p-3.5">
                    {msg.pendingConfirmations.map((c, idx) => (
                      <div key={`${c.toolName}-${idx}`} className="flex flex-wrap items-center justify-between gap-2">
                        <span className="flex items-center gap-2 text-caption font-medium text-ink">
                          <AlertTriangle className="size-4 shrink-0 text-warning" aria-hidden />
                          {c.summary}
                        </span>
                        <div className="flex gap-1.5">
                          <Button
                            size="sm"
                            variant="danger"
                            className="h-8 rounded-full px-3.5 text-caption"
                            onClick={() => void confirmAndExecute(msg.id, c)}
                            disabled={busy}
                          >
                            Approve &amp; run
                          </Button>
                          <Button
                            size="sm"
                            variant="quiet"
                            className="h-8 rounded-full px-3 text-caption"
                            onClick={() =>
                              setMessages((cur) =>
                                cur.map((m) =>
                                  m.id === msg.id
                                    ? { ...m, pendingConfirmations: (m.pendingConfirmations ?? []).filter((x) => x !== c) }
                                    : m
                                )
                              )
                            }
                          >
                            Cancel
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {msg.tables && msg.tables.length > 0 && (
                  <div className="flex w-full flex-col gap-2.5">
                    {msg.tables.map((tbl, tIdx) => {
                      const tableKey = `${msg.id}-t-${tIdx}`;
                      const allCols = [...new Set(tbl.rows.flatMap((r) => Object.keys(r)))];
                      const visibleCols = allCols.filter((c) => c !== "id");
                      const cols = (visibleCols.length > 0 ? visibleCols : allCols).slice(0, 7);
                      const isTableOpen = expandedTables[tableKey] ?? (!msg.mutated && tbl.rows.length <= 10);

                      return (
                        <div key={tableKey} className="w-full overflow-hidden rounded-2xl border border-line/70 bg-surface">
                          <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5">
                            <button
                              type="button"
                              aria-expanded={isTableOpen}
                              onClick={() =>
                                setExpandedTables((cur) => ({ ...cur, [tableKey]: !isTableOpen }))
                              }
                              className="inline-flex items-center gap-1.5 text-caption font-semibold text-ink hover:opacity-80"
                            >
                              <ChevronDown
                                className={classNames("size-3.5 text-muted transition-transform", isTableOpen && "rotate-180")}
                                aria-hidden
                              />
                              {tbl.title} ({tbl.rows.length})
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                downloadText(`${tbl.title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.csv`, toCsv(tbl.rows))
                              }
                              className="inline-flex h-7 items-center gap-1 rounded-full bg-subtle px-2.5 text-[0.75rem] font-medium text-ink hover:bg-hair"
                            >
                              <Download className="size-3" aria-hidden />
                              CSV
                            </button>
                          </div>

                          {isTableOpen && (
                            <div className="overflow-x-auto border-t border-line/60 px-3 py-2">
                              <table className="w-full border-collapse text-left text-[0.75rem]">
                                <thead>
                                  <tr className="text-muted">
                                    {cols.map((c) => (
                                      <th key={c} className="whitespace-nowrap px-2.5 py-1.5 font-semibold uppercase tracking-[0.05em]">
                                        {c.replace(/_/g, " ")}
                                      </th>
                                    ))}
                                  </tr>
                                </thead>
                                <tbody>
                                  {tbl.rows.slice(0, 30).map((row, rIdx) => (
                                    <tr key={rIdx} className="odd:bg-subtle/35">
                                      {cols.map((c) => {
                                        const val = row[c];
                                        const text =
                                          val === null || val === undefined
                                            ? "—"
                                            : typeof val === "boolean"
                                              ? val ? "Yes" : "No"
                                              : typeof val === "object"
                                                ? JSON.stringify(val)
                                                : String(val);
                                        return (
                                          <td key={c} className="tabular max-w-[14rem] truncate whitespace-nowrap px-2.5 py-1.5 text-ink">
                                            {text}
                                          </td>
                                        );
                                      })}
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}

                {msg.links && msg.links.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {msg.links.map((l) => (
                      <Link
                        key={l.href}
                        href={l.href}
                        onClick={() => {
                          if (isDrawer && onClose) onClose();
                        }}
                        className="inline-flex h-7 items-center gap-1 rounded-full bg-surface px-3 text-[0.75rem] font-medium text-ink ring-1 ring-line/70 transition-colors hover:bg-subtle"
                      >
                        <span>{l.label}</span>
                        <ArrowUpRight className="size-3 text-muted" aria-hidden />
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            );
          })
        )}

        {busy && (
          <div className="inline-flex items-center gap-2 self-start rounded-full bg-surface px-4 py-2 text-caption text-muted">
            <Sparkles className="size-3.5 animate-pulse text-ink" aria-hidden />
            Working on your command…
          </div>
        )}
      </div>

      {/* Composer */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void sendPrompt(draft);
        }}
        className={classNames("pt-2", isDrawer && "px-4 pb-4 sm:px-5")}
      >
        <div className="flex items-end gap-2 rounded-2xl bg-surface p-2">
          <textarea
            rows={2}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                void sendPrompt(draft);
              }
            }}
            placeholder={
              pageContext.productSlug
                ? `Command for ${pageContext.productSlug} (e.g. "similar products & comparison attributes set karo")…`
                : "Type any admin task or report command in English or Hinglish…"
            }
            className="min-h-[2.75rem] flex-1 resize-none border-0 bg-transparent px-2.5 py-1.5 text-body-sm text-ink placeholder:text-muted focus:outline-none"
          />
          <Button
            type="submit"
            size="sm"
            disabled={!draft.trim() || busy}
            loading={busy}
            className="h-9 shrink-0 rounded-full px-4"
          >
            <Send className="size-3.5" aria-hidden />
            <span>Run</span>
          </Button>
        </div>
      </form>
    </div>
  );
}
