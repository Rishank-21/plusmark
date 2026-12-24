"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, KeyRound, Send, Truck, Zap } from "lucide-react";
import { adminFetchJson } from "@/components/admin/logistics-client";
import type { PublicProviderView } from "@/components/admin/LogisticsProviderUi";
import { Input, Pill } from "@/components/admin/kit";
import { Button } from "@/components/ui/Button";
import { classNames } from "@/lib/format";
import type { LogisticsSettings, ProviderMode } from "@/lib/logistics/types";
import { useToast } from "@/state/toast";

type PackedWorkflowChoice = "auto_on_packed" | "manual_pick" | "push_order_only";

function currentChoice(settings: LogisticsSettings): PackedWorkflowChoice {
  if (settings.defaultFulfilmentMode === "manual") return "manual_pick";
  if (settings.autoDispatchAction === "push_order_only") return "push_order_only";
  return "auto_on_packed";
}

/**
 * Simple Shiprocket setup card:
 * 1) Enter Email, Password, Pickup Location & Mode (Test / Live)
 * 2) Choose 1 of 3 Packed-order workflows: Auto-Assign, Pick in Portal, or Send Order Only
 */
export function ShiprocketQuickSetupCard({
  shiprocket,
  settings,
  codEnabled,
  onSaved
}: {
  shiprocket: PublicProviderView | null;
  settings: LogisticsSettings;
  codEnabled: boolean;
  onSaved: () => void;
}) {
  const toast = useToast();
  const [open, setOpen] = useState(!shiprocket?.liveReady);
  const [email, setEmail] = useState(shiprocket?.credentials.email ?? "");
  const [password, setPassword] = useState("");
  const [pickupLocation, setPickupLocation] = useState(shiprocket?.credentials.pickupLocation ?? "Primary");
  const [mode, setMode] = useState<ProviderMode>(shiprocket?.mode ?? "sandbox");
  const [workflow, setWorkflow] = useState<PackedWorkflowChoice>(() => currentChoice(settings));
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);

  useEffect(() => {
    setEmail(shiprocket?.credentials.email ?? "");
    setPickupLocation(shiprocket?.credentials.pickupLocation ?? "Primary");
    setMode(shiprocket?.mode ?? "sandbox");
  }, [shiprocket?.credentials.email, shiprocket?.credentials.pickupLocation, shiprocket?.mode]);

  useEffect(() => {
    setWorkflow(currentChoice(settings));
  }, [settings]);

  const applyWorkflow = async (choice: PackedWorkflowChoice) => {
    setWorkflow(choice);
    const nextSettings: LogisticsSettings =
      choice === "auto_on_packed"
        ? { ...settings, defaultFulfilmentMode: "auto_immediate", autoDispatchAction: "book_awb", defaultProvider: "shiprocket" }
        : choice === "push_order_only"
          ? { ...settings, defaultFulfilmentMode: "auto_immediate", autoDispatchAction: "push_order_only", defaultProvider: "shiprocket" }
          : { ...settings, defaultFulfilmentMode: "manual", autoDispatchAction: "book_awb" };

    setSaving(true);
    try {
      await adminFetchJson("/api/admin/logistics/config", {
        method: "POST",
        body: JSON.stringify({ action: "save_settings", settings: nextSettings, codEnabled })
      });
      toast.push(
        choice === "auto_on_packed"
          ? "Saved: Auto-assign Shiprocket courier when marked Packed."
          : choice === "push_order_only"
            ? "Saved: Send Order Only to Shiprocket when marked Packed."
            : "Saved: Choose courier manually inside Plusmark after Packed.",
        "success"
      );
      onSaved();
    } catch (e) {
      toast.push((e as Error).message || "Could not update workflow mode.", "error");
    } finally {
      setSaving(false);
    }
  };

  const saveAndTestShiprocket = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const credentials: Record<string, string> = {
        email: email.trim(),
        pickupLocation: pickupLocation.trim() || "Primary",
        useRealApiInSandbox: "true",
        allowRealBookingInSandbox: "false"
      };
      if (password.trim()) credentials.password = password.trim();

      await adminFetchJson("/api/admin/logistics/config", {
        method: "POST",
        body: JSON.stringify({
          action: "save_provider",
          provider: {
            id: "shiprocket",
            adapterType: "shiprocket",
            name: "Shiprocket",
            enabled: true,
            mode,
            priority: shiprocket?.priority ?? 1,
            credentials
          }
        })
      });

      setTesting(true);
      const testRes = await adminFetchJson<{ ok?: boolean; message?: string; error?: string }>("/api/admin/logistics/config", {
        method: "POST",
        body: JSON.stringify({
          action: "test_provider",
          provider: {
            id: "shiprocket",
            adapterType: "shiprocket",
            name: "Shiprocket",
            enabled: true,
            mode,
            credentials
          }
        })
      });
      setPassword("");
      toast.push(
        testRes.ok
          ? testRes.message || "Shiprocket saved & connected!"
          : `Saved, but test note: ${testRes.error || testRes.message || "Check credentials."}`,
        testRes.ok ? "success" : "info"
      );
      onSaved();
    } catch (err) {
      toast.push((err as Error).message || "Could not save Shiprocket credentials.", "error");
    } finally {
      setTesting(false);
      setSaving(false);
    }
  };

  const choices: { id: PackedWorkflowChoice; title: string; desc: string; icon: typeof Zap }[] = [
    {
      id: "auto_on_packed",
      title: "Auto-Assign on Packed",
      desc: "As soon as an order is marked Packed, Shiprocket assigns the best courier & AWB automatically.",
      icon: Zap
    },
    {
      id: "manual_pick",
      title: "Choose in Portal",
      desc: "Mark Packed, then click to view rates and pick the exact Shiprocket courier right here.",
      icon: Truck
    },
    {
      id: "push_order_only",
      title: "Send Order to Shiprocket",
      desc: "Pushes the order into Shiprocket Orders tab without cutting balance or creating a label yet.",
      icon: Send
    }
  ];

  return (
    <div className="mb-5 rounded-2xl border border-line/80 bg-surface p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <KeyRound className="size-4 text-ink" aria-hidden />
          <h2 className="text-body-sm font-bold text-ink">Shiprocket Quick Setup</h2>
          <Pill tone={shiprocket?.liveReady ? (shiprocket.mode === "live" ? "ok" : "warn") : "bad"}>
            {shiprocket?.liveReady ? (shiprocket.mode === "live" ? "LIVE READY" : "SANDBOX SAFE") : "ADD CREDENTIALS"}
          </Pill>
        </div>
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="text-caption font-medium text-ink underline underline-offset-4 hover:opacity-80"
        >
          {open ? "Hide credentials" : "Edit Shiprocket keys"}
        </button>
      </div>

      {/* 3-choice Packed workflow selector (always visible & 1 click) */}
      <div className="mt-3">
        <p className="mb-2 text-caption font-medium text-muted">When an order is marked Packed:</p>
        <div className="grid gap-2.5 sm:grid-cols-3">
          {choices.map((c) => {
            const Icon = c.icon;
            const active = workflow === c.id;
            return (
              <button
                key={c.id}
                type="button"
                disabled={saving}
                onClick={() => void applyWorkflow(c.id)}
                className={classNames(
                  "flex flex-col items-start gap-1 rounded-xl border p-3 text-left transition-colors disabled:opacity-60",
                  active
                    ? "border-ink bg-ink text-surface"
                    : "border-line/80 bg-page/60 text-ink hover:bg-subtle/60"
                )}
              >
                <span className="flex w-full items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-caption font-bold">
                    <Icon className="size-3.5" aria-hidden />
                    {c.title}
                  </span>
                  {active && <CheckCircle2 className="size-4 shrink-0" aria-hidden />}
                </span>
                <span className={classNames("text-[0.6875rem] leading-snug", active ? "text-surface/80" : "text-muted")}>
                  {c.desc}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {open && (
        <form onSubmit={saveAndTestShiprocket} className="mt-4 grid gap-3 border-t border-line/60 pt-4 sm:grid-cols-2 lg:grid-cols-4">
          <Input
            label="Shiprocket API Email"
            type="email"
            placeholder="api@company.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
          <Input
            label={shiprocket?.hasSecretKeys.password ? "Password (blank keeps saved)" : "API Password"}
            type="password"
            autoComplete="new-password"
            placeholder="••••••••"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required={!shiprocket?.hasSecretKeys.password}
          />
          <Input
            label="Pickup Location Name"
            placeholder="Primary"
            value={pickupLocation}
            onChange={(e) => setPickupLocation(e.target.value)}
            required
          />
          <div className="flex flex-col gap-1.5">
            <span className="text-caption font-medium text-ink">Mode</span>
            <div className="inline-flex h-10 w-full rounded-xl bg-subtle p-1">
              {(["sandbox", "live"] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setMode(m)}
                  className={classNames(
                    "flex-1 rounded-lg text-caption font-semibold transition-colors",
                    mode === m ? "bg-surface text-ink shadow-xs" : "text-muted hover:text-ink"
                  )}
                >
                  {m === "sandbox" ? "Sandbox Safe" : "Live"}
                </button>
              ))}
            </div>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 sm:col-span-2 lg:col-span-4">
            <p className="text-[0.6875rem] text-muted">
              Create an API user inside Shiprocket → Settings → API → Configure. Sandbox Safe lets you check real rates without cutting balance.
            </p>
            <Button type="submit" size="sm" className="rounded-full px-5" loading={saving || testing}>
              Save &amp; Test Shiprocket
            </Button>
          </div>
        </form>
      )}
    </div>
  );
}
