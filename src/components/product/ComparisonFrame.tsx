"use client";

import { useEffect, useId, useState } from "react";
import type { ReactNode } from "react";
import { Check, ChevronDown } from "lucide-react";
import { classNames } from "@/lib/format";

/**
 * Responsive frame and "Show differences only" toggle for the Compare Similar table.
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

  const body = (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 text-body-sm">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          {subtitle && <span className="text-caption text-muted">{subtitle}</span>}
          {guide && (
            <a
              href={guide.href}
              className="text-caption font-medium text-ink underline decoration-line-strong underline-offset-4 hover:decoration-ink"
            >
              Read the {guide.label}
            </a>
          )}
        </div>
        {differentRows > 0 && (
          <button
            type="button"
            aria-pressed={differencesOnly}
            onClick={() => setDifferencesOnly((value) => !value)}
            className={classNames(
              "ml-auto inline-flex min-h-9 items-center gap-2 rounded-full border-0 px-3 py-1 text-caption font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2",
              differencesOnly
                ? ""
                : "bg-subtle/70 text-ink hover:bg-[var(--pm-paper-soft)]"
            )}
            style={
              differencesOnly
                ? {
                    backgroundColor: "var(--pm-paper-tint)",
                    color: "var(--pm-paper-ink)"
                  }
                : undefined
            }
          >
            <span
              aria-hidden
              className={classNames(
                "flex size-3.5 items-center justify-center rounded-full transition-colors",
                differencesOnly ? "bg-primary text-onprimary" : "bg-surface text-muted"
              )}
            >
              {differencesOnly && <Check className="size-2.5" strokeWidth={3} />}
            </span>
            Differences only ({differentRows})
          </button>
        )}
      </div>
      <div className={differencesOnly ? "[&_[data-same]]:hidden" : undefined}>{children}</div>
    </>
  );

  if (embedded) {
    return <div>{body}</div>;
  }

  return (
    <div>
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
