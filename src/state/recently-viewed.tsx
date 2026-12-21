"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { getProduct, isStorefrontListed, products } from "@/lib/catalog";
import { STORAGE_KEYS } from "@/lib/config";
import { mergeRecentSlugs, scoreClientRecommendations } from "@/lib/recommendations";
import { readJson, writeJson } from "@/lib/storage";
import {
  clearMyProductViews,
  fetchPersonalizedRecommendations,
  recordProductView
} from "@/lib/supabase/account";
import { useSession } from "@/state/session";
import type { Product } from "@/types";

interface RecentlyViewedContextValue {
  recentlyViewedSlugs: string[];
  recentlyViewedProducts: Product[];
  recommendedProducts: Product[];
  hydrated: boolean;
  signedIn: boolean;
  isPersonalized: boolean;
  recordView: (slug: string) => void;
  clearHistory: () => Promise<void>;
}

const RecentlyViewedContext = createContext<RecentlyViewedContextValue | null>(null);

/**
 * YouTube / Amazon style browsing memory & personalized recommendation engine.
 * - Logged-in users sync views & receive Postgres graph + co-purchase + affinity recommendations.
 * - Guests keep up to 24 recent views in localStorage and merge cleanly on sign-in.
 * - Sign-out wipes both UI state and local guest storage for shared-device privacy.
 */
export function RecentlyViewedProvider({ children }: { children: React.ReactNode }) {
  const session = useSession();
  const [recentSlugs, setRecentSlugs] = useState<string[]>([]);
  const [dbRecommendedSlugs, setDbRecommendedSlugs] = useState<string[]>([]);
  const [hydrated, setHydrated] = useState(false);

  const recentRef = useRef<string[]>([]);
  const previousUser = useRef<string | null>(null);
  const syncedThisSession = useRef<Set<string>>(new Set());

  const commitRecent = useCallback((next: string[] | ((curr: string[]) => string[])) => {
    setRecentSlugs((curr) => {
      const value = typeof next === "function" ? (next as (c: string[]) => string[])(curr) : next;
      recentRef.current = value;
      return value;
    });
  }, []);

  useEffect(() => {
    const stored = readJson<string[]>(STORAGE_KEYS.recentlyViewed, []);
    const valid = stored.filter((slug) => Boolean(getProduct(slug)));
    recentRef.current = valid;
    setRecentSlugs(valid);
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (hydrated && !session.user) {
      writeJson(STORAGE_KEYS.recentlyViewed, recentSlugs);
    }
  }, [recentSlugs, hydrated, session.user]);

  useEffect(() => {
    if (!hydrated) return;
    const userId = session.user?.id ?? null;

    if (!userId) {
      if (previousUser.current) {
        previousUser.current = null;
        syncedThisSession.current.clear();
        commitRecent([]);
        setDbRecommendedSlugs([]);
        try {
          window.localStorage.removeItem(STORAGE_KEYS.recentlyViewed);
        } catch {
          /* ignore */
        }
      }
      return;
    }

    if (previousUser.current === userId) return;
    previousUser.current = userId;
    let alive = true;

    void (async () => {
      const guestSlugs = [...recentRef.current];
      // Replay guest views oldest -> newest so the newest stays most recent in Postgres
      for (const slug of [...guestSlugs].reverse()) {
        syncedThisSession.current.add(slug);
        await recordProductView(slug);
      }

      const remote = await fetchPersonalizedRecommendations(16);
      if (!alive) return;

      if (remote && (remote.recentlyViewed.length > 0 || remote.recommended.length > 0)) {
        const mergedRecent = mergeRecentSlugs(guestSlugs, remote.recentlyViewed).filter((s) => Boolean(getProduct(s)));
        commitRecent(mergedRecent);
        setDbRecommendedSlugs(remote.recommended.filter((s) => Boolean(getProduct(s))));
      }

      try {
        window.localStorage.removeItem(STORAGE_KEYS.recentlyViewed);
      } catch {
        /* ignore */
      }
    })();

    return () => {
      alive = false;
    };
  }, [hydrated, session.user?.id, commitRecent]);

  const recordView = useCallback(
    (slug: string) => {
      const clean = slug.trim();
      if (!clean || !getProduct(clean)) return;

      commitRecent((curr) => mergeRecentSlugs([clean], curr));

      if (!session.user) return;
      if (syncedThisSession.current.has(clean)) return;
      syncedThisSession.current.add(clean);

      void (async () => {
        await recordProductView(clean);
        const refreshed = await fetchPersonalizedRecommendations(16);
        if (refreshed && refreshed.recommended.length > 0) {
          setDbRecommendedSlugs(refreshed.recommended.filter((s) => Boolean(getProduct(s))));
        }
      })();
    },
    [session.user, commitRecent]
  );

  const clearHistory = useCallback(async () => {
    commitRecent([]);
    setDbRecommendedSlugs([]);
    syncedThisSession.current.clear();
    try {
      window.localStorage.removeItem(STORAGE_KEYS.recentlyViewed);
    } catch {
      /* ignore */
    }
    if (session.user) {
      await clearMyProductViews();
    }
  }, [session.user, commitRecent]);

  const recentlyViewedProducts = useMemo(
    () => recentSlugs.map((s) => getProduct(s)).filter((p): p is Product => Boolean(p && isStorefrontListed(p))),
    [recentSlugs]
  );

  const recommendedProducts = useMemo(() => {
    if (dbRecommendedSlugs.length > 0) {
      const fromDb = dbRecommendedSlugs
        .map((s) => getProduct(s))
        .filter((p): p is Product => Boolean(p && isStorefrontListed(p)));
      if (fromDb.length >= 4) return fromDb.slice(0, 12);

      const fallback = scoreClientRecommendations({
        viewedProducts: recentlyViewedProducts,
        allProducts: products,
        excludeSlugs: fromDb.map((p) => p.slug),
        limit: 12 - fromDb.length
      });
      return [...fromDb, ...fallback];
    }

    return scoreClientRecommendations({
      viewedProducts: recentlyViewedProducts,
      allProducts: products,
      limit: 12
    });
  }, [dbRecommendedSlugs, recentlyViewedProducts]);

  const value = useMemo<RecentlyViewedContextValue>(
    () => ({
      recentlyViewedSlugs: recentSlugs,
      recentlyViewedProducts,
      recommendedProducts,
      hydrated,
      signedIn: Boolean(session.user),
      isPersonalized: recentlyViewedProducts.length > 0 || dbRecommendedSlugs.length > 0,
      recordView,
      clearHistory
    }),
    [
      recentSlugs,
      recentlyViewedProducts,
      recommendedProducts,
      hydrated,
      session.user,
      dbRecommendedSlugs.length,
      recordView,
      clearHistory
    ]
  );

  return <RecentlyViewedContext.Provider value={value}>{children}</RecentlyViewedContext.Provider>;
}

const NOOP_RECENTLY_VIEWED: RecentlyViewedContextValue = {
  recentlyViewedSlugs: [],
  recentlyViewedProducts: [],
  recommendedProducts: [],
  hydrated: false,
  signedIn: false,
  isPersonalized: false,
  recordView: () => {},
  clearHistory: async () => {}
};

export function useRecentlyViewed(): RecentlyViewedContextValue {
  return useContext(RecentlyViewedContext) ?? NOOP_RECENTLY_VIEWED;
}
