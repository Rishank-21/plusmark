"use client";

import { useEffect, useRef } from "react";
import { applyLiveCatalog, type LiveCatalog } from "@/lib/catalog";
import { fetchLiveCatalogBrowser } from "@/lib/backend/browser-catalog";

export function LiveCatalogHydrator({ live }: { live: LiveCatalog | null }) {
  const lastSyncRef = useRef(0);

  if (live) {
    applyLiveCatalog(live);
  }

  useEffect(() => {
    if (live) {
      applyLiveCatalog(live);
    }
    lastSyncRef.current = Date.now();
    void fetchLiveCatalogBrowser();

    const onFocusOrVisible = () => {
      if (document.visibilityState === "hidden") return;
      const now = Date.now();
      if (now - lastSyncRef.current < 5 * 60_000) return;
      lastSyncRef.current = now;
      void fetchLiveCatalogBrowser();
    };

    document.addEventListener("visibilitychange", onFocusOrVisible);
    window.addEventListener("focus", onFocusOrVisible);
    return () => {
      document.removeEventListener("visibilitychange", onFocusOrVisible);
      window.removeEventListener("focus", onFocusOrVisible);
    };
  }, [live]);

  return null;
}
