"use client";

import { useCallback, useEffect, useState } from "react";
import { Check, Copy, KeyRound, Plus, RefreshCw, ShieldCheck, Trash2, Zap } from "lucide-react";
import { Input, Pill, Section } from "@/components/admin/kit";
import { Button } from "@/components/ui/Button";
import { callFunction, when } from "@/lib/backend/admin";
import { useToast } from "@/state/toast";

interface RazorpayProfileView {
  id: string;
  label: string;
  mode: "test" | "live";
  is_active: boolean;
  key_id_masked: string;
  has_key_secret: boolean;
  has_webhook_secret: boolean;
  updated_at: string;
}

interface EnvFallbackView {
  available: boolean;
  mode: "test" | "live";
  key_id_masked: string;
  has_webhook_secret: boolean;
}

interface AuditEntry {
  id: string;
  action: string;
  label: string | null;
  key_id_masked: string | null;
  mode: string | null;
  created_at: string;
}

interface ListResponse {
  ok: boolean;
  tableAvailable: boolean;
  tableError: string | null;
  profiles: RazorpayProfileView[];
  envFallback: EnvFallbackView;
  webhookUrl: string;
  recentAudit: AuditEntry[];
}

type PendingTotpAction =
  | { kind: "upsert"; id?: string; label: string; key_id: string; key_secret: string; webhook_secret: string; set_active: boolean }
  | { kind: "activate"; profile: RazorpayProfileView }
  | { kind: "delete"; profile: RazorpayProfileView };

export function RazorpayCredentialsCard() {
  const toast = useToast();
  const [data, setData] = useState<ListResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [testingId, setTestingId] = useState<string | null>(null);
  const [copiedWebhook, setCopiedWebhook] = useState(false);

  // Add / edit form
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [label, setLabel] = useState("");
  const [keyId, setKeyId] = useState("");
  const [keySecret, setKeySecret] = useState("");
  const [webhookSecret, setWebhookSecret] = useState("");
  const [setActive, setSetActive] = useState(true);

  // Fresh TOTP modal gate
  const [pendingAction, setPendingAction] = useState<PendingTotpAction | null>(null);
  const [totpCode, setTotpCode] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [totpError, setTotpError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await callFunction<ListResponse>("admin-razorpay-keys", { action: "list" });
      setData(res);
    } catch (e) {
      setError((e as Error).message || "Could not load Razorpay key profiles.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const activeProfile = data?.profiles.find((p) => p.is_active) ?? null;

  const openAddForm = () => {
    setEditingId(null);
    setLabel("Live Razorpay Account");
    setKeyId("");
    setKeySecret("");
    setWebhookSecret("");
    setSetActive(true);
    setFormOpen(true);
  };

  const openEditForm = (p: RazorpayProfileView) => {
    setEditingId(p.id);
    setLabel(p.label);
    setKeyId("");
    setKeySecret("");
    setWebhookSecret("");
    setSetActive(p.is_active);
    setFormOpen(true);
  };

  const requestSave = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanLabel = label.trim();
    const cleanKeyId = keyId.trim();
    if (!cleanLabel) {
      toast.push("Enter a name for these keys (e.g. Live Account or Test Mode).", "error");
      return;
    }
    if (!editingId && !/^rzp_(test|live)_[A-Za-z0-9]+$/.test(cleanKeyId)) {
      toast.push("Key ID must start with rzp_live_ or rzp_test_.", "error");
      return;
    }
    if (cleanKeyId && !/^rzp_(test|live)_[A-Za-z0-9]+$/.test(cleanKeyId)) {
      toast.push("Key ID must start with rzp_live_ or rzp_test_.", "error");
      return;
    }
    if (!editingId && keySecret.trim().length < 8) {
      toast.push("Enter the Razorpay Key Secret.", "error");
      return;
    }
    setTotpCode("");
    setTotpError(null);
    setPendingAction({
      kind: "upsert",
      id: editingId ?? undefined,
      label: cleanLabel,
      key_id: cleanKeyId,
      key_secret: keySecret.trim(),
      webhook_secret: webhookSecret.trim(),
      set_active: setActive
    });
  };

  const confirmTotpAction = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pendingAction) return;
    const cleanCode = totpCode.replace(/\D/g, "");
    if (cleanCode.length !== 6) {
      setTotpError("Enter the 6-digit code from your authenticator app.");
      return;
    }
    setSubmitting(true);
    setTotpError(null);
    try {
      if (pendingAction.kind === "upsert") {
        await callFunction("admin-razorpay-keys", {
          action: "upsert",
          totp_code: cleanCode,
          id: pendingAction.id,
          label: pendingAction.label,
          key_id: pendingAction.key_id || undefined,
          key_secret: pendingAction.key_secret || undefined,
          webhook_secret: pendingAction.webhook_secret || undefined,
          set_active: pendingAction.set_active
        });
        toast.push(pendingAction.id ? "Razorpay keys updated securely." : "Razorpay keys saved securely.", "success");
        setFormOpen(false);
        setEditingId(null);
      } else if (pendingAction.kind === "activate") {
        await callFunction("admin-razorpay-keys", {
          action: "activate",
          totp_code: cleanCode,
          id: pendingAction.profile.id
        });
        toast.push(`Switched active payments to "${pendingAction.profile.label}".`, "success");
      } else if (pendingAction.kind === "delete") {
        await callFunction("admin-razorpay-keys", {
          action: "delete",
          totp_code: cleanCode,
          id: pendingAction.profile.id
        });
        toast.push(`Deleted "${pendingAction.profile.label}".`, "success");
      }
      setPendingAction(null);
      setTotpCode("");
      await load();
    } catch (err) {
      setTotpError((err as Error).message || "Verification failed.");
    } finally {
      setSubmitting(false);
    }
  };

  const testKeys = async (profileId?: string) => {
    const key = profileId ?? "active";
    setTestingId(key);
    try {
      const res = await callFunction<{ ok: boolean; message: string; mode?: string }>("admin-razorpay-keys", {
        action: "test",
        ...(profileId ? { id: profileId } : {})
      });
      toast.push(res.message || "Razorpay connection OK.", res.ok ? "success" : "error");
    } catch (err) {
      toast.push((err as Error).message || "Connection test failed.", "error");
    } finally {
      setTestingId(null);
    }
  };

  const copyWebhook = async () => {
    if (!data?.webhookUrl) return;
    try {
      await navigator.clipboard.writeText(data.webhookUrl);
      setCopiedWebhook(true);
      toast.push("Webhook URL copied.", "success");
      window.setTimeout(() => setCopiedWebhook(false), 1800);
    } catch {
      toast.push("Could not copy URL.", "error");
    }
  };

  const detectedMode = keyId.trim().startsWith("rzp_test_")
    ? "test"
    : keyId.trim().startsWith("rzp_live_")
      ? "live"
      : null;

  return (
    <div className="flex flex-col gap-4">
      <Section
        title="Razorpay Connection & Keys"
        aside={
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              variant="secondary"
              className="rounded-full !border-0 !bg-subtle !text-ink hover:!bg-hair"
              disabled={loading}
              onClick={() => void load()}
            >
              <RefreshCw className={loading ? "size-3.5 animate-spin" : "size-3.5"} aria-hidden />
              Refresh
            </Button>
            <Button
              size="sm"
              className="rounded-full"
              disabled={!data?.tableAvailable}
              onClick={openAddForm}
            >
              <Plus className="size-3.5" aria-hidden />
              Add / Swap Keys
            </Button>
          </div>
        }
      >
        {error && (
          <div className="mb-3 rounded-xl bg-rose-50 px-3.5 py-2.5 text-caption text-rose-900">
            {error}
          </div>
        )}

        {data && !data.tableAvailable && (
          <div className="mb-3 rounded-xl bg-amber-50 px-3.5 py-2.5 text-caption text-amber-900">
            Run migration <span className="font-mono">20270101000039_payment_gateway_profiles.sql</span> on Supabase to store and swap Razorpay keys from this screen. Environment keys remain active right now.
          </div>
        )}

        {/* Active key summary card */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-subtle/45 p-4">
          <div className="flex flex-col gap-1">
            <div className="flex flex-wrap items-center gap-2">
              <ShieldCheck className="size-4 text-ink" aria-hidden />
              <span className="text-body-sm font-semibold text-ink">
                {activeProfile ? activeProfile.label : data?.envFallback.available ? "Environment Fallback Keys" : "Not configured"}
              </span>
              {activeProfile ? (
                <Pill tone={activeProfile.mode === "live" ? "ok" : "warn"}>
                  {activeProfile.mode === "live" ? "LIVE" : "TEST"}
                </Pill>
              ) : data?.envFallback.available ? (
                <Pill tone={data.envFallback.mode === "live" ? "ok" : "warn"}>
                  ENV · {data.envFallback.mode.toUpperCase()}
                </Pill>
              ) : (
                <Pill tone="bad">MISSING</Pill>
              )}
              <span className="rounded-full bg-surface px-2.5 py-0.5 text-[0.6875rem] font-medium text-muted ring-1 ring-line/80">
                TOTP locked
              </span>
            </div>
            <p className="font-mono text-caption text-muted">
              {activeProfile
                ? `${activeProfile.key_id_masked} · Secret saved${activeProfile.has_webhook_secret ? " · Webhook secret saved" : " · Using env webhook secret"}`
                : data?.envFallback.available
                  ? `${data.envFallback.key_id_masked}${data.envFallback.has_webhook_secret ? " · Webhook secret set in Supabase" : ""}`
                  : "Add your Razorpay Key ID & Secret to accept payments."}
            </p>
          </div>
          <Button
            size="sm"
            variant="secondary"
            className="rounded-full !border-0 !bg-surface !text-ink ring-1 ring-line/80 hover:!bg-subtle"
            loading={testingId === "active"}
            onClick={() => void testKeys(activeProfile?.id)}
          >
            <Zap className="size-3.5" aria-hidden />
            Test Active Keys
          </Button>
        </div>

        {/* Webhook URL quick copy */}
        {data?.webhookUrl && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line/70 bg-surface px-3.5 py-2.5 text-caption">
            <div className="min-w-0">
              <span className="font-semibold text-ink">Razorpay Webhook URL: </span>
              <span className="break-all font-mono text-muted">{data.webhookUrl}</span>
            </div>
            <Button
              size="sm"
              variant="secondary"
              className="h-7 rounded-full !border-0 !bg-subtle !px-3 !text-ink hover:!bg-hair"
              onClick={() => void copyWebhook()}
            >
              {copiedWebhook ? <Check className="size-3" aria-hidden /> : <Copy className="size-3" aria-hidden />}
              {copiedWebhook ? "Copied" : "Copy"}
            </Button>
          </div>
        )}

        {/* Add / Edit Form */}
        {formOpen && (
          <form onSubmit={requestSave} className="mt-4 flex flex-col gap-3 rounded-2xl border border-line bg-surface p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <KeyRound className="size-4 text-ink" aria-hidden />
                <h3 className="text-body-sm font-semibold text-ink">
                  {editingId ? "Edit / Replace Razorpay Keys" : "Add New Razorpay Keys"}
                </h3>
                {detectedMode && (
                  <Pill tone={detectedMode === "live" ? "ok" : "warn"}>
                    {detectedMode.toUpperCase()}
                  </Pill>
                )}
              </div>
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="text-caption text-muted underline underline-offset-4 hover:text-ink"
              >
                Cancel
              </button>
            </div>
            <p className="text-caption text-muted">
              Secrets are encrypted in Supabase (service-role only) and never sent back to the browser. Saving requires a fresh 6-digit TOTP authenticator code.
            </p>
            <div className="grid gap-3 sm:grid-cols-2">
              <Input
                label="Account Label"
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                placeholder="e.g. Live Production or Test Mode"
                required
              />
              <Input
                label={editingId ? "New Key ID (blank keeps existing)" : "Razorpay Key ID"}
                value={keyId}
                onChange={(e) => setKeyId(e.target.value)}
                placeholder="rzp_live_... or rzp_test_..."
                required={!editingId}
              />
              <Input
                label={editingId ? "New Key Secret (blank keeps existing)" : "Razorpay Key Secret"}
                type="password"
                autoComplete="new-password"
                value={keySecret}
                onChange={(e) => setKeySecret(e.target.value)}
                placeholder="Enter secret"
                required={!editingId}
              />
              <Input
                label="Webhook Secret (optional)"
                type="password"
                autoComplete="new-password"
                value={webhookSecret}
                onChange={(e) => setWebhookSecret(e.target.value)}
                placeholder={editingId ? "Blank keeps existing webhook secret" : "From Razorpay Dashboard → Webhooks"}
              />
            </div>
            <label className="inline-flex w-fit items-center gap-2 text-caption text-ink">
              <input
                type="checkbox"
                checked={setActive}
                onChange={(e) => setSetActive(e.target.checked)}
                className="size-4 accent-ink"
              />
              Switch live checkout &amp; refunds to this key set immediately after TOTP verify
            </label>
            <div className="flex flex-wrap gap-2">
              <Button type="submit" size="sm" className="rounded-full px-5">
                <ShieldCheck className="size-3.5" aria-hidden />
                Verify TOTP &amp; {editingId ? "Save Keys" : "Add Keys"}
              </Button>
            </div>
          </form>
        )}

        {/* Saved profiles list */}
        {(data?.profiles.length ?? 0) > 0 && (
          <div className="mt-4 flex flex-col gap-2">
            <h3 className="text-caption font-semibold uppercase tracking-[0.06em] text-muted">
              Saved Razorpay Key Sets ({data?.profiles.length})
            </h3>
            {data?.profiles.map((p) => (
              <div
                key={p.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line/70 bg-surface px-3.5 py-3"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-body-sm font-semibold text-ink">{p.label}</span>
                    <Pill tone={p.mode === "live" ? "ok" : "warn"}>{p.mode.toUpperCase()}</Pill>
                    {p.is_active && <Pill tone="blue">Active</Pill>}
                  </div>
                  <p className="mt-0.5 font-mono text-caption text-muted">
                    {p.key_id_masked} · Updated {when(p.updated_at)}
                  </p>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <Button
                    size="sm"
                    variant="secondary"
                    className="h-8 rounded-full !border-0 !bg-subtle !text-ink hover:!bg-hair"
                    loading={testingId === p.id}
                    onClick={() => void testKeys(p.id)}
                  >
                    Test
                  </Button>
                  {!p.is_active && (
                    <Button
                      size="sm"
                      className="h-8 rounded-full"
                      onClick={() => {
                        setTotpCode("");
                        setTotpError(null);
                        setPendingAction({ kind: "activate", profile: p });
                      }}
                    >
                      Switch Active
                    </Button>
                  )}
                  <Button
                    size="sm"
                    variant="secondary"
                    className="h-8 rounded-full !border-0 !bg-subtle !text-ink hover:!bg-hair"
                    onClick={() => openEditForm(p)}
                  >
                    Edit / Replace
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    className="h-8 rounded-full !border-0 !bg-rose-50 !text-rose-700 hover:!bg-rose-100"
                    onClick={() => {
                      setTotpCode("");
                      setTotpError(null);
                      setPendingAction({ kind: "delete", profile: p });
                    }}
                  >
                    <Trash2 className="size-3.5" aria-hidden />
                    Delete
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Recent Audit Trail */}
        {(data?.recentAudit.length ?? 0) > 0 && (
          <div className="mt-4 border-t border-line/60 pt-3">
            <h3 className="mb-2 text-caption font-semibold uppercase tracking-[0.06em] text-muted">
              Recent Key Activity
            </h3>
            <ul className="flex flex-col gap-1 text-caption text-muted">
              {data?.recentAudit.slice(0, 6).map((a) => (
                <li key={a.id} className="flex flex-wrap items-center justify-between gap-2">
                  <span>
                    <strong className="uppercase text-ink">{a.action}</strong>{" "}
                    {a.label ? `· ${a.label}` : ""}{" "}
                    {a.key_id_masked ? <span className="font-mono">({a.key_id_masked})</span> : ""}
                  </span>
                  <span>{when(a.created_at)}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </Section>

      {/* Mandatory TOTP verification modal */}
      {pendingAction && (
        <div className="fixed inset-0 z-[90] flex items-center justify-center bg-scrim/55 p-4" role="dialog" aria-modal="true" aria-label="Verify TOTP">
          <form
            onSubmit={confirmTotpAction}
            className="w-full max-w-sm rounded-2xl border border-line bg-surface p-5 shadow-xl"
          >
            <div className="flex items-center gap-2">
              <ShieldCheck className="size-5 text-ink" aria-hidden />
              <h3 className="text-body font-bold text-ink">Authenticator Verification</h3>
            </div>
            <p className="mt-1.5 text-caption text-muted">
              {pendingAction.kind === "delete"
                ? `Enter your 6-digit TOTP code to permanently delete "${pendingAction.profile.label}".`
                : pendingAction.kind === "activate"
                  ? `Enter your 6-digit TOTP code to switch live checkout & refunds to "${pendingAction.profile.label}".`
                  : `Enter your 6-digit TOTP code to save "${pendingAction.label}".`}
            </p>
            <div className="mt-4">
              <Input
                label="6-digit Authenticator Code"
                inputMode="numeric"
                autoComplete="one-time-code"
                autoFocus
                maxLength={6}
                placeholder="123456"
                value={totpCode}
                onChange={(e) => {
                  setTotpCode(e.target.value.replace(/\D/g, "").slice(0, 6));
                  setTotpError(null);
                }}
                required
              />
            </div>
            {totpError && (
              <p className="mt-2 rounded-lg bg-rose-50 px-3 py-2 text-caption text-rose-800">
                {totpError}
              </p>
            )}
            <div className="mt-4 flex justify-end gap-2">
              <Button
                type="button"
                size="sm"
                variant="secondary"
                className="rounded-full !border-0 !bg-subtle !text-ink"
                disabled={submitting}
                onClick={() => setPendingAction(null)}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                size="sm"
                className={pendingAction.kind === "delete" ? "rounded-full !bg-rose-600 hover:!bg-rose-700" : "rounded-full"}
                loading={submitting}
              >
                {pendingAction.kind === "delete"
                  ? "Verify & Delete"
                  : pendingAction.kind === "activate"
                    ? "Verify & Switch"
                    : "Verify & Save"}
              </Button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
