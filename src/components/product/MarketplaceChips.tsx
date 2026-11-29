import { formatInr } from "@/lib/format";

/** Pure monochrome (blacked-out) Amazon wordmark + smile silhouette SVG. */
export function AmazonBlackLogo({ className = "size-4 shrink-0 text-ink" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <path
        d="M15.65 13.75c-.38-.52-.56-1.08-.56-1.8V8.82c0-1.9-1.46-3.17-3.82-3.17-1.94 0-3.44.78-3.88 2.45a.45.45 0 0 0 .35.56l1.75.2c.24.03.42-.14.48-.37.2-.73.79-1.1 1.54-1.1.94 0 1.4.55 1.4 1.46v.61c-1.87.17-5.65.58-5.65 3.32 0 1.69 1.24 2.79 2.9 2.79 1.22 0 2.13-.49 2.86-1.36.26.44.62.82 1.07 1.09.18.11.41.09.56-.06l1.11-.98a.44.44 0 0 0-.11-.5zm-2.74-1.6c0 .93-.63 1.72-1.69 1.72-.74 0-1.26-.46-1.26-1.14 0-1.12 1.25-1.47 2.95-1.56v.98z"
        fill="currentColor"
      />
      <path
        d="M4.3 17.55c4.35 3.05 10.65 3.45 15.1 1.15.32-.17.61.22.34.51-4.12 3.35-11.2 3.23-15.86-.97-.28-.26-.04-.92.42-.69zm16.36-1.45c.44-.12 1.8-.34 2.2.28.4.61-.24 2.02-.57 2.51-.14.2-.4.11-.31-.12.24-.65.58-1.78.34-2.06-.25-.29-1.35-.19-1.85-.14-.24.02-.34-.42.19-.47z"
        fill="currentColor"
      />
    </svg>
  );
}

/** Pure monochrome (blacked-out) Flipkart shopping-bag + "f" silhouette SVG. */
export function FlipkartBlackLogo({ className = "size-4 shrink-0 text-ink" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <path
        d="M8.5 7V5.75C8.5 3.96 10.07 2.5 12 2.5s3.5 1.46 3.5 3.25V7h2.75a1.25 1.25 0 0 1 1.24 1.13l1.02 10.5A2.25 2.25 0 0 1 18.27 21H5.73a2.25 2.25 0 0 1-2.24-2.37L4.51 8.13A1.25 1.25 0 0 1 5.75 7H8.5zm1.7 0h3.6V5.75c0-.88-.8-1.55-1.8-1.55s-1.8.67-1.8 1.55V7zm3.48 4.46c-.58-.1-1.37.09-1.56.81l-.18.69h1.68l-.27 1.38h-1.69l-.83 4.16H9.2l.83-4.16H8.85l.27-1.38h1.18l.17-.75c.34-1.54 1.46-2.22 2.95-2.09.33.03.57.09.76.16l-.5 1.18z"
        fill="currentColor"
        fillRule="evenodd"
        clipRule="evenodd"
      />
    </svg>
  );
}

export function MarketplaceChips({
  amazonUrl,
  amazonPriceInr,
  flipkartUrl,
  flipkartPriceInr
}: {
  amazonUrl?: string | null;
  amazonPriceInr?: number | null;
  flipkartUrl?: string | null;
  flipkartPriceInr?: number | null;
}) {
  const showAmazon = amazonPriceInr !== null && amazonPriceInr !== undefined && amazonPriceInr > 0;
  const showFlipkart = flipkartPriceInr !== null && flipkartPriceInr !== undefined && flipkartPriceInr > 0;
  if (!showAmazon && !showFlipkart) return null;

  const chipCls =
    "inline-flex h-8 max-w-full items-center gap-2 rounded-full bg-subtle px-3 text-[0.75rem] font-medium text-ink transition-colors hover:bg-hair sm:text-caption";

  return (
    <div className="flex flex-wrap items-center gap-2 pt-1.5" aria-label="Marketplace prices">
      {showAmazon &&
        (amazonUrl ? (
          <a
            href={amazonUrl}
            target="_blank"
            rel="noopener noreferrer nofollow"
            title="Compare price on Amazon"
            className={chipCls}
          >
            <AmazonBlackLogo className="size-4 shrink-0 text-ink" />
            <span>Amazon</span>
            <span className="tabular font-semibold text-ink">{formatInr(amazonPriceInr)}</span>
          </a>
        ) : (
          <span className={chipCls}>
            <AmazonBlackLogo className="size-4 shrink-0 text-ink" />
            <span>Amazon</span>
            <span className="tabular font-semibold text-ink">{formatInr(amazonPriceInr)}</span>
          </span>
        ))}

      {showFlipkart &&
        (flipkartUrl ? (
          <a
            href={flipkartUrl}
            target="_blank"
            rel="noopener noreferrer nofollow"
            title="Compare price on Flipkart"
            className={chipCls}
          >
            <FlipkartBlackLogo className="size-4 shrink-0 text-ink" />
            <span>Flipkart</span>
            <span className="tabular font-semibold text-ink">{formatInr(flipkartPriceInr)}</span>
          </a>
        ) : (
          <span className={chipCls}>
            <FlipkartBlackLogo className="size-4 shrink-0 text-ink" />
            <span>Flipkart</span>
            <span className="tabular font-semibold text-ink">{formatInr(flipkartPriceInr)}</span>
          </span>
        ))}
    </div>
  );
}
