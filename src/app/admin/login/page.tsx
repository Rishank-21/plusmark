"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { KeyRound, ShieldCheck } from "lucide-react";
import { CaptchaField } from "@/components/account/CaptchaField";
import { Button } from "@/components/ui/Button";
import { TextField } from "@/components/ui/Field";
import { Notice } from "@/components/ui/States";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { validateEmail } from "@/lib/validation";
import { useSession } from "@/state/session";

type Step = "password" | "enroll" | "code";

function AdminLogin() {
  const router = useRouter();
  const params = useSearchParams();
  const session = useSession();
  const next = params.get("next")?.startsWith("/admin") ? (params.get("next") as string) : "/admin";
  const [step, setStep] = useState<Step>("password");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [factorId, setFactorId] = useState("");
  const [enroll, setEnroll] = useState<{ secret: string; qr: string } | null>(null);
  const [captchaToken, setCaptchaToken] = useState<string | null>(null);
  const [captchaReset, setCaptchaReset] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const proceeding = useRef<Promise<void> | null>(null);

  const supabase = getSupabaseBrowserClient();

  // Already signed in with a password (for example redirected here for the code): go straight to the code step.
  useEffect(() => {
    if (!supabase || step !== "password") return;
    let cancelled = false;
    void (async () => {
      const { data } = await supabase.auth.getSession();
      if (cancelled || !data.session) return;
      const level = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
      if (cancelled) return;
      if (level.data?.currentLevel === "aal2") {
        router.replace(next);
        return;
      }
      await proceedAfterPassword();
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [supabase]);

  async function proceedAfterPassword() {
    if (!supabase) return;
    if (proceeding.current) return proceeding.current;
    const task = (async () => {
      const { data: user } = await supabase.auth.getUser();
      if (!user.user) return;
      const { data: profile } = await supabase.from("profiles").select("role").eq("id", user.user.id).maybeSingle();
      if (profile?.role !== "admin") {
        await supabase.auth.signOut();
        setError("This account is not an administrator.");
        setStep("password");
        return;
      }
      const factors = await supabase.auth.mfa.listFactors();
      const verified = factors.data?.totp?.find((f) => f.status === "verified");
      if (verified) {
        setFactorId(verified.id);
        setStep("code");
        return;
      }
      // first sign-in for this admin: set up the authenticator app
      for (const stale of factors.data?.all ?? []) {
        if (stale.status === "unverified") await supabase.auth.mfa.unenroll({ factorId: stale.id });
      }
      const created = await supabase.auth.mfa.enroll({ factorType: "totp", friendlyName: "Plusmark admin" });
      if (created.error || !created.data) {
        setError(created.error?.message ?? "Could not start authenticator setup.");
        return;
      }
      setFactorId(created.data.id);
      setEnroll({ secret: created.data.totp.secret, qr: created.data.totp.qr_code });
      setStep("enroll");
    })();
    proceeding.current = task;
    try {
      await task;
    } finally {
      proceeding.current = null;
    }
  }

  async function signIn(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    const emailError = validateEmail(email);
    if (emailError || !password) {
      setError(emailError ?? "Enter your password.");
      return;
    }
    if (!supabase) {
      setError("The backend is not configured.");
      return;
    }
    setBusy(true);
    try {
      const { error: signError } = await supabase.auth.signInWithPassword({
        email: email.trim().toLowerCase(),
        password,
        ...(captchaToken ? { options: { captchaToken } } : {})
      });
      if (signError) {
        setError("Those details did not match an account.");
        setCaptchaReset((v) => v + 1);
        return;
      }
      await proceedAfterPassword();
    } finally {
      setBusy(false);
    }
  }

  async function verify(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    if (!supabase) return;
    if (!/^\d{6}$/.test(code.trim())) {
      setError("Enter the 6 digit code from your authenticator app.");
      return;
    }
    setBusy(true);
    try {
      const { error: verifyError } = await supabase.auth.mfa.challengeAndVerify({ factorId, code: code.trim() });
      if (verifyError) {
        setError("That code was not accepted. Wait for a new code and try again.");
        setCode("");
        return;
      }
      // Make sure the new (aal2) tokens are in the cookies before the server checks them on the next page.
      await supabase.auth.refreshSession();
      await session.refreshAccount();
      await supabase.auth.getSession();
      // Give the browser a moment to write the new cookies, otherwise the server still sees the old level and bounces back here.
      await new Promise((resolve) => setTimeout(resolve, 800));
      window.location.assign(next);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-md px-4 py-12 sm:px-6 sm:py-16">
      <div className="flex flex-col gap-5 rounded-3xl bg-subtle/50 p-6 sm:p-8">
        <div className="flex items-center gap-3">
          {step === "password" ? <KeyRound className="size-6 text-primary" aria-hidden /> : <ShieldCheck className="size-6 text-primary" aria-hidden />}
          <h1 className="font-display text-h2 font-extrabold text-ink">Admin sign in</h1>
        </div>

        {params.get("denied") && (
          <Notice tone="danger" title="Not an administrator">
            That account does not have admin access.
          </Notice>
        )}

        {step === "password" && (
          <form onSubmit={signIn} noValidate className="flex flex-col gap-3.5">
            <TextField label="Email" type="email" autoComplete="username" inputClassName="!border-0 !bg-surface !rounded-xl focus-visible:!ring-ink/15" value={email} onChange={(e) => setEmail(e.target.value)} required />
            <TextField label="Password" type="password" autoComplete="current-password" inputClassName="!border-0 !bg-surface !rounded-xl focus-visible:!ring-ink/15" value={password} onChange={(e) => setPassword(e.target.value)} required />
            <CaptchaField onToken={setCaptchaToken} resetKey={captchaReset} />
            {error && <p role="alert" className="text-body-sm font-medium text-danger">{error}</p>}
            <Button type="submit" className="rounded-full" loading={busy} disabled={busy}>Continue</Button>
          </form>
        )}

        {step === "enroll" && enroll && (
          <form onSubmit={verify} noValidate className="flex flex-col gap-3.5">
            <p className="text-body-sm text-ink">
              Scan this code with your authenticator app, or copy the key below.
            </p>
            {/* The QR image comes from Supabase as an SVG data URL. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={enroll.qr} alt="Authenticator QR code" className="mx-auto size-44 rounded-2xl bg-white p-3" />
            <p className="break-all rounded-xl bg-surface p-2.5 text-center font-mono text-caption text-ink">{enroll.secret}</p>
            <TextField label="6 digit code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} inputClassName="!border-0 !bg-surface !rounded-xl focus-visible:!ring-ink/15" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} />
            {error && <p role="alert" className="text-body-sm font-medium text-danger">{error}</p>}
            <Button type="submit" className="rounded-full" loading={busy} disabled={busy}>Finish setup</Button>
          </form>
        )}

        {step === "code" && (
          <form onSubmit={verify} noValidate className="flex flex-col gap-3.5">
            <p className="text-body-sm text-ink">Enter your 6-digit authenticator code.</p>
            <TextField label="6 digit code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} autoFocus inputClassName="!border-0 !bg-surface !rounded-xl focus-visible:!ring-ink/15" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} />
            {error && <p role="alert" className="text-body-sm font-medium text-danger">{error}</p>}
            <Button type="submit" className="rounded-full" loading={busy} disabled={busy}>Verify & open</Button>
          </form>
        )}
      </div>
    </div>
  );
}

export default function AdminLoginPage() {
  return (
    <Suspense fallback={null}>
      <AdminLogin />
    </Suspense>
  );
}
