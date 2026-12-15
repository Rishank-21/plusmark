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
    <div className="relative aspect-[16/10] overflow-hidden rounded-lg bg-surface lg:aspect-[5/4]">
      <ProductImage
        asset={asset}
        name={product.name || fallbackAlt}
        categoryId={product.categoryId}
        sizes="(max-width: 1023px) 92vw, 42vw"
        priority
        className="size-full object-contain p-4"
      />
      {(badge || swatchHex) && (
        <div className="pointer-events-none absolute left-3 top-3 inline-flex items-center gap-2 rounded-full bg-page/90 px-3 py-1 text-caption font-semibold text-ink shadow-sm backdrop-blur-sm">
          {swatchHex && (
            <span
              className="size-3 rounded-full border border-black/15"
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
 * Centered icon metric strip mirroring CollectionPage's signature layout:
 * crisp thin-stroke icons + short uppercase labels + instant numbers/SLAs.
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
        "py-10 lg:py-14",
        tone === "sand" ? "bg-subtle/60" : "bg-page"
      )}
      aria-label="Key specifications"
    >
      <div className="pm-shell">
        <dl
          className={classNames(
            "grid gap-x-6 gap-y-8 sm:gap-x-10 lg:gap-x-12",
            items.length <= 3 ? "grid-cols-2 lg:grid-cols-3" : "grid-cols-2 lg:grid-cols-4"
          )}
        >
          {items.map((item) => {
            const Icon = ICON_MAP[item.icon];
            return (
              <div key={item.term} className="flex flex-col items-center text-center">
                <Icon className="size-6 text-ink" strokeWidth={1.4} aria-hidden />
                <dt className="mt-3 text-caption font-medium uppercase tracking-[0.14em] text-muted">
                  {item.term}
                </dt>
                <dd className="mt-1.5 font-display text-body font-bold leading-snug text-ink">
                  {item.detail}
                </dd>
                {item.sub && (
                  <dd className="mt-0.5 max-w-[24ch] text-caption text-muted">{item.sub}</dd>
                )}
              </div>
            );
          })}
        </dl>
      </div>
    </section>
  );
}

/**
 * Plusmark thumbnail tile (`size-20` product photo + clean typography + zero walls of text),
 * matching `CollectionPage`'s `related-collections` card system.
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
      className="group flex h-full items-center gap-3.5 rounded-lg bg-surface p-3 transition-shadow hover:shadow-card"
    >
      <span className="relative flex size-20 shrink-0 items-center justify-center overflow-hidden rounded-md bg-page">
        {product ? (
          <ProductImage
            asset={asset}
            name={product.name}
            categoryId={product.categoryId}
            sizes="80px"
            className="size-full object-contain p-1.5"
          />
        ) : Icon ? (
          <Icon className="size-6 text-primary" strokeWidth={1.4} aria-hidden />
        ) : null}
        {swatchHex && (
          <span
            className="absolute bottom-1 right-1 size-4 rounded-full border-2 border-white shadow-sm"
            style={{ backgroundColor: swatchHex }}
            aria-hidden
          />
        )}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[0.6875rem] uppercase tracking-[0.12em] text-muted">
          {eyebrow}
        </span>
        <span className="mt-0.5 line-clamp-2 block font-display text-body-sm font-bold text-ink group-hover:text-primary-strong">
          {title}
        </span>
        <span className="tabular mt-1 inline-flex items-center gap-1 text-caption font-medium text-ink-soft">
          <span>{meta}</span>
          <ArrowRight className="size-3 transition-transform group-hover:translate-x-0.5" aria-hidden />
        </span>
      </span>
    </Link>
  );
}

/** Concise icon highlight chips replacing dense text bullet cards. */
export function VisualHighlightStrip({ items }: { items: string[] }) {
  if (items.length === 0) return null;
  return (
    <div className="grid gap-3 sm:grid-cols-3">
      {items.map((item) => (
        <div key={item} className="flex items-start gap-2.5 rounded-xl bg-surface p-4">
          <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-primary" strokeWidth={1.6} aria-hidden />
          <p className="text-caption leading-relaxed text-ink-soft">{item}</p>
        </div>
      ))}
    </div>
  );
}

/**
 * Collapsible FAQ accordion — keeps the visual surface minimal and uncluttered while
 * preserving semantic HTML answers paired with `FAQPage` JSON-LD.
 */
export function CompactFaqAccordion({
  faqs
}: {
  faqs: { question: string; answer: string }[];
}) {
  if (faqs.length === 0) return null;
  return (
    <div className="divide-y divide-line/70 rounded-xl bg-surface px-4 sm:px-6">
      {faqs.map((item) => (
        <details key={item.question} className="group py-3.5">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-3 text-body-sm font-semibold text-ink">
            <span className="inline-flex items-center gap-2">
              <HelpCircle className="size-4 shrink-0 text-primary" strokeWidth={1.5} aria-hidden />
              <span>{item.question}</span>
            </span>
            <span className="text-body font-normal text-muted group-open:hidden">+</span>
            <span className="hidden text-body font-normal text-muted group-open:inline">−</span>
          </summary>
          <p className="pt-2 pl-6 text-body-sm leading-relaxed text-muted">{item.answer}</p>
        </details>
      ))}
    </div>
  );
}
