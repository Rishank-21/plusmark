import Link from "next/link";
import { ArrowRight, Factory, PackageCheck, ReceiptText, Ruler } from "lucide-react";
import { brand } from "@/lib/catalog";

const HIGHLIGHTS = [
  { icon: Ruler, label: "1×1 to 8×4 ft sizes" },
  { icon: PackageCheck, label: "Single-unit orders" },
  { icon: ReceiptText, label: "GST invoice & HSN" },
  { icon: Factory, label: `Made in ${brand.city.split(",")[0]}` }
];

export function ProductBenefits() {
  return (
    <section className="bg-surface py-10 sm:py-12 lg:py-14" aria-labelledby="benefits-heading">
      <div className="pm-shell">
        <div className="mx-auto flex max-w-3xl flex-col items-center text-center">
          <h2
            id="benefits-heading"
            className="font-display text-[1.125rem] font-extrabold leading-tight tracking-[-0.015em] text-ink sm:text-[1.375rem]"
          >
            Built in-house
          </h2>
          <p className="mt-1 text-caption text-muted sm:text-body-sm">
            Direct pickup or pan-India dispatch.
          </p>

          <ul className="mt-6 grid w-full grid-cols-4 gap-2 sm:mt-7 sm:gap-6">
            {HIGHLIGHTS.map((item) => {
              const Icon = item.icon;
              return (
                <li key={item.label} className="flex min-w-0 flex-col items-center gap-2 text-center">
                  <span
                    className="flex size-9 items-center justify-center rounded-full sm:size-11"
                    style={{
                      backgroundColor: "var(--pm-paper-soft)",
                      color: "var(--pm-paper-accent)"
                    }}
                  >
                    <Icon className="size-4 sm:size-5" aria-hidden />
                  </span>
                  <span className="text-[0.6875rem] font-medium leading-tight text-ink sm:text-body-sm">
                    {item.label}
                  </span>
                </li>
              );
            })}
          </ul>

          <div className="mt-6 flex flex-wrap items-center justify-center gap-5 sm:mt-7">
            <Link
              href="/contact"
              className="inline-flex h-11 items-center gap-2 rounded-full bg-primary px-6 text-body-sm font-semibold text-onprimary transition-colors hover:bg-primary-strong"
            >
              <span>Contact support</span>
              <ArrowRight className="size-4" aria-hidden />
            </Link>
            <Link
              href="/faq"
              className="pm-paper-slip inline-flex h-11 items-center gap-1.5 rounded-full px-5 text-body-sm font-medium transition-opacity hover:opacity-85"
            >
              <span>Read the FAQ</span>
              <ArrowRight className="size-4" aria-hidden />
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
