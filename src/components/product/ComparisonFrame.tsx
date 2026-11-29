"use client";

import { useEffect, useId, useRef, useState } from "react";
import type { ReactNode } from "react";
import { Check, ChevronDown } from "lucide-react";
import { classNames } from "@/lib/format";

/**
 * The table itself is rendered on the server; this wrapper provides a clean
 * collapsed-by-default disclosure row and the "differences only" filter.
 */
export function ComparisonFrame({
  differentRows,
  subtitle,
  guide,
  embedded = false,
  children
}: {
  differentRows: number;
  subtitle?: string;
  guide?: { href: string; label: string } | null;
  embedded?: boolean;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(embedded);
  const [differencesOnly, setDifferencesOnly] = useState(false);
  const [scrolls, setScrolls] = useState(false);
  const frameRef = useRef<HTMLDivElement>(null);
  const panelId = useId();

  useEffect(() => {
    if (embedded) return;
    const syncHash = () => {
      if (window.location.hash === "#compare-similar") setOpen(true);
    };
    syncHash();
    window.addEventListener("hashchange", syncHash);
    return () => window.removeEventListener("hashchange", syncHash);
  }, [embedded]);

  useEffect(() => {
    if (!open && !embedded) return;
    const scroller = frameRef.current?.querySelector<HTMLElement>(".overflow-x-auto");
    if (!scroller) return;
    const sync = () => setScrolls(scroller.scrollWidth > scroller.clientWidth + 1);
    sync();
    const observer = new ResizeObserver(sync);
    observer.observe(scroller);
    return () => observer.disconnect();
  }, [open, embedded]);

  if (differentRows === 0) return <>{children}</>;

  const body = (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 text-body-sm">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          {subtitle && <span className="text-caption text-muted">{subtitle}</span>}
          {scrolls && <p className="text-caption text-muted">Swipe sideways to see every board.</p>}
          {guide && (
            <a
              href={guide.href}
              className="text-caption font-medium text-ink underline decoration-line-strong underline-offset-4 hover:decoration-ink"
            >
              Read the {guide.label}
            </a>
          )}
        </div>
        <button
          type="button"
          aria-pressed={differencesOnly}
          onClick={() => setDifferencesOnly((value) => !value)}
          className="ml-auto inline-flex min-h-10 items-center gap-2 rounded-sm text-body-sm font-medium text-ink-soft hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-surface lg:min-h-8"
        >
          <span
            aria-hidden
            className={classNames(
              "flex size-4 items-center justify-center rounded-[4px] border transition-colors",
              differencesOnly ? "border-primary bg-primary text-onprimary" : "border-line-strong bg-surface"
            )}
          >
            {differencesOnly && <Check className="size-3" strokeWidth={3} />}
          </span>
          Show differences only
          <span className="tabular text-muted">({differentRows})</span>
        </button>
      </div>
      <div className={differencesOnly ? "[&_tbody_tr[data-same]]:hidden" : undefined}>{children}</div>
    </>
  );

  if (embedded) {
    return <div ref={frameRef}>{body}</div>;
  }

  return (
    <div ref={frameRef}>
      <h2 id="compare-similar-heading">
        <button
          type="button"
          aria-expanded={open}
          aria-controls={panelId}
          onClick={() => setOpen((prev) => !prev)}
          className="group flex w-full items-center justify-between gap-4 py-5 text-left"
        >
          <span className="flex min-w-0 flex-col gap-0.5 sm:flex-row sm:items-baseline sm:gap-3">
            <span className="shrink-0 font-display text-body font-semibold text-ink sm:text-[1.125rem]">
              Compare with similar products
            </span>
            {subtitle && <span className="truncate text-caption text-muted">{subtitle}</span>}
          </span>
          <ChevronDown
            className={classNames(
              "size-4 shrink-0 text-muted transition-transform duration-200 group-hover:text-ink",
              open && "rotate-180"
            )}
            aria-hidden
          />
        </button>
      </h2>

      <div id={panelId} hidden={!open} className="pb-8 lg:pb-12">
        {body}
      </div>
    </div>
  );
}
