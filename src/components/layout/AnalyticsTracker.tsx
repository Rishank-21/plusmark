"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { trackStoreEvent } from "@/lib/analytics";

/** Fires a lightweight, non-blocking page_view beacon on storefront route changes. */
export function AnalyticsTracker() {
  const pathname = usePathname();
  const lastRef = useRef<{ path: string; at: number } | null>(null);

  useEffect(() => {
    if (!pathname) return;
    if (pathname === "/admin" || pathname.startsWith("/admin/")) return;
    const now = Date.now();
    // Deduplicate React StrictMode double-effect mounts within 1.5s.
    if (lastRef.current && lastRef.current.path === pathname && now - lastRef.current.at < 1500) {
      return;
    }
    lastRef.current = { path: pathname, at: now };
    trackStoreEvent({ eventType: "page_view", path: pathname });
  }, [pathname]);

  return null;
}
