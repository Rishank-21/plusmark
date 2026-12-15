import Link from "next/link";
import { ArrowUpRight, HelpCircle, Search } from "lucide-react";
import type { ProductSeoFaqItem } from "@/lib/seo-keywords";

export function ProductSeoSection({
  productName,
  faqs,
  recommendedHubs,
  searchTopics
}: {
  productName: string;
  faqs: ProductSeoFaqItem[];
  recommendedHubs: { slug: string; label: string }[];
  searchTopics: string[];
}) {
  return (
    <section
      aria-label={`${productName} common questions and buying applications`}
      className="pm-shell border-t border-line/70 py-8 lg:py-12"
    >
      <div className="grid gap-8 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,0.9fr)] lg:gap-12">
        <div className="flex flex-col gap-4">
          <div className="flex items-center gap-2">
            <HelpCircle className="size-4 text-primary" aria-hidden />
            <h2 className="font-display text-h3 font-bold text-ink">
              Quick Answers — {productName}
            </h2>
          </div>
          <div className="divide-y divide-line/80 rounded-2xl border border-line bg-surface px-4 sm:px-6">
            {faqs.map((item) => (
              <details key={item.question} className="group py-4" open>
                <summary className="flex cursor-pointer list-none items-center justify-between gap-3 text-body-sm font-semibold text-ink">
                  <span>{item.question}</span>
                  <span className="text-caption font-normal text-muted group-open:hidden">+</span>
                  <span className="hidden text-caption font-normal text-muted group-open:inline">−</span>
                </summary>
                <p className="pt-2 text-body-sm leading-relaxed text-muted">{item.answer}</p>
              </details>
            ))}
          </div>
        </div>

        <div className="flex flex-col gap-6">
          {recommendedHubs.length > 0 && (
            <div className="rounded-2xl border border-line bg-surface p-5">
              <p className="text-caption font-semibold uppercase tracking-wider text-muted">
                Compare &amp; Buying Guides
              </p>
              <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-1">
                {recommendedHubs.map((hub) => (
                  <Link
                    key={hub.slug}
                    href={`/for/${hub.slug}`}
                    className="group flex items-center justify-between gap-2 rounded-xl bg-subtle/50 px-3.5 py-2.5 text-body-sm font-medium text-ink transition-colors hover:bg-subtle"
                  >
                    <span>{hub.label}</span>
                    <ArrowUpRight className="size-4 text-muted transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-ink" aria-hidden />
                  </Link>
                ))}
                <Link
                  href="/guides/whiteboard-sizes-and-price-guide-india"
                  className="group flex items-center justify-between gap-2 rounded-xl bg-subtle/50 px-3.5 py-2.5 text-body-sm font-medium text-ink transition-colors hover:bg-subtle"
                >
                  <span>Size &amp; Surface Buying Guide</span>
                  <ArrowUpRight className="size-4 text-muted transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-ink" aria-hidden />
                </Link>
              </div>
            </div>
          )}

          {searchTopics.length > 0 && (
            <div className="rounded-2xl border border-line bg-surface p-5">
              <div className="flex items-center gap-1.5 text-caption font-semibold uppercase tracking-wider text-muted">
                <Search className="size-3.5" aria-hidden />
                <span>Popular Searches &amp; Applications</span>
              </div>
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
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
