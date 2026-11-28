"use client";

import { useState, type KeyboardEvent } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { classNames } from "@/lib/format";
import { customerReviews, GOOGLE_REVIEW_SUMMARY, GOOGLE_REVIEW_URL } from "@/lib/reviews";

export function Reviews() {
  const [currentIndex, setCurrentIndex] = useState(0);
  const total = customerReviews.length;
  const review = customerReviews[currentIndex];

  const prev = () => setCurrentIndex((c) => (c === 0 ? total - 1 : c - 1));
  const next = () => setCurrentIndex((c) => (c === total - 1 ? 0 : c + 1));

  const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (event.key === "ArrowLeft") {
      event.preventDefault();
      prev();
    } else if (event.key === "ArrowRight") {
      event.preventDefault();
      next();
    }
  };

  return (
    <section
      className="border-y border-line bg-page py-14 sm:py-20 lg:py-24"
      aria-labelledby="reviews-heading"
      onKeyDown={onKeyDown}
    >
      <div className="pm-shell">
        <div className="mb-8 flex flex-wrap items-baseline justify-between gap-3 sm:mb-12">
          <h2
            id="reviews-heading"
            className="font-display text-[1.25rem] font-extrabold leading-tight tracking-[-0.015em] text-ink sm:text-h2"
          >
            Words of <span className="text-muted">Trust</span>
          </h2>
          <a
            href={GOOGLE_REVIEW_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="text-caption font-medium text-muted underline-offset-4 transition-colors hover:text-ink hover:underline"
          >
            {GOOGLE_REVIEW_SUMMARY.rating.toFixed(1)} ★ on Google ({GOOGLE_REVIEW_SUMMARY.count} reviews)
          </a>
        </div>

        <figure aria-live="polite" className="mx-auto flex max-w-3xl flex-col items-center text-center">
          <span
            aria-hidden
            className="select-none font-serif text-[3.5rem] leading-[0.7] text-rating/30 sm:text-[4.25rem]"
          >
            “
          </span>

          <div className="mt-4 flex min-h-[11.5rem] items-center justify-center sm:min-h-[12.5rem]">
            <blockquote
              key={review.id}
              className="animate-fade-up font-serif text-[1.25rem] font-bold italic leading-[1.6] text-ink sm:text-[1.625rem] sm:leading-[1.55] lg:text-[1.875rem]"
            >
              “{review.quote}”
            </blockquote>
          </div>

          <figcaption className="mt-6 sm:mt-7">
            <p className="text-body-sm font-semibold text-ink">{review.name}</p>
            <p className="mt-0.5 text-caption text-muted">Verified Google Buyer · Plusmark Display System</p>
          </figcaption>
        </figure>

        <nav
          aria-label="Customer review pagination"
          className="mt-8 flex items-center justify-center gap-3 sm:mt-10"
        >
          <button
            type="button"
            onClick={prev}
            aria-label="Previous review"
            className="flex size-9 items-center justify-center rounded-full text-muted transition-colors hover:bg-subtle hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <ChevronLeft className="size-4" aria-hidden />
          </button>

          <div className="flex items-center">
            {customerReviews.map((item, idx) => {
              const active = idx === currentIndex;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setCurrentIndex(idx)}
                  aria-label={`Show review ${idx + 1} by ${item.name}`}
                  aria-current={active ? "true" : undefined}
                  className="flex min-h-9 items-center px-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded-full"
                >
                  <span
                    className={classNames(
                      "block h-1.5 rounded-full transition-all duration-300",
                      active ? "w-6 bg-ink" : "w-1.5 bg-ink/20 hover:bg-ink/40"
                    )}
                  />
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={next}
            aria-label="Next review"
            className="flex size-9 items-center justify-center rounded-full text-muted transition-colors hover:bg-subtle hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <ChevronRight className="size-4" aria-hidden />
          </button>
        </nav>
      </div>
    </section>
  );
}
