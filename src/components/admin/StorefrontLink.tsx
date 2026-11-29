"use client";

import { useEffect, useState } from "react";
import { SITE_URL } from "@/lib/config";

/**
 * Links from Admin back to the Storefront cleanly on both single-host local dev
 * and split Storefront/Admin Cloudflare Workers without hydration mismatches.
 */
export function StorefrontLink({
  href,
  children,
  className,
  target = "_blank",
  title,
  "aria-label": ariaLabel
}: {
  href: string;
  children: React.ReactNode;
  className?: string;
  target?: "_blank" | "_self";
  title?: string;
  "aria-label"?: string;
}) {
  const normalized = href.startsWith("/") ? href : `/${href}`;
  const [resolved, setResolved] = useState(normalized);

  useEffect(() => {
    const host = window.location.hostname;
    if (host === "localhost" || host === "127.0.0.1") {
      setResolved(normalized);
      return;
    }
    const base = SITE_URL?.replace(/\/$/, "");
    if (!base) return;
    try {
      if (new URL(base).origin !== window.location.origin) {
        setResolved(`${base}${normalized}`);
      }
    } catch {
      /* ignore invalid SITE_URL */
    }
  }, [normalized]);

  return (
    <a
      href={resolved}
      target={target}
      rel={target === "_blank" ? "noopener noreferrer" : undefined}
      title={title}
      aria-label={ariaLabel}
      className={className}
    >
      {children}
    </a>
  );
}
