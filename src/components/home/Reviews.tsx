"use client";

import type { KeyboardEvent } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { classNames } from "@/lib/format";
import { customerReviews, GOOGLE_REVIEW_SUMMARY, GOOGLE_REVIEW_URL } from "@/lib/reviews";
import { usePagedCarousel } from "@/lib/usePagedCarousel";

export function Reviews() {
  const {
    trackRef,
    trackIndex,
    activeLogicalIndex,
    hasMultiple,
    step,
    goTo,
    trackStyle,
    handleTrackTransitionEnd,
    containerInteractionProps
  } = usePagedCarousel({
    pageCount: customerReviews.length,
    autoPlayMs: 6500,
    transitionMs: 950,
    easing: "cubic-bezier(0.45, 0.05, 0.25, 1)",
    pauseOnHover: true
  });

  const loopReviews = hasMultiple ? [...customerReviews, customerReviews[0]] : customerReviews;

  const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (event.key === "ArrowLeft") {
      event.preventDefault();
      step(-1);
    } else if (event.key === "ArrowRight") {
      event.preventDefault();
      step(1);
    }
  };

  return (
    <section
      className="py-12 sm:py-16 lg:py-20"
      style={{ backgroundColor: "var(--pm-paper-soft)" }}
      aria-labelledby="reviews-heading"
      aria-roledescription="carousel"
      onKeyDown={onKeyDown}
      {...containerInteractionProps}
    >
      <div className="pm-shell">
        <div className="mb-8 flex flex-wrap items-baseline justify-between gap-3 sm:mb-10">
          <h2
            id="reviews-heading"
            className="font-display text-[1.25rem] font-extrabold leading-tight tracking-[-0.015em] text-ink sm:text-h2"
          >
            Words of <span style={{ color: "var(--pm-paper-accent)" }}>Trust</span>
          </h2>
          <a
            href={GOOGLE_REVIEW_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 text-caption font-semibold underline-offset-4 transition-opacity hover:underline hover:opacity-80"
            style={{ color: "var(--pm-paper-ink)" }}
          >
            <span style={{ color: "var(--pm-paper-accent)" }} aria-hidden>★</span>
            <span>
              {GOOGLE_REVIEW_SUMMARY.rating.toFixed(1)} on Google ({GOOGLE_REVIEW_SUMMARY.count} reviews)
            </span>
          </a>
        </div>

        <div className="mx-auto max-w-3xl select-none touch-pan-y">
          <span
            aria-hidden
            className="block select-none text-center font-serif text-[3.5rem] leading-[0.7] sm:text-[4.25rem]"
            style={{ color: "var(--pm-paper-accent)" }}
          >
            “
          </span>

          <div className="mt-4 overflow-hidden">
            <div
              ref={trackRef}
              onTransitionEnd={handleTrackTransitionEnd}
              className="pm-carousel-track flex w-full items-center"
              style={trackStyle}
            >
              {loopReviews.map((review, idx) => {
                const isClone = hasMultiple && idx === customerReviews.length;
                const isActive = idx === trackIndex;
                return (
                  <figure
                    key={`${review.id}-${idx}`}
                    aria-hidden={!isActive || isClone}
                    className="flex w-full shrink-0 flex-col items-center px-2 text-center"
                  >
                    <div className="flex min-h-[10rem] items-center justify-center sm:min-h-[11rem]">
                      <blockquote className="font-serif text-[1.25rem] font-bold italic leading-[1.6] text-ink sm:text-[1.625rem] sm:leading-[1.55] lg:text-[1.875rem]">
                        “{review.quote}”
                      </blockquote>
                    </div>

                    <figcaption className="mt-5 sm:mt-6">
                      <p className="text-body-sm font-semibold text-ink">{review.name}</p>
                      <p className="mt-0.5 text-caption text-muted">Verified Google Buyer · Plusmark Display System</p>
                    </figcaption>
                  </figure>
                );
              })}
            </div>
          </div>

          <nav
            aria-label="Customer review pagination"
            className="mt-7 flex items-center justify-center gap-3 sm:mt-8"
          >
            <button
              type="button"
              onClick={() => step(-1)}
              aria-label="Previous review"
              className="flex size-9 items-center justify-center rounded-full text-muted transition-colors hover:bg-surface/70 hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              <ChevronLeft className="size-4" aria-hidden />
            </button>

            <div className="flex items-center">
              {customerReviews.map((item, idx) => {
                const active = idx === activeLogicalIndex;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => goTo(idx)}
                    aria-label={`Show review ${idx + 1} by ${item.name}`}
                    aria-current={active ? "true" : undefined}
                    className="flex min-h-9 items-center rounded-full px-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                  >
                    <span
                      className={classNames(
                        "block h-1.5 rounded-full transition-all duration-300",
                        active ? "w-6" : "w-1.5 bg-ink/20 hover:bg-ink/40"
                      )}
                      style={active ? { backgroundColor: "var(--pm-paper-accent)" } : undefined}
                    />
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => step(1)}
              aria-label="Next review"
              className="flex size-9 items-center justify-center rounded-full text-muted transition-colors hover:bg-surface/70 hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              <ChevronRight className="size-4" aria-hidden />
            </button>
          </nav>
        </div>
      </div>
    </section>
  );
}
