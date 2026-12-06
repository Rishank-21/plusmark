"use client";

import { useSyncExternalStore } from "react";
import { getCatalogRevision, subscribeCatalog } from "@/lib/catalog";

/** Re-renders client storefront components whenever live catalog data hydrates or refreshes. */
export function useCatalogRevision(): number {
  return useSyncExternalStore(subscribeCatalog, getCatalogRevision, getCatalogRevision);
}
