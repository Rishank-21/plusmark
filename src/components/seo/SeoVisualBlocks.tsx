import Link from "next/link";
import {
  ArrowRight,
  CheckCircle2,
  Factory,
  HelpCircle,
  Layers,
  MapPin,
  PackageCheck,
  Palette,
  ReceiptIndianRupee,
  Ruler,
  ShieldCheck,
  Sparkles,
  Tag,
  Truck,
  Users
} from "lucide-react";
import { ProductImage } from "@/components/ui/ProductImage";
import { classNames } from "@/lib/format";
import type { Product } from "@/types";

export type SeoMetricIconKey =
  | "truck"
  | "receipt"
  | "ruler"
  | "shield"
  | "package"
  | "factory"
  | "layers"
  | "map"
  | "tag"
  | "palette"
  | "sparkles"
  | "users";

const ICON_MAP = {
  truck: Truck,
  receipt: ReceiptIndianRupee,
  ruler: Ruler,
  shield: ShieldCheck,
  package: PackageCheck,
  factory: Factory,
  layers: Layers,
  map: MapPin,
  tag: Tag,
  palette: Palette,
  sparkles: Sparkles,
  users: Users
} as const;

export interface SeoMetricItem {
  term: string;
  detail: string;
  sub?: string;
  icon: SeoMetricIconKey;
}

/** Lead product showcase photo slotted into PageHeader's `media` column. */
export function VisualHeaderMedia({
  product,
  fallbackAlt,
  badge,
  swatchHex
}: {
  product: Product | null;
  fallbackAlt: string;
  badge?: string;
  swatchHex?: string;
}) {
  if (!product) return null;
  const asset = product.media[0] ?? null;

  return (
    <div className="relative aspect-[16/9] max-h-48 overflow-hidden rounded-lg bg-surface sm:aspect-[16/10] sm:max-h-none lg:aspect-[5/4]">
      <ProductImage
        asset={asset}
        name={product.name || fallbackAlt}
        categoryId={product.categoryId}
        sizes="(max-width: 1023px) 92vw, 42vw"
        priority
        className="size-full object-contain p-3 sm:p-4"
      />
      {(badge || swatchHex) && (
        <div className="pointer-events-none absolute left-2.5 top-2.5 inline-flex items-center gap-1.5 rounded-full bg-page/90 px-2.5 py-0.5 text-[0.6875rem] font-semibold text-ink shadow-sm backdrop-blur-sm sm:left-3 sm:top-3 sm:gap-2 sm:px-3 sm:py-1 sm:text-caption">
          {swatchHex && (
            <span
              className="size-2.5 rounded-full border border-black/15 sm:size-3"
              style={{ backgroundColor: swatchHex }}
              aria-hidden
            />
          )}
          {badge && <span>{badge}</span>}
        </div>
      )}
    </div>
  );
}

/**
 * Compact mobile icon pills / desktop centered metric columns so real product cards
 * appear right away on mobile phones without scrolling past walls of text.
 */
export function VisualIconMetrics({
  items,
  tone = "canvas"
}: {
  items: SeoMetricItem[];
  tone?: "canvas" | "sand";
}) {
  if (items.length === 0) return null;
  return (
    <section
      className={classNames(
        "py-4 sm:py-8 lg:py-12",
        tone === "sand" ? "bg-subtle/60" : "bg-page"
      )}
      aria-label="Key specifications"
    >
      <div className="pm-shell">
        <dl
          className={classNames(
            "grid gap-2 sm:gap-x-10 sm:gap-y-8 lg:gap-x-12",
            items.length <= 3 ? "grid-cols-2 lg:grid-cols-3" : "grid-cols-2 lg:grid-cols-4"
          )}
        >
          {items.map((item) => {
            const Icon = ICON_MAP[item.icon];
            return (
              <div
                key={item.term}
                className="flex items-center gap-2.5 rounded-xl bg-surface px-3 py-2.5 text-left sm:flex-col sm:items-center sm:bg-transparent sm:p-0 sm:text-center"
              >
                <Icon className="size-4 shrink-0 text-primary sm:size-6 sm:text-ink" strokeWidth={1.5} aria-hidden />
                <div className="min-w-0 sm:mt-2">
                  <dt className="truncate text-[0.625rem] font-medium uppercase tracking-[0.12em] text-muted sm:text-caption sm:tracking-[0.14em]">
                    {item.term}
                  </dt>
                  <dd className="truncate font-display text-caption font-bold leading-snug text-ink sm:mt-1 sm:whitespace-normal sm:text-body">
                    {item.detail}
                  </dd>
                  {item.sub && (
                    <dd className="mt-0.5 hidden max-w-[24ch] text-caption text-muted sm:block">{item.sub}</dd>
                  )}
                </div>
              </div>
            );
          })}
        </dl>
      </div>
    </section>
  );
}

/**
 * Visual 2-column thumbnail card on mobile -> horizontal media tile on sm+:
 * highlights the product image first while hiding verbose eyebrows on narrow phones.
 */
export function VisualMediaTile({
  href,
  eyebrow,
  title,
  meta,
  product,
  swatchHex,
  icon
}: {
  href: string;
  eyebrow: string;
  title: string;
  meta: string;
  product?: Product | null;
  swatchHex?: string;
  icon?: SeoMetricIconKey;
}) {
  const Icon = icon ? ICON_MAP[icon] : null;
  const asset = product?.media[0] ?? null;

  return (
    <Link
      href={href}
      prefetch={false}
      className="group flex h-full flex-col gap-2 rounded-lg bg-surface p-2.5 transition-shadow hover:shadow-card sm:flex-row sm:items-center sm:gap-3.5 sm:p-3"
    >
      <span className="relative flex h-24 w-full shrink-0 items-center justify-center overflow-hidden rounded-md bg-page sm:size-20">
        {product ? (
          <ProductImage
            asset={asset}
            name={product.name}
            categoryId={product.categoryId}
            sizes="(max-width: 639px) 42vw, 80px"
            className="size-full object-contain p-1.5"
          />
        ) : Icon ? (
          <Icon className="size-6 text-primary" strokeWidth={1.4} aria-hidden />
        ) : null}
        {swatchHex && (
          <span
            className="absolute bottom-1.5 right-1.5 size-4 rounded-full border-2 border-white shadow-sm"
            style={{ backgroundColor: swatchHex }}
            aria-hidden
          />
        )}
      </span>
      <span className="min-w-0 flex-1">
        <span className="hidden truncate text-[0.6875rem] uppercase tracking-[0.12em] text-muted sm:block">
          {eyebrow}
        </span>
        <span className="line-clamp-2 block font-display text-caption font-bold text-ink group-hover:text-primary-strong sm:mt-0.5 sm:text-body-sm">
          {title}
        </span>
        <span className="tabular mt-0.5 inline-flex items-center gap-1 text-[0.6875rem] font-medium text-muted sm:mt-1 sm:text-caption sm:text-ink-soft">
          <span className="truncate">{meta}</span>
          <ArrowRight className="hidden size-3 shrink-0 transition-transform group-hover:translate-x-0.5 sm:inline" aria-hidden />
        </span>
      </span>
    </Link>
  );
}

/** Mobile-horizontal snap rail / desktop 3-up concise highlights. */
export function VisualHighlightStrip({ items }: { items: string[] }) {
  if (items.length === 0) return null;
  return (
    <div className="flex snap-x gap-2.5 overflow-x-auto pb-1 no-scrollbar sm:grid sm:grid-cols-3 sm:gap-3 sm:overflow-visible sm:pb-0">
      {items.map((item) => (
        <div
          key={item}
          className="flex min-w-[78vw] snap-start items-start gap-2 rounded-xl bg-surface p-3.5 sm:min-w-0 sm:p-4"
        >
          <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-primary" strokeWidth={1.6} aria-hidden />
          <p className="text-caption leading-relaxed text-ink-soft">{item}</p>
        </div>
      ))}
    </div>
  );
}

/**
 * Collapsible trade-zone accordions so 80+ pan-India city pills stay tucked cleanly
 * inside 7 compact tappable rows on mobile while remaining readable on desktop.
 */
export function ZoneCityAccordionGrid({
  zones,
  cardTone = "surface"
}: {
  zones: {
    zone: string;
    links: { slug: string; label: string; href: string }[];
  }[];
  cardTone?: "surface" | "page";
}) {
  return (
    <div className="grid gap-2.5 sm:gap-4 md:grid-cols-2">
      {zones.map(({ zone, links }) => (
        <details
          key={zone}
          className={classNames(
            "group rounded-xl p-3.5 sm:p-5",
            cardTone === "surface" ? "bg-surface" : "bg-page"
          )}
        >
          <summary className="flex cursor-pointer list-none items-center justify-between gap-2 font-display text-body-sm font-bold text-ink sm:text-body">
            <span className="flex items-center gap-1.5">
              <MapPin className="size-4 shrink-0 text-primary" aria-hidden />
              <span>{zone}</span>
            </span>
            <span className="inline-flex items-center gap-2">
              <span className="rounded-full bg-subtle px-2.5 py-0.5 text-[0.6875rem] font-medium text-muted">
                {links.length} cities
              </span>
              <span className="text-body font-normal text-muted group-open:hidden">+</span>
              <span className="hidden text-body font-normal text-muted group-open:inline">−</span>
            </span>
          </summary>
          <div className="mt-3 flex flex-wrap gap-1.5">
            {links.map((item) => (
              <Link
                key={item.slug}
                href={item.href}
                prefetch={false}
                className={classNames(
                  "rounded-full px-3 py-1 text-caption font-medium text-ink transition-colors hover:bg-primary hover:text-onprimary",
                  cardTone === "surface" ? "bg-page" : "bg-surface"
                )}
              >
                {item.label}
              </Link>
            ))}
          </div>
        </details>
      ))}
    </div>
  );
}

/**
 * Collapsible FAQ accordion — keeps mobile screens crisp and photo-first while
 * retaining full semantic HTML answers paired with `FAQPage` JSON-LD.
 */
export function CompactFaqAccordion({
  faqs
}: {
  faqs: { question: string; answer: string }[];
}) {
  if (faqs.length === 0) return null;
  return (
    <div className="divide-y divide-line/70 rounded-xl bg-surface px-3.5 sm:px-6">
      {faqs.map((item) => (
        <details key={item.question} className="group py-3 sm:py-3.5">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-3 text-body-sm font-semibold text-ink">
            <span className="inline-flex items-center gap-2">
              <HelpCircle className="size-4 shrink-0 text-primary" strokeWidth={1.5} aria-hidden />
              <span>{item.question}</span>
            </span>
            <span className="text-body font-normal text-muted group-open:hidden">+</span>
            <span className="hidden text-body font-normal text-muted group-open:inline">−</span>
          </summary>
          <p className="pt-2 pl-6 text-caption leading-relaxed text-muted sm:text-body-sm">{item.answer}</p>
        </details>
      ))}
    </div>
  );
}
