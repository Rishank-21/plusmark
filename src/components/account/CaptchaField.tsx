"use client";

import { useEffect, useRef, useState } from "react";
import Script from "next/script";
import { TURNSTILE_SITE_KEY } from "@/lib/supabase/config";

interface TurnstileApi {
  render: (
    container: HTMLElement,
    options: {
      sitekey: string;
      callback: (token: string) => void;
      "expired-callback"?: () => void;
      "error-callback"?: (errorCode?: string) => boolean | void;
      theme?: "light" | "dark" | "auto";
    }
  ) => string;
  reset?: (widgetId: string) => void;
  remove: (widgetId: string) => void;
}

declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

/** Cloudflare Turnstile, rendered only when a site key is configured. */
export function CaptchaField({ onToken, resetKey = 0 }: { onToken: (token: string | null) => void; resetKey?: number }) {
  const container = useRef<HTMLDivElement>(null);
  const widgetId = useRef<string | null>(null);
  const tokenHandler = useRef(onToken);
  const [loaded, setLoaded] = useState(false);
  const [errorCode, setErrorCode] = useState<string | null>(null);

  tokenHandler.current = onToken;

  // On client-side navigation (e.g. / -> /login), api.js may already be loaded on window.
  useEffect(() => {
    if (typeof window !== "undefined" && window.turnstile) {
      setLoaded(true);
    }
  }, []);

  useEffect(() => {
    if (!loaded || !TURNSTILE_SITE_KEY || !container.current || !window.turnstile || widgetId.current) return;
    setErrorCode(null);
    try {
      widgetId.current = window.turnstile.render(container.current, {
        sitekey: TURNSTILE_SITE_KEY,
        callback: (token) => {
          setErrorCode(null);
          tokenHandler.current(token);
        },
        "expired-callback": () => tokenHandler.current(null),
        "error-callback": (code) => {
          tokenHandler.current(null);
          const clean = code ? String(code) : "unknown";
          setErrorCode(clean);
          // Stop retry loops on permanent configuration errors such as invalid domain (110200).
          return clean === "110200" || clean.startsWith("110");
        },
        theme: "light"
      });
    } catch {
      tokenHandler.current(null);
      setErrorCode("render_error");
    }

    return () => {
      if (widgetId.current && window.turnstile) {
        try {
          window.turnstile.remove(widgetId.current);
        } catch {
          // Ignore teardown errors if the container was already detached.
        }
        widgetId.current = null;
      }
    };
  }, [loaded]);

  useEffect(() => {
    if (resetKey === 0) return;
    setErrorCode(null);
    tokenHandler.current(null);
    if (widgetId.current && window.turnstile) {
      window.turnstile.reset?.(widgetId.current);
    }
  }, [resetKey]);

  if (!TURNSTILE_SITE_KEY) return null;

  const isDomainError = errorCode === "110200";

  return (
    <div className="min-h-[65px] space-y-1.5">
      <Script
        src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit"
        strategy="afterInteractive"
        onReady={() => setLoaded(true)}
        onError={() => {
          tokenHandler.current(null);
          setErrorCode("script_blocked");
        }}
      />
      <div ref={container} />
      {errorCode && (
        <p className="text-caption text-danger" role="alert">
          {isDomainError
            ? "Security check is not enabled for this domain (Turnstile 110200)."
            : errorCode === "script_blocked"
              ? "Security check script could not load. Disable ad-blockers or refresh and try again."
              : `Security check could not load (error ${errorCode}). Refresh and try again.`}
        </p>
      )}
    </div>
  );
}
