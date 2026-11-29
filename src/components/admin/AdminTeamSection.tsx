"use client";

import { useCallback, useEffect, useState } from "react";
import { CheckCircle2, KeyRound, ShieldCheck, UserPlus } from "lucide-react";
import { Input, Loading, Pill, Section, SimpleTable } from "@/components/admin/kit";
import { Button } from "@/components/ui/Button";
import { requireSupabaseBrowserClient } from "@/lib/supabase/client";
import { useToast } from "@/state/toast";

interface AdminTeamMember {
  id: string;
  email: string | null;
  full_name: string | null;
  phone: string | null;
  blocked: boolean;
  created_at: string;
  totp_verified: boolean | null;
  is_self: boolean;
}

interface ServerKeyStatus {
  configured: boolean;
  valid: boolean;
  error?: string;
}

async function adminHeaders(): Promise<Record<string, string>> {
  const supabase = requireSupabaseBrowserClient();
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token ?? "";
  return {
    "Content-Type": "application/json",
    ...(token ? { Authorization: `Bearer ${token}` } : {})
  };
}

export function AdminTeamSection() {
  const toast = useToast();
  const [admins, setAdmins] = useState<AdminTeamMember[] | null>(null);
  const [serverKeyStatus, setServerKeyStatus] = useState<ServerKeyStatus | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [mode, setMode] = useState<"create" | "promote">("create");
  const [email, setEmail] = useState("");
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [createdBanner, setCreatedBanner] = useState<{ email: string; mode: string; loginUrl: string } | null>(null);
  const [keyErrorNote, setKeyErrorNote] = useState<string | null>(null);

  const loadTeam = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/team", { headers: await adminHeaders() });
      const body = (await res.json().catch(() => ({}))) as {
        admins?: AdminTeamMember[];
        serverAdminKeyStatus?: ServerKeyStatus;
        error?: string;
      };
      if (!res.ok) throw new Error(body.error ?? "Could not load administrators.");
      setAdmins(body.admins ?? []);
      setServerKeyStatus(body.serverAdminKeyStatus ?? null);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load administrators.");
    }
  }, []);

  useEffect(() => {
    void loadTeam();
  }, [loadTeam]);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setCreatedBanner(null);
    setKeyErrorNote(null);
    try {
      const res = await fetch("/api/admin/team", {
        method: "POST",
        headers: await adminHeaders(),
        body: JSON.stringify({
          mode,
          email: email.trim(),
          fullName: fullName.trim() || undefined,
          phone: phone.trim() || undefined,
          ...(mode === "create" ? { password } : {})
        })
      });
      const body = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        code?: string;
        mode?: string;
        loginUrl?: string;
        error?: string;
        admin?: { email: string };
      };
      if (!res.ok || !body.ok) {
        if (body.code === "INVALID_SUPABASE_SECRET_KEY") {
          setKeyErrorNote(body.error || "Invalid server SUPABASE_SECRET_KEY.");
        }
        throw new Error(body.error ?? "Could not configure administrator.");
      }

      toast.push(
        body.mode === "created" ? "New admin account created." : "Existing user promoted to admin.",
        "success"
      );
      setCreatedBanner({
        email: body.admin?.email ?? email.trim().toLowerCase(),
        mode: body.mode ?? mode,
        loginUrl: body.loginUrl ?? "/admin/login"
      });
      setEmail("");
      setFullName("");
      setPhone("");
      setPassword("");
      await loadTeam();
    } catch (e) {
      toast.push(e instanceof Error ? e.message : "Failed to add admin.", "error");
    } finally {
      setBusy(false);
    }
  };

  const revoke = async (userId: string, label: string) => {
    if (!window.confirm(`Remove admin access for ${label}? Their customer order history stays intact.`)) return;
    setBusy(true);
    try {
      const res = await fetch("/api/admin/team", {
        method: "PATCH",
        headers: await adminHeaders(),
        body: JSON.stringify({ userId, action: "revoke" })
      });
      const body = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (!res.ok || !body.ok) throw new Error(body.error ?? "Could not update admin access.");
      toast.push("Administrator access removed.", "success");
      await loadTeam();
    } catch (e) {
      toast.push(e instanceof Error ? e.message : "Could not update admin access.", "error");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Section
      title="Admin team"
      aside={
        <Button size="sm" variant="secondary" className="rounded-full !border-0 !bg-surface" onClick={() => void loadTeam()}>
          Refresh
        </Button>
      }
    >
      <div className="flex flex-col gap-5">
        {error ? (
          <p className="rounded-xl bg-danger-wash px-3.5 py-2.5 text-caption text-danger">
            {error}
          </p>
        ) : !admins ? (
          <Loading what="Loading administrators" />
        ) : (
          <SimpleTable
            head={["Name", "Email", "2FA", "Status", ""]}
            empty="No administrators found."
            rows={admins.map((member) => [
              <div key="name" className="font-medium text-ink">
                {member.full_name || "Administrator"}{" "}
                {member.is_self && (
                  <span className="ml-1 rounded-full bg-subtle px-2 py-0.5 text-[0.625rem] font-semibold text-muted">
                    You
                  </span>
                )}
              </div>,
              member.email ?? "—",
              member.totp_verified === true ? (
                <Pill tone="green">TOTP active</Pill>
              ) : member.totp_verified === false ? (
                <Pill tone="amber">1st login QR</Pill>
              ) : (
                <Pill tone="neutral">Admin role</Pill>
              ),
              member.blocked ? <Pill tone="red">Blocked</Pill> : <Pill tone="blue">Active</Pill>,
              member.is_self ? (
                <span className="text-caption text-muted">Current</span>
              ) : (
                <Button
                  size="sm"
                  variant="quiet"
                  disabled={busy}
                  onClick={() => void revoke(member.id, member.email ?? member.id)}
                >
                  Remove
                </Button>
              )
            ])}
          />
        )}

        <form onSubmit={submit} className="grid gap-3 rounded-2xl bg-page/65 p-4 sm:grid-cols-2">
          <div className="flex flex-wrap items-center justify-between gap-2 sm:col-span-2">
            <div className="flex items-center gap-2">
              <UserPlus className="size-4 text-primary" aria-hidden />
              <span className="text-body-sm font-semibold text-ink">Add administrator</span>
            </div>
            <div className="inline-flex rounded-full bg-surface p-0.5 text-caption">
              <button
                type="button"
                onClick={() => setMode("create")}
                className={`rounded-full px-3 py-1 font-medium transition-colors ${
                  mode === "create" ? "bg-ink text-page" : "text-muted hover:text-ink"
                }`}
              >
                New login
              </button>
              <button
                type="button"
                onClick={() => setMode("promote")}
                className={`rounded-full px-3 py-1 font-medium transition-colors ${
                  mode === "promote" ? "bg-ink text-page" : "text-muted hover:text-ink"
                }`}
              >
                Promote existing
              </button>
            </div>
          </div>

          <Input
            label="Admin email *"
            type="email"
            required
            placeholder="team@plusmarkboards.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
          <Input
            label="Full name"
            placeholder="e.g. Store Manager"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
          />
          <Input
            label="Mobile number (optional)"
            placeholder="10-digit Indian mobile"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
          />
          {mode === "create" ? (
            <Input
              label="Initial password *"
              type="password"
              required
              minLength={8}
              hint="Min 8 characters with a number or symbol."
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          ) : (
            <div className="flex items-end pb-2 text-caption text-muted">
              Uses the user&apos;s existing storefront password and preserves their orders.
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 sm:col-span-2">
            <span className="inline-flex items-center gap-1.5 text-caption text-muted">
              <ShieldCheck className="size-4 text-primary" aria-hidden />
              2FA TOTP QR activates on 1st admin login.
            </span>
            <Button type="submit" className="rounded-full" disabled={busy}>
              {busy ? "Saving…" : mode === "create" ? "Create admin" : "Grant admin"}
            </Button>
          </div>
        </form>

        {createdBanner && (
          <div className="flex flex-col gap-1.5 rounded-2xl bg-emerald-50/80 p-4 text-caption text-emerald-950">
            <div className="flex items-center gap-2 font-semibold">
              <CheckCircle2 className="size-4 text-emerald-700" aria-hidden />
              Administrator ready: {createdBanner.email}
            </div>
            <p>
              Sign in at <span className="font-mono font-medium underline">{createdBanner.loginUrl}</span> and scan the TOTP QR code.
            </p>
          </div>
        )}

        {((serverKeyStatus && !serverKeyStatus.valid) || keyErrorNote) && (
          <div className="flex flex-col gap-1.5 rounded-2xl bg-amber-50/85 p-4 text-caption text-amber-950">
            <div className="flex items-center gap-2 font-semibold">
              <KeyRound className="size-4 text-amber-700" aria-hidden />
              Cloudflare Worker server key needs update
            </div>
            <p className="leading-relaxed">
              {keyErrorNote ||
                `Supabase rejected the current SUPABASE_SECRET_KEY secret on plusmark-admin (${serverKeyStatus?.error ?? "Invalid API key"}).`}
            </p>
            <p className="leading-relaxed">
              Copy the <strong>service_role</strong> secret key from Supabase Dashboard →{" "}
              <strong>Settings → API</strong> and run:{" "}
              <code className="rounded bg-white/80 px-1.5 py-0.5 font-mono text-[0.75rem] text-ink">
                npx wrangler secret put SUPABASE_SECRET_KEY -c wrangler.admin.jsonc
              </code>
            </p>
          </div>
        )}

        <details open={Boolean(keyErrorNote)} className="rounded-2xl bg-page/65 p-3.5 text-caption text-muted">
          <summary className="flex cursor-pointer items-center gap-2 font-medium text-ink">
            <KeyRound className="size-3.5 text-primary" aria-hidden />
            Manual Supabase SQL backup
          </summary>
          <p className="mt-2.5 leading-relaxed">
            Create user in Supabase → <strong>Authentication</strong> (Auto Confirm), then run{" "}
            <code className="rounded bg-surface px-1.5 py-0.5 font-mono text-[0.75rem] text-ink">
              update public.profiles set role = &apos;admin&apos;, blocked = false where lower(email) = &apos;{email.trim().toLowerCase() || "EMAIL_HERE"}&apos;;
            </code>
          </p>
        </details>
      </div>
    </Section>
  );
}
