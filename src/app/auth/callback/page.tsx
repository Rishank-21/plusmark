"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { CheckCircle2, Loader2 } from "lucide-react";
import type { EmailOtpType } from "@supabase/supabase-js";
import { ButtonLink } from "@/components/ui/Button";
import { Notice } from "@/components/ui/States";
import { claimMyGuestHistory } from "@/lib/supabase/account";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { safeNextPath } from "@/lib/validation";

const EMAIL_OTP_TYPES = new Set<EmailOtpType>([
  "signup",
  "invite",
  "magiclink",
  "recovery",
  "email_change",
  "email"
]);

function AuthCallbackRunner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [status, setStatus] = useState<"working" | "error">("working");
  const [message, setMessage] = useState("Finishing sign-in and linking any past Plusmark orders…");

  useEffect(() => {
    let alive = true;
    const supabase = getSupabaseBrowserClient();
    if (!supabase) {
      setStatus("error");
      setMessage("Account service is not configured for this build.");
      return;
    }

    const code = searchParams.get("code");
    const tokenHash = searchParams.get("token_hash");
    const typeParam = searchParams.get("type");
    const errorDescription = searchParams.get("error_description") ?? searchParams.get("error");
    const fallback = typeParam === "recovery" ? "/reset-password" : "/account";
    const next = safeNextPath(searchParams.get("next"), fallback);

    if (errorDescription) {
      setStatus("error");
      setMessage(errorDescription);
      return;
    }

    (async () => {
      try {
        if (code) {
          const { error } = await supabase.auth.exchangeCodeForSession(code);
          if (error) throw error;
        } else if (tokenHash && typeParam && EMAIL_OTP_TYPES.has(typeParam as EmailOtpType)) {
          const { error } = await supabase.auth.verifyOtp({
            type: typeParam as EmailOtpType,
            token_hash: tokenHash
          });
          if (error) throw error;
        } else {
          // Implicit or auto-detected session in URL hash
          await supabase.auth.getSession();
        }

        await claimMyGuestHistory().catch(() => 0);

        if (!alive) return;
        router.replace(next);
      } catch (err) {
        if (!alive) return;
        setStatus("error");
        setMessage(
          err instanceof Error && err.message
            ? err.message
            : "This verification or sign-in link has expired or already been used."
        );
      }
    })();

    return () => {
      alive = false;
    };
  }, [router, searchParams]);

  return (
    <main className="mx-auto flex min-h-[60vh] w-full max-w-lg flex-col items-center justify-center px-6 py-16 text-center">
      {status === "working" ? (
        <div className="flex flex-col items-center gap-4" role="status" aria-live="polite">
          <Loader2 className="size-8 animate-spin text-primary" aria-hidden />
          <h1 className="font-display text-h3 font-bold text-ink">Signing you in…</h1>
          <p className="text-body-sm text-muted">{message}</p>
        </div>
      ) : (
        <div className="w-full text-left">
          <Notice tone="warning" title="Verification link could not be completed">
            {message}
          </Notice>
          <div className="mt-5 flex flex-wrap gap-3">
            <ButtonLink href="/login">Go to sign in</ButtonLink>
            <Link
              href="/forgot-password"
              className="inline-flex h-10 items-center px-3 text-body-sm font-medium text-muted underline-offset-4 hover:text-ink hover:underline"
            >
              Reset password
            </Link>
          </div>
        </div>
      )}
    </main>
  );
}

export default function AuthCallbackPage() {
  return (
    <Suspense
      fallback={
        <main className="mx-auto flex min-h-[60vh] w-full max-w-lg flex-col items-center justify-center px-6 py-16 text-center">
          <CheckCircle2 className="size-8 text-primary" aria-hidden />
          <p className="mt-3 text-body-sm text-muted">Verifying your link…</p>
        </main>
      }
    >
      <AuthCallbackRunner />
    </Suspense>
  );
}
