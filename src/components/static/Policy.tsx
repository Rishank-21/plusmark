import Link from "next/link";
import { Badge } from "@/components/ui/Badge";
import { Notice } from "@/components/ui/States";
import { classNames } from "@/lib/format";
import { DEMO_PRICING_ENABLED, DEMO_PRICING_LABEL, PRICES_ARE_LIVE } from "@/lib/config";
import { ProductCard } from "@/components/commerce/ProductCard";
import type { Product } from "@/types";

export function PendingValue({ label, context }: { label: string; context?: string }) {
  return (
    <span className="my-1 flex flex-wrap items-center gap-2">
      <span className="inline-flex items-center rounded-xs border border-dashed border-line-strong bg-subtle px-2 py-1 text-caption font-medium text-ink">
        {label}
      </span>
      {context && <span className="text-caption text-muted">{context}</span>}
    </span>
  );
}

export function DraftPolicyNotice({ page }: { page: string }) {
  if (PRICES_ARE_LIVE) return null;
  return (
    <Notice
      tone="info"
      title="Local preview mode"
      icon={
        <span
          className={classNames("flex size-4 items-center justify-center rounded-full border border-line-strong text-[0.625rem] font-semibold text-ink")}
          aria-hidden
        >
          i
        </span>
      }
    >
      <p>
        {page} reflects Plusmark&apos;s published terms in local preview mode. Confirm order-specific freight or custom-job terms with{" "}
        <Link href="/contact" className="underline decoration-line-strong underline-offset-4 hover:decoration-ink">
          contact &amp; support
        </Link>
        .
      </p>
    </Notice>
  );
}

/** Key summary facts for a policy page. */
export function PolicyStatusPanel({
  confirmed,
  pending
}: {
  confirmed: string[];
  pending?: string[];
}) {
  return (
    <div className={classNames("grid gap-px overflow-hidden rounded-sm border border-line bg-hair", Boolean(pending?.length) && "sm:grid-cols-2")}>
      <div className="bg-surface p-5">
        <p className="mb-3 text-caption font-semibold text-ink">Key points at a glance</p>
        <ul className="flex flex-col gap-2">
          {confirmed.map((item) => (
            <li key={item} className="flex gap-2 text-body-sm leading-relaxed text-muted">
              <span className="mt-2 size-1.5 shrink-0 rounded-full bg-primary" aria-hidden />
              {item}
            </li>
          ))}
        </ul>
      </div>
      {pending && pending.length > 0 && (
        <div className="bg-subtle/50 p-5">
          <p className="mb-3 text-caption font-semibold text-muted">Order-specific confirmation</p>
          <ul className="flex flex-col gap-2">
            {pending.map((item) => (
              <li key={item} className="flex gap-2 text-body-sm leading-relaxed text-muted">
                <span className="mt-2 size-1.5 shrink-0 rounded-full border border-line-strong" aria-hidden />
                {item}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

/** Hairline section header for long-form policy copy. */
export function PolicySection({ id, number, title, children }: { id: string; number: string; title: string; children: React.ReactNode }) {
  return (
    <section className="border-t border-line pt-8" aria-labelledby={id}>
      <div className="mb-4 flex items-baseline gap-4">
        <span className="tabular text-caption font-semibold text-muted">{number}</span>
        <h2 id={id} className="font-display text-h2 leading-tight">
          {title}
        </h2>
      </div>
      {children}
    </section>
  );
}

/**
 * Product rail shared by institutional and collection pages. Renders the real
 * catalogue cards so pricing, sizes and cart behaviour stay identical to shop.
 */
export function ProductGrid({ products, sizesNote }: { products: Product[]; sizesNote?: string }) {
  if (products.length === 0) {
    return (
      <p className="rounded-sm border border-dashed border-line-strong bg-subtle/35 p-5 text-body-sm text-muted">
        No catalogue items match this selection yet.
      </p>
    );
  }
  return (
    <>
      {sizesNote && <p className="mb-6 max-w-reading text-caption leading-relaxed text-muted">{sizesNote}</p>}
      <ul className="grid grid-cols-2 gap-x-3 gap-y-6 sm:gap-x-4 sm:gap-y-8 md:grid-cols-3 lg:grid-cols-5">
        {products.map((product) => (
          <li key={product.slug}>
            <ProductCard product={product} />
          </li>
        ))}
      </ul>
    </>
  );
}

/**
 * Honest money-shaped disclaimer for any page that shows a demo rate-card
 * figure next to catalogue content. Plusmark publishes no list prices.
 */
export function DemoPricingNote({ className }: { className?: string }) {
  if (PRICES_ARE_LIVE) return null;
  if (!DEMO_PRICING_ENABLED) {
    return (
      <p className={classNames("text-caption leading-relaxed text-muted", className)}>
        Every figure on this catalogue is quoted on request by the Plusmark desk.
      </p>
    );
  }
  return (
    <p className={classNames("flex flex-wrap items-center gap-2 text-caption leading-relaxed text-muted", className)}>
      <Badge tone="demo">{DEMO_PRICING_LABEL}</Badge>
      <span>
        Indicative rate-card figures are shown when running offline without a live store backend.
      </span>
    </p>
  );
}
