"use client";

import { useEffect, useRef } from "react";

/**
 * Runs `load` immediately on mount and again when returning to a visible tab
 * (throttled by `minIntervalMs`) so storefront changes saved in Admin appear immediately.
 */
export function useTabResync(load: (isAlive: () => boolean) => void | Promise<void>, minIntervalMs = 4000) {
  const loadRef = useRef(load);
  loadRef.current = load;

  useEffect(() => {
    let alive = true;
    let lastAt = Date.now();
    const isAlive = () => alive;

    void loadRef.current(isAlive);

    const onReturn = () => {
      if (document.visibilityState === "hidden") return;
      const now = Date.now();
      if (now - lastAt < minIntervalMs) return;
      lastAt = now;
      void loadRef.current(isAlive);
    };

    document.addEventListener("visibilitychange", onReturn);
    window.addEventListener("focus", onReturn);
    return () => {
      alive = false;
      document.removeEventListener("visibilitychange", onReturn);
      window.removeEventListener("focus", onReturn);
    };
  }, [minIntervalMs]);
}
