import Link from "next/link";
import { Mail, MessageCircle, Phone, ShieldCheck } from "lucide-react";
import { categories, brand } from "@/lib/catalog";
import { BrandMark } from "@/components/layout/BrandMark";
import { StorefrontThemeToggle } from "@/components/layout/StorefrontThemeToggle";
import { Breadcrumbs } from "@/components/ui/Nav";

export { Breadcrumbs };

const HELP_LINKS = [
  { label: "Boards by Application", href: "/for" },
  { label: "Shop by Size", href: "/sizes" },
  { label: "Notice Board Colours", href: "/colors" },
  { label: "Buying Guides & Blog", href: "/guides" },
  { label: "Board Manufacturers (India)", href: "/manufacturers" },
  { label: "Cities Served (Pan-India)", href: "/boards-in" },
  { label: "Track an order", href: "/track-order" },
  { label: "Contact & support", href: "/contact" },
  { label: "FAQ", href: "/faq" }
];

const POLICY_LINKS = [
  { label: "Shipping policy", href: "/policies/shipping" },
  { label: "Returns & refunds", href: "/policies/returns" },
  { label: "Privacy policy", href: "/policies/privacy" },
  { label: "Terms & conditions", href: "/policies/terms" }
];

export function Footer() {
  const shopLinks = [
    ...categories.slice(0, 5).map((category) => ({ label: category.name, href: `/shop/${category.slug}` })),
    { label: "All products", href: "/shop" }
  ];

  return (
    <footer className="relative mt-10 bg-shell text-shell-on md:mt-16">
      <div className="pm-footer-paper-edge pointer-events-none -mt-[7px]" aria-hidden />
      <div className="pm-shell py-8 md:py-12">
        <div className="grid gap-8 md:grid-cols-[1.35fr_1fr_1fr_1fr] md:gap-10">
          <div className="flex flex-col gap-3.5">
            <Link href="/" className="w-fit rounded-xs" aria-label="Plusmark home">
              <BrandMark surface="shell" sizes="210px" className="h-9 w-auto md:h-10" />
            </Link>
            <p className="max-w-xs text-body-sm leading-relaxed text-shell-on/75">
              Writing boards, chalkboards &amp; display systems crafted in Ahmedabad. Delivered across India.
            </p>
            <div className="flex flex-wrap items-center gap-2 pt-0.5">
              <ContactPill href={`tel:${brand.phone.replace(/\s/g, "")}`} label={`Call ${brand.phone}`}>
                <Phone className="size-3.5" aria-hidden />
                <span className="tabular">{brand.phone}</span>
              </ContactPill>
              <ContactPill href={`https://wa.me/${brand.whatsapp}`} label="WhatsApp Plusmark" external>
                <MessageCircle className="size-3.5" aria-hidden />
                <span>WhatsApp</span>
              </ContactPill>
              <ContactPill href={`mailto:${brand.email}`} label={`Email ${brand.email}`}>
                <Mail className="size-3.5" aria-hidden />
                <span>Email</span>
              </ContactPill>
            </div>
            {brand.address && (
              <p className="text-caption leading-relaxed text-shell-on/55">
                {brand.address.addressLocality}, {brand.address.addressRegion} {brand.address.postalCode}
              </p>
            )}
          </div>

          <div className="grid grid-cols-2 gap-6 md:contents">
            <FooterColumn title="Shop">
              <ul className="flex flex-col gap-2">
                {shopLinks.map((link) => (
                  <li key={link.href}>
                    <FooterLink href={link.href}>{link.label}</FooterLink>
                  </li>
                ))}
              </ul>
            </FooterColumn>

            <FooterColumn title="Orders & Help">
              <ul className="flex flex-col gap-2">
                {HELP_LINKS.map((link) => (
                  <li key={link.href}>
                    <FooterLink href={link.href}>{link.label}</FooterLink>
                  </li>
                ))}
              </ul>
            </FooterColumn>

            <FooterColumn title="Policies" className="col-span-2 md:col-span-1">
              <ul className="flex flex-wrap gap-x-5 gap-y-2 md:flex-col md:gap-2">
                {POLICY_LINKS.map((link) => (
                  <li key={link.href}>
                    <FooterLink href={link.href}>{link.label}</FooterLink>
                  </li>
                ))}
              </ul>
            </FooterColumn>
          </div>
        </div>
      </div>

      <div className="border-t border-shell-on/15 pb-16 md:pb-0">
        <div className="pm-shell flex flex-wrap items-center justify-between gap-3 py-4 text-caption text-shell-on/60">
          <div className="flex flex-wrap items-center gap-3">
            <p>© {new Date().getFullYear()} {brand.legalName}</p>
            <StorefrontThemeToggle surface="shell" />
          </div>
          <p className="inline-flex items-center gap-1.5 text-caption text-shell-on/70">
            <ShieldCheck className="size-3.5 text-shell-on/60" aria-hidden />
            Secure checkout by Razorpay
          </p>
        </div>
      </div>
    </footer>
  );
}

function ContactPill({
  href,
  label,
  external,
  children
}: {
  href: string;
  label: string;
  external?: boolean;
  children: React.ReactNode;
}) {
  return (
    <a
      href={href}
      aria-label={label}
      target={external ? "_blank" : undefined}
      rel={external ? "noopener noreferrer" : undefined}
      className="inline-flex h-8 items-center gap-1.5 rounded-full bg-shell-on/10 px-3 text-caption font-medium text-shell-on/90 transition-colors hover:bg-shell-on/20 hover:text-shell-on"
    >
      {children}
    </a>
  );
}

function FooterColumn({
  title,
  className = "",
  children
}: {
  title: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div className={`flex flex-col gap-3 ${className}`}>
      <h2 className="font-sans text-[0.6875rem] font-semibold uppercase tracking-[0.12em] text-shell-on/55">{title}</h2>
      {children}
    </div>
  );
}

function FooterLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link href={href} prefetch={false} className="inline-block rounded-xs text-body-sm text-shell-on/78 transition-colors hover:text-shell-on">
      {children}
    </Link>
  );
}
