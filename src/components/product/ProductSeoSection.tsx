import Link from "next/link";
import { ArrowUpRight, ChevronDown, HelpCircle, Search } from "lucide-react";
import type { ProductSeoFaqItem } from "@/lib/seo-keywords";

export function ProductSeoSection({
  productName,
  faqs,
  recommendedHubs,
  sizeLinks = [],
  colourLinks = [],
  searchTopics
}: {
  productName: string;
  faqs: ProductSeoFaqItem[];
  recommendedHubs: { slug: string; label: string }[];
  sizeLinks?: { href: string; label: string }[];
  colourLinks?: { href: string; label: string; hex?: string }[];
  searchTopics: string[];
}) {
  return (
    <section
      aria-label={`${productName} common questions and buying applications`}
      className="pm-shell border-t border-line/70 py-6 lg:py-12"
    >
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,0.9fr)] lg:gap-12">
        <div className="flex flex-col gap-3">
          <div className="flex items-center gap-2">
            <HelpCircle className="size-4 text-primary" aria-hidden />
            <h2 className="font-display text-h3 font-bold text-ink">
              Quick Answers — {productName}
            </h2>
          </div>
          <div className="divide-y divide-line/80 rounded-2xl border border-line bg-surface px-4 sm:px-6">
            {faqs.map((item) => (
              <details key={item.question} className="group py-3 sm:py-4">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-3 text-body-sm font-semibold text-ink">
                  <span>{item.question}</span>
                  <span className="text-caption font-normal text-muted group-open:hidden">+</span>
                  <span className="hidden text-caption font-normal text-muted group-open:inline">−</span>
                </summary>
                <p className="pt-2 text-caption leading-relaxed text-muted sm:text-body-sm">{item.answer}</p>
              </details>
            ))}
          </div>
        </div>

        <div className="flex flex-col gap-3.5 sm:gap-5">
          {sizeLinks.length > 0 && (
            <div className="rounded-2xl border border-line bg-surface p-4 sm:p-5">
              <p className="text-[0.6875rem] font-semibold uppercase tracking-wider text-muted sm:text-caption">
                Compare Sizes
              </p>
              <div className="mt-2.5 flex gap-1.5 overflow-x-auto pb-1 no-scrollbar sm:flex-wrap sm:overflow-visible sm:pb-0">
                {sizeLinks.map((sz) => (
                  <Link
                    key={sz.href}
                    href={sz.href}
                    className="shrink-0 rounded-full border border-line bg-page px-3 py-1 text-caption font-medium text-ink transition-colors hover:border-primary"
                  >
                    {sz.label}
                  </Link>
                ))}
              </div>
            </div>
          )}

          {colourLinks.length > 0 && (
            <div className="rounded-2xl border border-line bg-surface p-4 sm:p-5">
              <p className="text-[0.6875rem] font-semibold uppercase tracking-wider text-muted sm:text-caption">
                Colours
              </p>
              <div className="mt-2.5 flex gap-1.5 overflow-x-auto pb-1 no-scrollbar sm:flex-wrap sm:overflow-visible sm:pb-0">
                {colourLinks.map((col) => (
                  <Link
                    key={col.href}
                    href={col.href}
                    className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-line bg-page px-3 py-1 text-caption font-medium text-ink transition-colors hover:border-primary"
                  >
                    {col.hex && (
                      <span
                        className="size-2.5 rounded-full border border-black/15"
                        style={{ backgroundColor: col.hex }}
                        aria-hidden
                      />
                    )}
                    <span>{col.label}</span>
                  </Link>
                ))}
              </div>
            </div>
          )}

          {recommendedHubs.length > 0 && (
            <details className="group rounded-2xl border border-line bg-surface p-4 sm:p-5">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-2 text-[0.6875rem] font-semibold uppercase tracking-wider text-muted sm:text-caption">
                <span>Guides &amp; Factory Supply ({recommendedHubs.length + 2})</span>
                <ChevronDown className="size-4 transition-transform group-open:rotate-180" aria-hidden />
              </summary>
              <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-1">
                {recommendedHubs.map((hub) => (
                  <Link
                    key={hub.slug}
                    href={`/for/${hub.slug}`}
                    className="group/link flex items-center justify-between gap-2 rounded-xl bg-subtle/50 px-3.5 py-2 text-body-sm font-medium text-ink transition-colors hover:bg-subtle"
                  >
                    <span>{hub.label}</span>
                    <ArrowUpRight className="size-4 text-muted transition-transform group-hover/link:text-ink" aria-hidden />
                  </Link>
                ))}
                <Link
                  href="/guides/whiteboard-sizes-and-price-guide-india"
                  className="group/link flex items-center justify-between gap-2 rounded-xl bg-subtle/50 px-3.5 py-2 text-body-sm font-medium text-ink transition-colors hover:bg-subtle"
                >
                  <span>Size &amp; Surface Buying Guide</span>
                  <ArrowUpRight className="size-4 text-muted transition-transform group-hover/link:text-ink" aria-hidden />
                </Link>
                <Link
                  href="/manufacturers"
                  className="group/link flex items-center justify-between gap-2 rounded-xl bg-subtle/50 px-3.5 py-2 text-body-sm font-medium text-ink transition-colors hover:bg-subtle"
                >
                  <span>Pan-India Factory Supply (80 Cities)</span>
                  <ArrowUpRight className="size-4 text-muted transition-transform group-hover/link:text-ink" aria-hidden />
                </Link>
              </div>
            </details>
          )}

          {searchTopics.length > 0 && (
            <details className="group rounded-2xl border border-line bg-surface p-4 sm:p-5">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-2 text-[0.6875rem] font-semibold uppercase tracking-wider text-muted sm:text-caption">
                <span className="inline-flex items-center gap-1.5">
                  <Search className="size-3.5" aria-hidden />
                  <span>Popular Searches ({Math.min(searchTopics.length, 18)})</span>
                </span>
                <ChevronDown className="size-4 transition-transform group-open:rotate-180" aria-hidden />
              </summary>
              <div className="mt-3 flex flex-wrap gap-1.5">
                {searchTopics.slice(0, 18).map((term) => (
                  <Link
                    key={term}
                    href={`/search?q=${encodeURIComponent(term)}`}
                    className="rounded-full bg-subtle/60 px-3 py-1 text-caption text-ink-soft transition-colors hover:bg-subtle hover:text-ink"
                  >
                    {term}
                  </Link>
                ))}
              </div>
            </details>
          )}
        </div>
      </div>
    </section>
  );
}
