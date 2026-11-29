"use client";

import { useRef } from "react";
import { applyLiveCatalog, type LiveCatalog } from "@/lib/catalog";

/**
 * Gives the browser the same admin-published prices, visibility and new products the server just used,
 * before anything below it reads the catalogue. Skips on SSR where `ensureLiveCatalog()` already applied
 * the full catalog so compact browser props never strip PDP-only fields in server memory.
 */
export function LiveCatalogHydrator({ live }: { live: LiveCatalog | null }) {
  const applied = useRef<LiveCatalog | null>(null);
  if (typeof window !== "undefined" && live && applied.current !== live) {
    applyLiveCatalog(live);
    applied.current = live;
  }
  return null;
}
