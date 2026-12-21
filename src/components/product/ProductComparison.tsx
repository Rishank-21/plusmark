"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useStorefrontTheme } from "@/components/layout/StorefrontThemeProvider";
import { ComparisonFrame } from "@/components/product/ComparisonFrame";
import { ProductImage } from "@/components/ui/ProductImage";
import { fetchRelationsBrowser } from "@/lib/backend/browser-catalog";
import { useCatalogRevision } from "@/lib/backend/use-catalog-revision";
import { computeComparisonModel } from "@/lib/compare";
import { classNames } from "@/lib/format";

export function ProductComparison({
  slug,
  pickedSlugs,
  embedded = false
}: {
  slug: string;
  pickedSlugs?: string[];
  embedded?: boolean;
}) {
  const { mode } = useStorefrontTheme();
  const rev = useCatalogRevision();
  const [livePickedSlugs, setLivePickedSlugs] = useState<string[] | undefined>(pickedSlugs);

  useEffect(() => {
    setLivePickedSlugs(pickedSlugs);
  }, [pickedSlugs]);

  useEffect(() => {
    let cancelled = false;
    void fetchRelationsBrowser(slug, 6).then((rel) => {
      if (!cancelled && rel) {
        setLivePickedSlugs(rel.compare);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [slug]);

  const model = useMemo(
    () => computeComparisonModel(slug, livePickedSlugs, { listedOnly: true }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [slug, livePickedSlugs, rev]
  );

  if (!model) return null;

  const { current, columns, rows, differentRows, peerNames, guide } = model;

  const frame = (
    <ComparisonFrame
      differentRows={differentRows}
      subtitle={`Side-by-side specs with ${peerNames}`}
      guide={guide}
      embedded={embedded}
    >
      {/* Desktop & Tablet: 100% container-fitted table with zero horizontal overflow */}
      <div className="hidden overflow-hidden rounded-2xl bg-surface md:block">
        <table className="w-full table-fixed border-collapse text-left">
          <caption className="sr-only">
            Side-by-side comparison of the {current.name}, {peerNames}
          </caption>
          <colgroup>
            <col className="w-[9.5rem] lg:w-[11rem]" />
            {columns.map((entry) => (
              <col key={entry.slug} />
            ))}
          </colgroup>
          <thead>
            <tr>
              <th
                scope="col"
                className="p-3 align-bottom text-[0.6875rem] font-semibold uppercase tracking-[0.08em] text-muted lg:p-4"
              >
                Specification
              </th>
              {columns.map((entry, index) => (
                <th
                  key={entry.slug}
                  scope="col"
                  className={classNames(
                    "p-3 align-top lg:p-4",
                    index === 0 ? "rounded-t-2xl bg-primary-soft/25" : "bg-surface"
                  )}
                >
                  <div className="flex min-w-0 flex-col gap-2">
                    <div
                      className={classNames(
                        "flex aspect-[4/3] max-h-28 w-full items-center justify-center overflow-hidden rounded-xl p-1.5 lg:max-h-32",
                        mode === "dark" ? "bg-white" : "bg-subtle/30"
                      )}
                    >
                      <ProductImage
                        asset={entry.image}
                        name={entry.name}
                        categoryId={entry.categoryId}
                        sizes="(min-width: 1024px) 200px, 160px"
                        preset="thumb"
                        className={classNames(
                          "h-full w-full object-contain",
                          mode !== "dark" && "mix-blend-multiply"
                        )}
                      />
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {index === 0 && (
                        <span
                          className="rounded-full px-2 py-0.5 text-[0.625rem] font-semibold tracking-tight"
                          style={{
                            backgroundColor: "var(--pm-paper-tint)",
                            color: "var(--pm-paper-ink)"
                          }}
                        >
                          This product
                        </span>
                      )}
                      <span className="truncate rounded-full bg-subtle/75 px-2 py-0.5 text-[0.625rem] font-medium text-ink-soft">
                        {entry.series ?? entry.categoryName}
                      </span>
                    </div>
                    <Link
                      href={entry.url}
                      prefetch={false}
                      className="line-clamp-2 font-display text-[0.875rem] font-semibold leading-snug text-ink underline-offset-4 hover:underline"
                    >
                      {entry.name}
                    </Link>
                    <Link
                      href={entry.url}
                      prefetch={false}
                      className="inline-flex w-fit items-center text-[0.75rem] font-semibold text-primary hover:underline"
                    >
                      View details
                    </Link>
                  </div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-line/50">
            {rows.map((row) => (
              <tr key={row.key} data-same={row.same ? "true" : undefined} className="odd:bg-subtle/20">
                <th
                  scope="row"
                  className="p-3 text-left text-[0.75rem] font-medium leading-snug text-muted lg:p-3.5 lg:text-[0.8125rem]"
                >
                  {row.label}
                </th>
                {row.values.map((value, index) => {
                  const differs = !row.same && index > 0;
                  return (
                    <td
                      key={columns[index].slug}
                      className={classNames(
                        "break-words p-3 align-top text-[0.8125rem] leading-relaxed lg:p-3.5",
                        index === 0 ? "bg-primary-soft/20 font-medium text-ink" : "text-ink-soft",
                        differs && "bg-subtle/50"
                      )}
                    >
                      {value === null ? (
                        <span className="text-muted">—</span>
                      ) : (
                        <>
                          {differs && (
                            <span
                              aria-hidden
                              className="mr-1.5 inline-block size-1.5 rounded-full bg-primary align-middle"
                            />
                          )}
                          {value}
                        </>
                      )}
                      {differs && <span className="sr-only"> (differs from this product)</span>}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Mobile: Borderless stacked comparison cards (100% screen-fit, zero horizontal overflow) */}
      <div className="flex flex-col gap-3 md:hidden">
        <div className="grid grid-cols-2 gap-2">
          {columns.map((entry, index) => (
            <Link
              key={entry.slug}
              href={entry.url}
              prefetch={false}
              className={classNames(
                "flex min-w-0 flex-col gap-1.5 rounded-2xl p-2.5 transition-colors",
                index === 0 ? "bg-primary-soft/30" : "bg-surface"
              )}
            >
              <div
                className={classNames(
                  "flex aspect-[4/3] h-20 w-full items-center justify-center overflow-hidden rounded-xl p-1",
                  mode === "dark" ? "bg-white" : "bg-subtle/30"
                )}
              >
                <ProductImage
                  asset={entry.image}
                  name={entry.name}
                  categoryId={entry.categoryId}
                  sizes="140px"
                  preset="thumb"
                  className={classNames(
                    "h-full w-full object-contain",
                    mode !== "dark" && "mix-blend-multiply"
                  )}
                />
              </div>
              <div className="flex flex-wrap items-center gap-1">
                {index === 0 && (
                  <span
                    className="rounded-full px-2 py-0.5 text-[0.5625rem] font-semibold"
                    style={{
                      backgroundColor: "var(--pm-paper-tint)",
                      color: "var(--pm-paper-ink)"
                    }}
                  >
                    This item
                  </span>
                )}
                <span className="truncate text-[0.625rem] font-medium text-muted">
                  {entry.series ?? entry.categoryName}
                </span>
              </div>
              <p className="line-clamp-2 text-[0.75rem] font-semibold leading-snug text-ink">
                {entry.name}
              </p>
            </Link>
          ))}
        </div>

        {rows.map((row) => (
          <div
            key={row.key}
            data-same={row.same ? "true" : undefined}
            className="rounded-2xl bg-surface p-3"
          >
            <div className="flex items-center justify-between gap-2 pb-2">
              <p className="text-[0.6875rem] font-semibold uppercase tracking-[0.06em] text-muted">
                {row.label}
              </p>
              {!row.same && (
                <span className="inline-flex items-center gap-1 text-[0.625rem] font-medium text-primary">
                  <span className="size-1.5 rounded-full bg-primary" aria-hidden />
                  Varies
                </span>
              )}
            </div>
            <div className="grid grid-cols-2 gap-2">
              {row.values.map((value, index) => {
                const entry = columns[index];
                const differs = !row.same && index > 0;
                return (
                  <div
                    key={entry.slug}
                    className={classNames(
                      "min-w-0 rounded-xl p-2",
                      index === 0
                        ? "bg-primary-soft/20"
                        : differs
                          ? "bg-subtle/65"
                          : "bg-subtle/35"
                    )}
                  >
                    <p className="truncate text-[0.625rem] font-medium text-muted">
                      {index === 0 ? "This product" : entry.name}
                    </p>
                    <p
                      className={classNames(
                        "mt-0.5 break-words text-[0.75rem] leading-snug",
                        value === null
                          ? "text-muted"
                          : index === 0
                            ? "font-semibold text-ink"
                            : "text-ink-soft"
                      )}
                    >
                      {value ?? "—"}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </ComparisonFrame>
  );

  if (embedded) {
    return (
      <div id="compare-similar" className="scroll-mt-24">
        {frame}
      </div>
    );
  }

  return (
    <section id="compare-similar" aria-labelledby="compare-similar-heading" className="pm-shell">
      {frame}
    </section>
  );
}
