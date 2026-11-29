"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";

/**
 * Gives instant (< 16ms) hairline visual feedback on internal link clicks and filter/search
 * transitions while Next.js streams the next route or query update.
 */
export function TopNavProgress() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const routeKey = `${pathname}?${searchParams?.toString() ?? ""}`;

  const [active, setActive] = useState(false);
  const [percent, setPercent] = useState(0);
  const prevKeyRef = useRef(routeKey);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const clearRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const stop = () => {
    if (timerRef.current) clearInterval(timerRef.current);
    if (clearRef.current) clearTimeout(clearRef.current);
    timerRef.current = null;
    clearRef.current = null;
  };

  useEffect(() => {
    if (prevKeyRef.current !== routeKey) {
      prevKeyRef.current = routeKey;
      stop();
      setPercent(100);
      clearRef.current = setTimeout(() => {
        setActive(false);
        setPercent(0);
      }, 180);
    }
  }, [routeKey]);

  useEffect(() => {
    const start = () => {
      stop();
      setActive(true);
      setPercent(24);
      timerRef.current = setInterval(() => {
        setPercent((p) => (p < 88 ? p + Math.max(2, (90 - p) * 0.12) : p));
      }, 120);
      // Safety cutoff in case navigation is aborted by a fast re-click or identical target
      clearRef.current = setTimeout(() => {
        stop();
        setActive(false);
        setPercent(0);
      }, 12000);
    };

    const onClick = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
        return;
      }
      const target = (event.target as Element | null)?.closest("a");
      if (!target) return;
      if (target.target && target.target !== "_self") return;
      if (target.hasAttribute("download")) return;
      const rawHref = target.getAttribute("href");
      if (!rawHref || rawHref.startsWith("#") || rawHref.startsWith("mailto:") || rawHref.startsWith("tel:")) return;

      try {
        const dest = new URL(target.href, window.location.origin);
        if (dest.origin !== window.location.origin) return;
        const nextKey = `${dest.pathname}${dest.search}`;
        const curKey = `${window.location.pathname}${window.location.search}`;
        if (nextKey === curKey) return;
        start();
      } catch {
        /* ignore invalid URLs */
      }
    };

    document.addEventListener("click", onClick, true);
    return () => {
      document.removeEventListener("click", onClick, true);
      stop();
    };
  }, []);

  if (!active) return null;

  return (
    <div
      aria-hidden
      className="pointer-events-none fixed inset-x-0 top-0 z-[100] h-[2.5px] bg-transparent"
    >
      <div
        className="h-full bg-primary transition-[width,opacity] duration-150 ease-out"
        style={{ width: `${Math.min(100, Math.round(percent))}%` }}
      />
    </div>
  );
}
