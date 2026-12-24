"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  ArrowUpRight,
  ChevronDown,
  ChevronUp,
  Heart,
  LayoutDashboard,
  LogOut,
  MapPin,
  Package,
  Pencil,
  Plus,
  Star,
  Trash2,
  type LucideIcon
} from "lucide-react";
import {
  AddressBlock,
  CopyCodePill,
  DispatchBlock,
  OrderLinesTable,
  PaperTicketHeader,
  PaymentStateNote,
  TotalsTable
} from "@/components/checkout/OrderRecordParts";
import { orderDetailHref } from "@/lib/order-links";
import { paymentMethodLabel } from "@/components/checkout/order-display";
import { OrderTimeline } from "@/components/checkout/OrderTimeline";
import { AddressFields, addressDraftErrors, draftFromEntry, draftToEntry, emptyAddressDraft, type AddressDraft } from "@/components/checkout/AddressFields";
import { OrderActions, OrderBillButton } from "@/components/account/OrderActions";
import { WishlistView } from "@/components/account/WishlistView";
import { PersonalizedShelf } from "@/components/commerce/PersonalizedShelf";
import { StatusBadge } from "@/components/ui/Badge";
import { Button, ButtonLink } from "@/components/ui/Button";
import { CheckboxField, TextArea, TextField } from "@/components/ui/Field";
import { ConfirmDialog, Modal } from "@/components/ui/Modal";
import { Breadcrumbs } from "@/components/ui/Nav";
import { ProductImage } from "@/components/ui/ProductImage";
import { Notice, Skeleton } from "@/components/ui/States";
import { getProduct } from "@/lib/catalog";
import { productPath } from "@/lib/product-urls";
import { formatDate, formatInr } from "@/lib/format";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { changeEmail, getOrderByReference, guestOrderRefs, listOrders } from "@/lib/supabase/account";
import { REVIEW_LIMITS, ReviewError, saveProductReview, validateReview } from "@/lib/supabase/reviews";
import { normaliseMobile, validateEmail, validateName, validatePhone, validatePincode } from "@/lib/validation";
import { useSession } from "@/state/session";
import { useToast } from "@/state/toast";
import { useWishlist } from "@/state/wishlist";
import type { AddressBookEntry, CustomerAccount, Order } from "@/types";

export type AccountSection = "overview" | "orders" | "order" | "addresses" | "wishlist";

const NAV: { id: Exclude<AccountSection, "order">; label: string; href: string; icon: LucideIcon }[] = [
  { id: "overview", label: "Overview", href: "/account", icon: LayoutDashboard },
  { id: "orders", label: "Orders", href: "/account/orders", icon: Package },
  { id: "addresses", label: "Addresses", href: "/account/addresses", icon: MapPin },
  { id: "wishlist", label: "Saved boards", href: "/account/wishlist", icon: Heart }
];

const PANEL = "rounded-2xl bg-subtle/45";
const FOCUS = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2";
const PAGE = "bg-page pm-account-fade";
const WIDTH = "mx-auto w-full max-w-[74rem] px-4 py-6 sm:px-6 sm:py-8 lg:px-8 lg:py-10";

/* ------------------------------ Orders data ------------------------------ */

function useAccountOrders() {
  const session = useSession();
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    if (!session.user) {
      setOrders([]);
      setLoading(false);
      return;
    }
    if (session.claimReadyFor !== session.user.id) {
      setLoading(true);
      return;
    }
    let alive = true;
    setLoading(true);
    setError(null);
    void listOrders()
      .then(async (rows) => {
        if (!alive) return;
        const ids = new Set(rows.map((order) => order.id));
        const references = new Set(rows.map((order) => order.reference));
        const userEmail = (session.user?.email ?? "").trim().toLowerCase();
        const missingGuestRefs = guestOrderRefs().filter(
          (ref) =>
            !ids.has(ref.id) &&
            !references.has(ref.number) &&
            (!userEmail || !ref.email || ref.email.trim().toLowerCase() === userEmail)
        );
        const guestFetched = (
          await Promise.all(
            missingGuestRefs.slice(0, 10).map((ref) =>
              getOrderByReference(ref.number, ref.email, ref.token).catch(() => null)
            )
          )
        ).filter((order): order is Order => Boolean(order));

        if (!alive) return;
        const mergedRemote = [...rows, ...guestFetched];
        const mergedIds = new Set(mergedRemote.map((order) => order.id));
        const mergedRefs = new Set(mergedRemote.map((order) => order.reference));
        const localOnly = session.orders.filter(
          (order) =>
            !mergedIds.has(order.id) &&
            !mergedRefs.has(order.reference) &&
            (!userEmail || !order.email || order.email.trim().toLowerCase() === userEmail)
        );
        setOrders([...localOnly, ...mergedRemote].sort((a, b) => b.placedAt.localeCompare(a.placedAt)));
      })
      .catch((cause) => {
        if (alive) setError(cause instanceof Error ? cause.message : "Your orders could not be loaded.");
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [session.user, session.claimReadyFor, session.orders, reloadKey]);

  const reload = useCallback(() => setReloadKey((key) => key + 1), []);
  useEffect(() => {
    const onFocus = () => setReloadKey((key) => key + 1);
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, []);
  return { orders, loading, error, reload };
}

/* --------------------------------- Shell --------------------------------- */

export function AccountApp({ section, orderId }: { section: AccountSection; orderId?: string }) {
  const session = useSession();
  const account = session.account;

  if (!session.hydrated || (session.accountLoading && !account)) {
    return <AccountSkeleton label="Loading your account" />;
  }

  if (!account) {
    return (
      <div className={PAGE}>
        <div className={WIDTH}>
          <Breadcrumbs trail={[{ label: "Home", href: "/" }, { label: "Account" }]} />
          <div className="mt-6 grid items-start gap-6 md:grid-cols-[minmax(0,1fr)_minmax(0,20rem)]">
            <PaperTicketHeader
              title="My account"
              subtitle="Sign in for orders, downloadable GST bills, saved addresses & wishlist."
              metrics={[
                { label: "Orders", value: "Live tracking" },
                { label: "Bills", value: "1-click PDF" },
                { label: "Guest orders", value: "Auto-sync by email" }
              ]}
            />
            <div className="flex flex-col gap-2.5 rounded-2xl bg-subtle/45 p-5">
              <ButtonLink href="/login?next=/account" fullWidth className="h-12 rounded-full">
                Sign in <ArrowRight className="size-4" aria-hidden />
              </ButtonLink>
              <ButtonLink
                href="/register?next=/account"
                variant="secondary"
                fullWidth
                className="h-12 rounded-full !border-0 !bg-surface text-ink hover:!bg-hair"
              >
                Create an account
              </ButtonLink>
              <ButtonLink href="/track-order" variant="ghost" fullWidth className="h-11 rounded-full">
                Track a guest order
              </ButtonLink>
              {session.accountError && (
                <p className="mt-1 rounded-xl bg-danger-wash px-3.5 py-2 text-caption text-ink" role="alert">
                  {session.accountError}
                </p>
              )}
              {!isSupabaseConfigured && (
                <Notice tone="warning" title="Offline mode">
                  Supabase env keys not connected in this preview.
                </Notice>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  return <AccountShell account={account} section={section} orderId={orderId} />;
}

function AccountSkeleton({ label }: { label: string }) {
  return (
    <div className={PAGE} role="status">
      <span className="sr-only">{label}</span>
      <div className={WIDTH}>
        <Skeleton className="h-4 w-40" />
        <div className="mt-6 flex items-center gap-4 border-b border-line pb-6">
          <Skeleton className="size-14 rounded-full" />
          <div className="flex-1">
            <Skeleton className="h-6 w-48" />
            <Skeleton className="mt-2 h-4 w-56" />
          </div>
        </div>
        <div className="mt-6 grid grid-cols-3 gap-3 sm:gap-4">
          <Skeleton className="h-24 rounded-2xl" />
          <Skeleton className="h-24 rounded-2xl" />
          <Skeleton className="h-24 rounded-2xl" />
        </div>
        <div className="mt-6 grid gap-6 lg:grid-cols-[14rem_minmax(0,1fr)]">
          <Skeleton className="hidden h-52 rounded-2xl lg:block" />
          <Skeleton className="h-64 rounded-2xl" />
        </div>
      </div>
    </div>
  );
}

function AccountShell({ account, section, orderId }: { account: CustomerAccount; section: AccountSection; orderId?: string }) {
  const session = useSession();
  const router = useRouter();
  const activeTabRef = useRef<HTMLAnchorElement | null>(null);
  const autoSavedAddressFor = useRef<string | null>(null);
  const orderData = useAccountOrders();

  useEffect(() => {
    activeTabRef.current?.scrollIntoView({ block: "nearest", inline: "center" });
  }, [section]);

  useEffect(() => {
    if (orderData.loading || account.addresses.length > 0 || orderData.orders.length === 0) return;
    if (autoSavedAddressFor.current === account.id) return;
    autoSavedAddressFor.current = account.id;

    for (const order of orderData.orders) {
      const addr = order.shippingAddress;
      const phone = normaliseMobile(addr.phone || account.phone || "");
      const pincode = addr.pincode.trim();
      const recipientName = (addr.recipientName || account.fullName || "").trim();
      if (!addr.line1.trim() || !addr.city.trim() || !addr.state.trim() || validatePincode(pincode) || validatePhone(phone) || !recipientName) {
        continue;
      }
      void session
        .saveAddress({
          id: "",
          label: addr.label?.trim() || "Home",
          recipientName,
          phone,
          line1: addr.line1.trim(),
          line2: addr.line2?.trim() || null,
          landmark: addr.landmark?.trim() || null,
          city: addr.city.trim(),
          state: addr.state.trim(),
          pincode,
          isDefaultShipping: true,
          isDefaultBilling: true
        })
        .catch(() => undefined);
      break;
    }
  }, [account.id, account.addresses.length, account.fullName, account.phone, orderData.loading, orderData.orders, session]);

  const initials =
    account.fullName
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() ?? "")
      .join("") || "PM";

  const activeId = section === "order" ? "orders" : section;

  return (
    <div className={PAGE}>
      <div className={WIDTH}>
        <Breadcrumbs
          trail={[
            { label: "Home", href: "/" },
            { label: "Account", href: "/account" },
            ...(section !== "overview" ? [{ label: NAV.find((item) => item.id === activeId)?.label ?? "Order" }] : [])
          ]}
        />

        <div className="pm-offer-paper-cut-wrap mt-6">
          <header className="pm-paper-slip flex flex-wrap items-center justify-between gap-4 rounded-t-2xl px-5 py-5 sm:px-7">
            <div className="flex min-w-0 items-center gap-3.5 sm:gap-4">
              <span
                className="grid size-14 shrink-0 place-items-center rounded-full text-[1.125rem] font-extrabold tracking-[0.02em] sm:size-16 sm:text-[1.25rem]"
                style={{ backgroundColor: "var(--pm-paper-tint)", color: "var(--pm-paper-ink)" }}
                aria-hidden
              >
                {initials}
              </span>
              <div className="min-w-0">
                <h1 className="truncate font-display text-[1.45rem] font-extrabold leading-tight tracking-[-0.015em] sm:text-[1.75rem]">
                  {account.fullName}
                </h1>
                <p className="mt-0.5 truncate text-body-sm opacity-80">{account.email}</p>
              </div>
            </div>
            <Button
              variant="secondary"
              size="md"
              onClick={async () => {
                await session.signOut();
                router.replace("/login");
                router.refresh();
              }}
              aria-label="Sign out"
              className="!h-10 shrink-0 !gap-2 rounded-full !border-0 !bg-surface !px-4 text-body-sm font-semibold text-ink hover:!bg-subtle"
            >
              <LogOut className="size-4" aria-hidden />
              <span>Sign out</span>
            </Button>
          </header>
          <div className="pm-paper-edge-soft pointer-events-none" aria-hidden />
        </div>

        {session.legacyPrompt && section === "overview" && <LegacyImportBanner onImported={orderData.reload} />}

        <div className="sticky top-[var(--pm-header-h)] z-30 -mx-4 mt-2 overflow-x-auto border-b border-line bg-page/95 px-4 backdrop-blur [scrollbar-width:none] [&::-webkit-scrollbar]:hidden sm:-mx-6 sm:px-6 lg:hidden">
          <nav aria-label="Account sections" className="flex w-max snap-x snap-mandatory scroll-pl-4 gap-6">
            {NAV.map((item) => {
              const active = activeId === item.id;
              return (
                <Link
                  key={item.id}
                  ref={active ? activeTabRef : undefined}
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={`relative inline-flex h-12 shrink-0 snap-start items-center text-body-sm whitespace-nowrap transition-colors ${FOCUS} ${active ? "font-semibold text-ink after:absolute after:bottom-0 after:left-0 after:right-0 after:h-[2px] after:bg-ink" : "font-medium text-muted hover:text-ink"
                    }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="mt-6 grid items-start gap-8 lg:mt-8 lg:grid-cols-[13.5rem_minmax(0,1fr)] lg:gap-10">
          <nav
            aria-label="Account sections"
            className="hidden lg:sticky lg:top-[calc(var(--pm-header-h)+2rem)] lg:flex lg:flex-col lg:gap-1 lg:self-start"
          >
            {NAV.map((item) => {
              const active = activeId === item.id;
              const Icon = item.icon;
              return (
                <Link
                  key={item.id}
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={`flex h-11 items-center gap-3 rounded-full px-4 text-body-sm transition-colors ${FOCUS} ${active
                    ? "bg-subtle font-semibold text-ink"
                    : "font-medium text-muted hover:bg-subtle/50 hover:text-ink"
                    }`}
                >
                  <Icon className="size-4 shrink-0" aria-hidden />
                  {item.label}
                </Link>
              );
            })}
          </nav>

          <main className="min-w-0">
            <div key={section} className="pm-account-panel">
              {section === "overview" && (
                <Overview
                  account={account}
                  orderCount={orderData.loading ? null : orderData.orders.length}
                  latestOrder={orderData.loading ? null : orderData.orders[0] ?? null}
                />
              )}
              {section === "orders" && (
                <OrderHistory orders={orderData.orders} loading={orderData.loading} error={orderData.error} onRetry={orderData.reload} />
              )}
              {section === "order" && (
                <OrderDetail orders={orderData.orders} loading={orderData.loading} error={orderData.error} orderId={orderId ?? ""} onRetry={orderData.reload} />
              )}
              {section === "addresses" && <AddressBook account={account} />}
              {section === "wishlist" && <WishlistView inAccount />}
            </div>
          </main>
        </div>
      </div>
    </div>
  );
}

function LegacyImportBanner({ onImported }: { onImported: () => void }) {
  const session = useSession();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const snapshot = session.legacyPrompt;
  if (!snapshot) return null;

  const parts = [
    snapshot.fullName || snapshot.phone ? "profile details" : null,
    snapshot.addresses.length ? `${snapshot.addresses.length} address${snapshot.addresses.length === 1 ? "" : "es"}` : null,
    snapshot.wishlist.length ? `${snapshot.wishlist.length} saved board${snapshot.wishlist.length === 1 ? "" : "s"}` : null,
    snapshot.orders.length ? `${snapshot.orders.length} order${snapshot.orders.length === 1 ? "" : "s"}` : null
  ].filter(Boolean) as string[];

  const run = async () => {
    setBusy(true);
    try {
      const result = await session.importLegacy();
      if (!result) return;
      const copied = result.profileUpdated || result.addressesImported || result.boardsImported || result.ordersImported;
      toast.push(
        copied
          ? `Moved onto your account: ${[
            result.profileUpdated ? "profile" : null,
            result.addressesImported ? `${result.addressesImported} address${result.addressesImported === 1 ? "" : "es"}` : null,
            result.boardsImported ? `${result.boardsImported} board${result.boardsImported === 1 ? "" : "s"}` : null,
            result.ordersImported ? `${result.ordersImported} order${result.ordersImported === 1 ? "" : "s"}` : null
          ]
            .filter(Boolean)
            .join(", ")}.`
          : "Nothing could be copied automatically. Check the details in your account.",
        copied ? "success" : "error"
      );
      if (result.skipped.length > 0) {
        toast.push(`${result.skipped.length} old item${result.skipped.length === 1 ? "" : "s"} could not be copied: ${result.skipped[0]}`, "info");
      }
      onImported();
    } catch (error) {
      toast.push(error instanceof Error ? error.message : "The old profile could not be imported.", "error");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mt-5 rounded-2xl bg-subtle/60 px-5 py-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-body-sm font-semibold text-ink">This browser still has an old Plusmark profile</p>
          <p className="mt-0.5 text-caption leading-relaxed text-muted">
            {parts.join(", ")}. Move what is still valid onto your account.
          </p>
        </div>
        <div className="flex shrink-0 gap-2">
          <Button size="sm" className="h-9 rounded-full px-4" onClick={run} disabled={busy}>
            {busy ? "Moving…" : "Move to my account"}
          </Button>
          <Button size="sm" variant="ghost" className="h-9 rounded-full px-3" onClick={session.dismissLegacy} disabled={busy}>
            Not now
          </Button>
        </div>
      </div>
    </div>
  );
}

/* -------------------------------- Overview ------------------------------- */

function Overview({
  account,
  orderCount,
  latestOrder
}: {
  account: CustomerAccount;
  orderCount: number | null;
  latestOrder: Order | null;
}) {
  const session = useSession();
  const wishlist = useWishlist();
  const toast = useToast();
  const [editing, setEditing] = useState(false);
  const [fullName, setFullName] = useState(account.fullName);
  const [phone, setPhone] = useState(account.phone ?? "");
  const [errors, setErrors] = useState<Record<string, string | null>>({});
  const [saving, setSaving] = useState(false);
  const [editingEmail, setEditingEmail] = useState(false);
  const [newEmail, setNewEmail] = useState(account.email);
  const [emailError, setEmailError] = useState<string | null>(null);
  const [emailNotice, setEmailNotice] = useState<string | null>(null);
  const [emailBusy, setEmailBusy] = useState(false);

  const defaultAddress = account.addresses.find((entry) => entry.isDefaultShipping) ?? account.addresses[0] ?? null;

  const startEditing = () => {
    setFullName(account.fullName);
    setPhone(account.phone ?? "");
    setErrors({});
    setEditing(true);
  };

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    if (saving) return;
    const next = {
      fullName: validateName(fullName),
      phone: validatePhone(phone)
    };
    setErrors(next);
    if (Object.values(next).some(Boolean)) return;
    setSaving(true);
    try {
      await session.updateProfile({ fullName: fullName.trim(), phone: phone.trim() });
      setEditing(false);
      toast.push("Profile updated.", "success");
    } catch (error) {
      toast.push(error instanceof Error ? error.message : "Your profile could not be saved.", "error");
    } finally {
      setSaving(false);
    }
  };

  const saveEmail = async (event: React.FormEvent) => {
    event.preventDefault();
    if (emailBusy) return;
    const emailValidation = validateEmail(newEmail);
    setEmailError(emailValidation);
    if (emailValidation) return;
    setEmailBusy(true);
    try {
      const message = await changeEmail(newEmail);
      setEmailNotice(message);
      setEditingEmail(false);
      toast.push("Confirmation email sent.", "success");
    } catch (error) {
      setEmailError(error instanceof Error ? error.message : "The email could not be changed right now.");
    } finally {
      setEmailBusy(false);
    }
  };

  const completeness = [
    Boolean(account.fullName.trim()),
    Boolean(account.email),
    Boolean(account.phone),
    Boolean(defaultAddress)
  ].filter(Boolean).length;
  const percent = Math.round((completeness / 4) * 100);
  const missing = [!account.phone ? "mobile number" : null, !defaultAddress ? "default delivery address" : null].filter(Boolean) as string[];

  return (
    <div className="flex flex-col gap-8">
      <div className="grid grid-cols-3 gap-3 sm:gap-4">
        <AccountStat icon={Package} label="Orders" shortLabel="Orders" value={orderCount} href="/account/orders" />
        <AccountStat icon={MapPin} label="Saved addresses" shortLabel="Addresses" value={account.addresses.length} href="/account/addresses" />
        <AccountStat icon={Heart} label="Saved boards" shortLabel="Saved" value={wishlist.slugs.length} href="/account/wishlist" />
      </div>

      {percent < 100 && (
        <section
          className="rounded-2xl bg-subtle/45 px-5 py-4"
          aria-labelledby="profile-completeness"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p id="profile-completeness" className="text-caption font-medium text-ink">
              Profile {percent}% complete — add your {missing.join(" and ")} for faster checkout
            </p>
            <Link
              href={!defaultAddress ? "/account/addresses" : "#profile-details"}
              onClick={
                !defaultAddress
                  ? undefined
                  : (e) => {
                    e.preventDefault();
                    startEditing();
                  }
              }
              className={`text-caption font-medium text-ink underline decoration-line-strong underline-offset-4 hover:decoration-ink ${FOCUS}`}
            >
              {!defaultAddress ? "Add address" : "Add mobile"}
            </Link>
          </div>
          <div
            className="mt-2.5 h-1 overflow-hidden rounded-full bg-hair"
            role="progressbar"
            aria-labelledby="profile-completeness"
            aria-valuenow={percent}
            aria-valuemin={0}
            aria-valuemax={100}
          >
            <div className="h-full rounded-full bg-ink/70 transition-[width] duration-300" style={{ width: `${percent}%` }} />
          </div>
        </section>
      )}

      <section aria-labelledby="profile-details">
        <div className="flex items-center justify-between gap-3 border-b border-line pb-3">
          <h2 id="profile-details" className="text-[1.125rem] font-semibold leading-tight text-ink">
            Profile details
          </h2>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => (editing ? setEditing(false) : startEditing())}
            aria-expanded={editing}
            className="h-9 shrink-0 rounded-full border-0 bg-subtle px-4 text-ink hover:bg-hair"
          >
            <Pencil className="size-3.5" aria-hidden />
            {editing ? "Cancel" : "Edit"}
          </Button>
        </div>

        {editing ? (
          <form onSubmit={save} noValidate className="mt-5 grid gap-4 sm:grid-cols-2">
            <TextField
              id="profile-name"
              label="Full name"
              required
              value={fullName}
              onChange={(event) => setFullName(event.target.value)}
              error={errors.fullName}
            />
            <TextField
              id="profile-phone"
              label="Mobile number"
              required
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              placeholder="9876543210"
              value={phone}
              onChange={(event) => setPhone(event.target.value)}
              error={errors.phone}
            />
            <p className="text-caption leading-relaxed text-muted sm:col-span-2">
              Email changes need a confirmation link, so they are handled separately below.
            </p>
            <div className="flex flex-wrap gap-3 sm:col-span-2">
              <Button type="submit" className="rounded-full px-6" disabled={saving}>
                {saving ? "Saving…" : "Save changes"}
              </Button>
              <Button
                type="button"
                variant="secondary"
                className="rounded-full border-0 bg-subtle px-5 text-ink hover:bg-hair"
                onClick={() => setEditing(false)}
                disabled={saving}
              >
                Cancel
              </Button>
            </div>
          </form>
        ) : (
          <dl className="mt-5 grid gap-x-10 gap-y-6 sm:grid-cols-2">
            <ProfileRow term="Full name" detail={account.fullName} onAdd={startEditing} />
            <ProfileRow
              term="Email"
              detail={account.email}
              badge="Primary"
              action={{ label: "Change", onClick: () => setEditingEmail((value) => !value) }}
            />
            <ProfileRow term="Phone" detail={account.phone} onAdd={startEditing} />
            <ProfileRow
              term="Default delivery address"
              detail={defaultAddress ? `${defaultAddress.line1}, ${defaultAddress.city}, ${defaultAddress.state} ${defaultAddress.pincode}` : null}
              action={{ label: defaultAddress ? "Manage" : "+ Add", href: "/account/addresses" }}
            />
          </dl>
        )}

        {editingEmail && (
          <form onSubmit={saveEmail} noValidate className="mt-5 flex flex-col gap-3 rounded-2xl bg-subtle/50 p-5">
            <TextField
              id="profile-email"
              label="New email"
              required
              type="email"
              inputMode="email"
              autoComplete="email"
              value={newEmail}
              onChange={(event) => setNewEmail(event.target.value)}
              error={emailError}
              hint="We send a confirmation link to the new address before anything changes."
            />
            <div className="flex flex-wrap gap-3">
              <Button type="submit" size="sm" className="h-10 rounded-full px-5" disabled={emailBusy}>
                {emailBusy ? "Sending…" : "Send confirmation link"}
              </Button>
              <Button
                type="button"
                size="sm"
                variant="secondary"
                className="h-10 rounded-full border-0 bg-surface px-4 text-ink hover:bg-hair"
                onClick={() => setEditingEmail(false)}
                disabled={emailBusy}
              >
                Cancel
              </Button>
            </div>
          </form>
        )}

        {emailNotice && (
          <p className="mt-4 rounded-xl bg-success-wash px-4 py-2.5 text-caption text-ink" role="status">
            {emailNotice}
          </p>
        )}
      </section>

      {latestOrder && (
        <section
          className={
            latestOrder.status === "cancelled"
              ? "rounded-2xl border border-danger/25 bg-danger-wash/70 p-5 text-ink"
              : "pm-paper-slip rounded-2xl p-5"
          }
        >
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="min-w-0">
              <p className="text-[0.6875rem] font-semibold uppercase tracking-[0.07em] opacity-75">
                Latest order
              </p>
              <div className="mt-1.5 flex flex-wrap items-center gap-2.5">
                <CopyCodePill code={latestOrder.reference} size="sm" copiedToast={`Order ${latestOrder.reference} copied.`} />
                <StatusBadge status={latestOrder.status} demo={!isSupabaseConfigured && latestOrder.isDemo} />
                <span className="tabular text-caption opacity-85">
                  {formatDate(latestOrder.placedAt)} · {latestOrder.totals.totalInr === null ? "Freight open" : formatInr(latestOrder.totals.totalInr)}
                </span>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <OrderBillButton order={latestOrder} label="Download Bill" />
              <ButtonLink
                href={`/track-order?ref=${encodeURIComponent(latestOrder.reference)}`}
                variant="secondary"
                size="sm"
                className="h-10 rounded-full !border-0 !bg-surface px-4 text-ink hover:!bg-subtle"
              >
                Track
              </ButtonLink>
              <ButtonLink
                href={orderDetailHref(latestOrder.id)}
                size="sm"
                className="h-10 rounded-full px-4"
              >
                Details <ArrowRight className="size-3.5" aria-hidden />
              </ButtonLink>
            </div>
          </div>
        </section>
      )}

      <div className="flex flex-wrap items-center gap-3 pt-1">
        <ButtonLink href="/shop" className="h-11 rounded-full px-6">
          Continue shopping <ArrowRight className="size-4" aria-hidden />
        </ButtonLink>
        <ButtonLink
          href="/account/wishlist"
          variant="secondary"
          className="h-11 rounded-full border-0 bg-subtle px-6 text-ink hover:bg-hair"
        >
          <Heart className="size-4" aria-hidden />
          Saved boards
        </ButtonLink>
      </div>

      <PersonalizedShelf mode="both" maxItems={8} compact />
    </div>
  );
}

function AccountStat({
  icon: Icon,
  label,
  shortLabel,
  value,
  href
}: {
  icon: LucideIcon;
  label: string;
  shortLabel: string;
  value: number | null;
  href: string;
}) {
  return (
    <Link
      href={href}
      className={`group flex flex-col justify-between gap-3 rounded-2xl bg-subtle/50 p-4 transition-colors hover:bg-[var(--pm-paper-soft)] sm:p-5 ${FOCUS}`}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-caption font-medium text-muted">
          <Icon className="size-3.5 shrink-0" aria-hidden />
          <span className="sm:hidden">{shortLabel}</span>
          <span className="hidden sm:inline">{label}</span>
        </span>
        <ArrowUpRight className="hidden size-4 text-muted opacity-0 transition-opacity duration-200 group-hover:opacity-100 sm:block" aria-hidden />
      </div>
      <span className="tabular text-[1.5rem] font-semibold leading-none tracking-tight text-ink sm:text-[2rem]">
        {value === null ? <span className="inline-block h-7 w-10 rounded bg-hair/70 sm:h-8" aria-hidden /> : value}
      </span>
    </Link>
  );
}

function ProfileRow({
  term,
  detail,
  badge,
  onAdd,
  action
}: {
  term: string;
  detail: string | null;
  badge?: string;
  onAdd?: () => void;
  action?: { label: string; onClick?: () => void; href?: string };
}) {
  return (
    <div className="min-w-0">
      <dt className="text-caption text-muted">{term}</dt>
      {detail ? (
        <dd className="mt-1 flex flex-wrap items-center gap-2 text-body-sm font-medium text-ink">
          <span className="break-words">{detail}</span>
          {badge && <span className="rounded-full bg-subtle px-2.5 py-0.5 text-[0.6875rem] font-medium text-muted">{badge}</span>}
          {action && (
            <span className="text-caption font-medium">
              {action.href ? (
                <Link href={action.href} className={`rounded text-muted underline decoration-line-strong underline-offset-4 hover:text-ink ${FOCUS}`}>
                  {action.label}
                </Link>
              ) : (
                <button type="button" onClick={action.onClick} className={`rounded text-muted underline decoration-line-strong underline-offset-4 hover:text-ink ${FOCUS}`}>
                  {action.label}
                </button>
              )}
            </span>
          )}
        </dd>
      ) : (
        <dd className="mt-1 flex flex-wrap items-center gap-2">
          <span className="text-body-sm italic text-muted">Not added</span>
          {onAdd ? (
            <button
              type="button"
              onClick={onAdd}
              className={`rounded text-caption font-medium text-ink underline decoration-line-strong underline-offset-4 transition-colors hover:decoration-ink ${FOCUS}`}
            >
              + Add
            </button>
          ) : action?.href ? (
            <Link
              href={action.href}
              className={`rounded text-caption font-medium text-ink underline decoration-line-strong underline-offset-4 transition-colors hover:decoration-ink ${FOCUS}`}
            >
              {action.label}
            </Link>
          ) : null}
        </dd>
      )}
    </div>
  );
}

function AccountEmpty({
  icon: Icon,
  title,
  body,
  action
}: {
  icon: LucideIcon;
  title: string;
  body: string;
  action?: { label: string; href?: string; onClick?: () => void };
}) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-2xl bg-subtle/40 px-6 py-12 text-center">
      <span className="grid size-12 place-items-center rounded-full bg-surface text-ink">
        <Icon className="size-5" aria-hidden />
      </span>
      <h3 className="text-h4 font-semibold text-ink">{title}</h3>
      <p className="max-w-[38ch] text-body-sm leading-relaxed text-muted">{body}</p>
      {action &&
        (action.href ? (
          <ButtonLink href={action.href} size="sm" className="mt-1 h-11 rounded-full px-5">
            {action.label}
          </ButtonLink>
        ) : (
          <Button size="sm" className="mt-1 h-11 rounded-full px-5" onClick={action.onClick}>
            {action.label}
          </Button>
        ))}
    </div>
  );
}

/* --------------------------------- Orders -------------------------------- */

function OrdersSkeleton() {
  return (
    <div className="flex flex-col gap-4" role="status" aria-live="polite">
      <span className="sr-only">Loading orders</span>
      {Array.from({ length: 2 }, (_, index) => (
        <div key={index} className={`${PANEL} p-5`}>
          <Skeleton className="h-5 w-36" />
          <Skeleton className="mt-2 h-4 w-56" />
          <div className="mt-4 flex items-center gap-3">
            <Skeleton className="size-14 rounded-xl" />
            <div className="flex-1">
              <Skeleton className="h-4 w-2/3" />
              <Skeleton className="mt-2 h-3 w-1/3" />
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

function DeliveredOrderReviewModal({
  target,
  defaultAuthor,
  onClose
}: {
  target: { slug: string; name: string } | null;
  defaultAuthor: string;
  onClose: () => void;
}) {
  const toast = useToast();
  const [rating, setRating] = useState(5);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [authorName, setAuthorName] = useState(defaultAuthor);
  const [errors, setErrors] = useState<Record<string, string | null>>({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!target) return;
    setRating(5);
    setTitle("");
    setBody("");
    setAuthorName(defaultAuthor);
    setErrors({});
  }, [target, defaultAuthor]);

  if (!target) return null;

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    const check = validateReview({ rating, title, body });
    if (check) {
      setErrors({ [check.field ?? "form"]: check.message });
      return;
    }
    setSaving(true);
    setErrors({});
    try {
      const saved = await saveProductReview({
        productSlug: target.slug,
        rating,
        title,
        body,
        authorName
      });
      toast.push(
        saved.status === "pending"
          ? "Review received and queued for moderation."
          : `Thanks! Your review for ${target.name} is published.`,
        "success"
      );
      onClose();
    } catch (err) {
      if (err instanceof ReviewError) {
        setErrors({ [err.field ?? "form"]: err.message });
      } else {
        setErrors({ form: err instanceof Error ? err.message : "Could not submit review." });
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={Boolean(target)}
      onClose={onClose}
      title={`Review ${target.name}`}
      description="Verified buyer review for your delivered Plusmark order."
      size="md"
    >
      <form onSubmit={(e) => void submit(e)} className="flex flex-col gap-4" noValidate>
        <div className="flex flex-col gap-1.5">
          <span className="text-caption font-semibold text-ink">Your rating</span>
          <div className="flex items-center gap-1.5">
            {[1, 2, 3, 4, 5].map((value) => (
              <button
                key={value}
                type="button"
                onClick={() => setRating(value)}
                aria-label={`${value} out of 5 stars`}
                className="flex size-10 items-center justify-center rounded-xl bg-subtle/60 transition-colors hover:bg-[var(--pm-paper-soft)]"
              >
                <Star
                  className={`size-5 ${value <= rating ? "fill-rating text-rating" : "text-hair-strong"}`}
                  strokeWidth={1.6}
                  aria-hidden
                />
              </button>
            ))}
          </div>
          {errors.rating && <p className="text-caption font-medium text-danger">{errors.rating}</p>}
        </div>

        <TextField
          id="order-review-headline"
          label="Headline"
          required
          maxLength={REVIEW_LIMITS.titleMax}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="e.g. Clean finish and solid aluminium frame"
          error={errors.title}
        />

        <TextArea
          id="order-review-body"
          label="Your review"
          required
          rows={4}
          maxLength={REVIEW_LIMITS.bodyMax}
          value={body}
          onChange={(e) => setBody(e.target.value)}
          placeholder="Tell buyers about surface wiping, mounting hardware, or delivery condition…"
          error={errors.body}
        />

        <TextField
          id="order-review-author"
          label="Your name"
          maxLength={60}
          value={authorName}
          onChange={(e) => setAuthorName(e.target.value)}
          placeholder="Displayed next to your review"
        />

        {errors.form && (
          <p role="alert" className="text-caption font-medium text-danger">
            {errors.form}
          </p>
        )}

        <div className="flex flex-wrap justify-end gap-2 pt-1">
          <Button type="button" variant="secondary" className="rounded-full" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={saving} disabled={saving} className="rounded-full px-5">
            Submit review
          </Button>
        </div>
      </form>
    </Modal>
  );
}

function OrderHistory({
  orders,
  loading,
  error,
  onRetry
}: {
  orders: Order[];
  loading: boolean;
  error: string | null;
  onRetry: () => void;
}) {
  const session = useSession();
  const [reviewTarget, setReviewTarget] = useState<{ slug: string; name: string } | null>(null);
  const [expandedOrders, setExpandedOrders] = useState<Record<string, boolean>>({});
  const toggleOrderItems = (orderId: string) =>
    setExpandedOrders((cur) => ({ ...cur, [orderId]: !cur[orderId] }));
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-baseline justify-between gap-2 pb-1">
        <div>
          <h2 className="text-[1.125rem] font-bold leading-tight text-ink">Orders &amp; Bills</h2>
          <p className="mt-0.5 text-caption text-muted">
            Track status or download any order bill as PDF.
          </p>
        </div>
        {orders.length > 0 && (
          <span className="tabular rounded-full bg-subtle px-3 py-1 text-caption font-semibold text-ink">
            {orders.length} {orders.length === 1 ? "order" : "orders"}
          </span>
        )}
      </div>

      {loading ? (
        <OrdersSkeleton />
      ) : error ? (
        <Notice tone="danger" title="Orders could not be loaded">
          {error}
          <div className="mt-2">
            <Button size="sm" variant="secondary" className="rounded-full" onClick={onRetry}>
              Try again
            </Button>
          </div>
        </Notice>
      ) : orders.length === 0 ? (
        <AccountEmpty
          icon={Package}
          title="No orders yet"
          body="Orders placed with your account or checkout email appear here."
          action={{ label: "Browse boards", href: "/shop" }}
        />
      ) : (
        <ul className="flex flex-col gap-4">
          {orders.map((order) => (
            <li key={order.id} className="rounded-2xl bg-subtle/40 p-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex min-w-0 flex-wrap items-center gap-2.5">
                  <Link href={orderDetailHref(order.id)} className={`text-body font-bold text-ink transition-colors hover:underline ${FOCUS}`}>
                    {order.reference}
                  </Link>
                  <CopyCodePill code={order.reference} size="sm" copiedToast={`Order ${order.reference} copied.`} />
                  <span className="text-caption text-muted">
                    {formatDate(order.placedAt)} · {order.lines.length} {order.lines.length === 1 ? "item" : "items"}
                  </span>
                </div>
                <StatusBadge status={order.status} demo={!isSupabaseConfigured && order.isDemo} />
              </div>

              {order.lines.length > 0 && (() => {
                const isExpanded = Boolean(expandedOrders[order.id]);
                const hasMore = order.lines.length > 1;
                const shownLines = isExpanded || !hasMore ? order.lines : [order.lines[0]];
                const extraCount = order.lines.length - 1;
                return (
                  <div className="mt-4">
                    <ul className="flex flex-col gap-3">
                      {shownLines.map((line) => {
                        const product = getProduct(line.slug);
                        return (
                          <li key={line.id} className="flex items-center gap-3.5">
                            <Link
                              href={productPath(line.slug)}
                              className={`relative grid size-14 shrink-0 place-items-center overflow-hidden rounded-xl bg-surface p-1 ${FOCUS}`}
                              aria-label={`${line.name} — view product`}
                            >
                              <ProductImage asset={product?.media[0] ?? null} name={line.name} categoryId={product?.categoryId} preset="thumb" sizes="56px" className="h-full w-full object-contain" />
                            </Link>
                            <div className="min-w-0 flex-1">
                              <Link href={productPath(line.slug)} className="line-clamp-1 text-body-sm font-medium text-ink transition-colors hover:underline">
                                {line.name}
                              </Link>
                              <p className="mt-0.5 text-caption text-muted">
                                {line.variantLabel} · Qty {line.quantity}
                              </p>
                              {order.status === "delivered" && line.slug && (
                                <button
                                  type="button"
                                  onClick={() => setReviewTarget({ slug: line.slug, name: line.name })}
                                  className="mt-1.5 inline-flex items-center gap-1 rounded-full bg-[var(--pm-paper-soft)] px-2.5 py-1 text-[0.75rem] font-semibold text-[var(--pm-paper-ink)] transition-opacity hover:opacity-85"
                                >
                                  <Star className="size-3 fill-current" aria-hidden />
                                  Write review
                                </button>
                              )}
                            </div>
                            <span className="tabular shrink-0 text-body-sm font-semibold text-ink">{formatInr(line.lineTotalInr)}</span>
                          </li>
                        );
                      })}
                    </ul>
                    {hasMore && (
                      <button
                        type="button"
                        aria-expanded={isExpanded}
                        onClick={() => toggleOrderItems(order.id)}
                        className={`mt-3 inline-flex items-center gap-1.5 rounded-full bg-surface px-3 py-1.5 text-caption font-medium text-ink ring-1 ring-line/80 transition-colors hover:bg-subtle ${FOCUS}`}
                      >
                        {isExpanded ? (
                          <>
                            <ChevronUp className="size-3.5" aria-hidden />
                            <span>Show fewer items</span>
                          </>
                        ) : (
                          <>
                            <ChevronDown className="size-3.5" aria-hidden />
                            <span>
                              +{extraCount} more product{extraCount > 1 ? "s" : ""} · Expand
                            </span>
                          </>
                        )}
                      </button>
                    )}
                  </div>
                );
              })()}

              <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-line/50 pt-4">
                <p className="text-caption text-muted">
                  Total <span className="tabular ml-1 text-body font-bold text-ink">{order.totals.totalInr === null ? "Freight open" : formatInr(order.totals.totalInr)}</span>
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  <OrderBillButton order={order} label="Download Bill" />
                  <ButtonLink
                    href={`/track-order?ref=${encodeURIComponent(order.reference)}`}
                    variant="secondary"
                    size="sm"
                    className="h-10 rounded-full !border-0 !bg-surface px-4 text-ink hover:!bg-hair"
                  >
                    Track
                  </ButtonLink>
                  <ButtonLink
                    href={orderDetailHref(order.id)}
                    size="sm"
                    className="h-10 rounded-full px-4"
                  >
                    Details <ArrowRight className="size-3.5" aria-hidden />
                  </ButtonLink>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}

      <DeliveredOrderReviewModal
        target={reviewTarget}
        defaultAuthor={session.account?.fullName ?? ""}
        onClose={() => setReviewTarget(null)}
      />
    </div>
  );
}

function OrderDetail({
  orders,
  loading,
  error,
  orderId,
  onRetry
}: {
  orders: Order[];
  loading: boolean;
  error: string | null;
  orderId: string;
  onRetry: () => void;
}) {
  const session = useSession();
  const [reviewTarget, setReviewTarget] = useState<{ slug: string; name: string } | null>(null);
  if (loading) {
    return (
      <div className={`${PANEL} p-6`} role="status">
        <span className="sr-only">Loading order</span>
        <Skeleton className="h-5 w-32" />
        <Skeleton className="mt-3 h-7 w-48" />
        <Skeleton className="mt-2 h-4 w-36" />
        <Skeleton className="mt-6 h-40 w-full" />
      </div>
    );
  }

  if (error) {
    return (
      <Notice tone="danger" title="This order could not be loaded">
        {error}
        <div className="mt-2">
          <Button size="sm" variant="secondary" className="rounded-full" onClick={onRetry}>
            Try again
          </Button>
        </div>
      </Notice>
    );
  }

  const order = orders.find((item) => item.id === orderId);

  if (!order) {
    return (
      <AccountEmpty
        icon={Package}
        title="This order is not in your account"
        body="It may have been placed with a different email. Look it up with the order reference and email used at checkout."
        action={{ label: "Track an order", href: "/track-order" }}
      />
    );
  }

  return (
    <div className="flex flex-col gap-8">
      <PaperTicketHeader
        icon={<Package className="size-5" />}
        title={`Order ${order.reference}`}
        subtitle={
          order.status === "cancelled"
            ? order.cancelledAt
              ? `Cancelled ${formatDate(order.cancelledAt)}`
              : "Order cancelled"
            : `Placed ${formatDate(order.placedAt)}`
        }
        tone={order.status === "cancelled" ? "cancelled" : "paper"}
        badge={<StatusBadge status={order.status} demo={!isSupabaseConfigured && order.isDemo} />}
        copyCode={order.reference}
        actions={
          <ButtonLink
            href={`/track-order?ref=${encodeURIComponent(order.reference)}`}
            variant="secondary"
            size="sm"
            className="h-9 rounded-full !border-0 !bg-surface px-4 text-ink hover:!bg-subtle"
          >
            Track order
          </ButtonLink>
        }
        metrics={[
          {
            label: order.status === "cancelled" ? "Cancelled total" : "Total",
            value:
              order.status === "cancelled"
                ? `${formatInr(0)} (Void)`
                : order.totals.totalInr === null
                  ? "Freight open"
                  : formatInr(order.totals.totalInr)
          },
          { label: "Payment", value: paymentMethodLabel(order.paymentMethod) },
          {
            label: "Bill no.",
            value:
              order.status === "cancelled"
                ? order.invoiceNumber
                  ? `${order.invoiceNumber} (Cancelled)`
                  : "Cancelled (Void)"
                : (order.invoiceNumber ?? "On payment / dispatch")
          }
        ]}
      >
        <OrderActions order={order} onUpdated={onRetry} />
      </PaperTicketHeader>

      {order.status === "return_requested" && (
        <Notice tone="warning" title="Return request under review">
          {order.returnReason ? `You reported: “${order.returnReason}”` : "The team has your return request."} Refunds are
          not issued automatically; a team member will confirm the next step.
        </Notice>
      )}

      {order.status === "delivered" && order.lines.length > 0 && (
        <div className="pm-paper-slip flex flex-wrap items-center justify-between gap-3 rounded-2xl px-5 py-4">
          <div>
            <p className="text-body-sm font-bold">Delivered — share your feedback</p>
            <p className="mt-0.5 text-caption opacity-85">Rate your board or let other buyers know how it mounts &amp; erases.</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {order.lines.filter((l) => Boolean(l.slug)).map((line) => (
              <Button
                key={line.id}
                type="button"
                size="sm"
                onClick={() => setReviewTarget({ slug: line.slug, name: line.name })}
                className="h-9 rounded-full px-4"
              >
                <Star className="size-3.5" aria-hidden />
                Review {order.lines.length > 1 ? line.name : "board"}
              </Button>
            ))}
          </div>
        </div>
      )}

      <div>
        <h3 className="text-h4 font-semibold text-ink">Items</h3>
        <div className="mt-3">
          <OrderLinesTable order={order} />
        </div>
      </div>

      <div className="grid items-start gap-8 border-t border-line pt-6 xl:grid-cols-[minmax(0,1fr)_19rem]">
        <div className="flex flex-col gap-6">
          <OrderTimeline order={order} compact />
          <div className="grid gap-4 md:grid-cols-2">
            <DispatchBlock order={order} />
            <PaymentStateNote order={order} settled={order.paymentStatus === "paid"} />
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            <AddressBlock title="Deliver to" address={order.shippingAddress} />
            <AddressBlock title="Invoice to" address={order.billingAddress} />
          </div>
        </div>
        <aside className={`${PANEL} p-5 sm:p-6`}>
          <TotalsTable order={order} />
        </aside>
      </div>

      <DeliveredOrderReviewModal
        target={reviewTarget}
        defaultAuthor={session.account?.fullName ?? order.shippingAddress.recipientName}
        onClose={() => setReviewTarget(null)}
      />
    </div>
  );
}

/* -------------------------------- Addresses ------------------------------ */

function AddressBook({ account }: { account: CustomerAccount }) {
  const session = useSession();
  const toast = useToast();
  const [draft, setDraft] = useState<AddressDraft>(emptyAddressDraft);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [errors, setErrors] = useState<Record<string, string | null>>({});
  const [busy, setBusy] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<AddressBookEntry | null>(null);

  const startNew = () => {
    setDraft({ ...emptyAddressDraft, recipientName: account.fullName, phone: account.phone ?? "" });
    setEditingId(null);
    setErrors({});
    setShowForm(true);
  };

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    if (busy) return;
    const next = addressDraftErrors(draft);
    setErrors(next);
    if (Object.values(next).some(Boolean)) return;
    setBusy(true);
    try {
      await session.saveAddress(draftToEntry(draft, editingId ?? ""));
      setShowForm(false);
      setEditingId(null);
      toast.push(editingId ? "Address updated." : "Address saved.", "success");
    } catch (error) {
      toast.push(error instanceof Error ? error.message : "That address could not be saved.", "error");
    } finally {
      setBusy(false);
    }
  };

  const makeDefault = async (address: AddressBookEntry) => {
    if (address.isDefaultShipping) return;
    try {
      await session.saveAddress({ ...address, isDefaultShipping: true, isDefaultBilling: true });
      toast.push("Default delivery address updated.", "success");
    } catch (error) {
      toast.push(error instanceof Error ? error.message : "The default address could not be changed.", "error");
    }
  };

  const remove = async () => {
    if (!pendingDelete) return;
    const target = pendingDelete;
    setPendingDelete(null);
    try {
      await session.removeAddress(target.id);
      toast.push("Address removed.", "info");
    } catch (error) {
      toast.push(error instanceof Error ? error.message : "That address could not be removed.", "error");
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-4">
        <div>
          <h2 className="text-[1.125rem] font-semibold leading-tight text-ink">Address book</h2>
          <p className="mt-1 text-caption leading-relaxed text-muted">
            Delivery addresses attached to your account. Checkout selects the default one first.
          </p>
        </div>
        {!showForm && account.addresses.length > 0 && (
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={startNew}
            className="h-9 shrink-0 rounded-full border-0 bg-subtle px-4 text-ink hover:bg-hair"
          >
            <Plus className="size-4" aria-hidden />
            Add address
          </Button>
        )}
      </div>

      {account.addresses.length === 0 && !showForm ? (
        <AccountEmpty
          icon={MapPin}
          title="No saved addresses"
          body="Add a delivery address here, or place an order at checkout to save it automatically."
          action={{ label: "Add an address", onClick: startNew }}
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {account.addresses.map((address) => {
            const isDefault = address.isDefaultShipping || address.isDefaultBilling;
            return (
              <div key={address.id} className={`${PANEL} flex flex-col justify-between gap-4 p-5`}>
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-body-sm font-semibold text-ink">{address.label || "Saved address"}</h3>
                      {isDefault && <span className="rounded-full bg-surface px-2.5 py-0.5 text-[0.6875rem] font-medium text-ink">Default</span>}
                    </div>
                    <p className="mt-2.5 text-body-sm font-medium text-ink">{address.recipientName}</p>
                    <p className="mt-0.5 text-caption leading-relaxed text-muted">
                      {address.line1}
                      {address.line2 ? `, ${address.line2}` : ""}
                      {address.landmark ? `, near ${address.landmark}` : ""}
                      <br />
                      {address.city}, {address.state} {address.pincode}
                    </p>
                    <p className="mt-1 tabular text-caption text-muted">{address.phone}</p>
                  </div>
                  <div className="flex shrink-0 gap-1">
                    <button
                      type="button"
                      aria-label={`Edit ${address.label || "address"}`}
                      onClick={() => {
                        setDraft(draftFromEntry(address));
                        setEditingId(address.id);
                        setErrors({});
                        setShowForm(true);
                      }}
                      className={`grid size-9 place-items-center rounded-full text-muted transition-colors hover:bg-surface hover:text-ink ${FOCUS}`}
                    >
                      <Pencil className="size-4" aria-hidden />
                    </button>
                    <button
                      type="button"
                      aria-label={`Remove ${address.label || "address"}`}
                      onClick={() => setPendingDelete(address)}
                      className={`grid size-9 place-items-center rounded-full text-muted transition-colors hover:bg-danger-wash hover:text-danger ${FOCUS}`}
                    >
                      <Trash2 className="size-4" aria-hidden />
                    </button>
                  </div>
                </div>
                {!isDefault && (
                  <button
                    type="button"
                    onClick={() => makeDefault(address)}
                    className={`inline-flex items-center self-start text-caption font-medium text-ink underline decoration-line-strong underline-offset-4 transition-colors hover:decoration-ink ${FOCUS}`}
                  >
                    Set as default delivery
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}

      {showForm && (
        <form onSubmit={save} noValidate className={`${PANEL} flex flex-col gap-lg p-5 sm:p-6`}>
          <h3 className="text-[1.125rem] font-semibold text-ink">{editingId ? "Edit address" : "New address"}</h3>
          <AddressFields
            idPrefix="account-address"
            value={draft}
            errors={errors}
            onChange={(patch) => {
              setDraft((current) => ({ ...current, ...patch }));
              setErrors({});
            }}
          />
          <CheckboxField
            id="account-address-default"
            label="Use this as my default delivery address"
            checked={draft.isDefault}
            onChange={(event) => setDraft((current) => ({ ...current, isDefault: event.target.checked }))}
          />
          <div className="flex flex-wrap gap-3">
            <Button type="submit" className="rounded-full px-6" disabled={busy}>
              {busy ? "Saving…" : editingId ? "Save changes" : "Save address"}
            </Button>
            <Button
              type="button"
              variant="secondary"
              className="rounded-full border-0 bg-surface px-5 text-ink hover:bg-hair"
              onClick={() => setShowForm(false)}
              disabled={busy}
            >
              Cancel
            </Button>
          </div>
        </form>
      )}

      <ConfirmDialog
        open={pendingDelete !== null}
        onClose={() => setPendingDelete(null)}
        onConfirm={remove}
        title="Remove this address?"
        body={pendingDelete ? `${pendingDelete.label || "This address"} — ${pendingDelete.line1}, ${pendingDelete.city}. It is removed from your account only, not from past orders.` : ""}
        confirmLabel="Remove address"
        destructive
      />
    </div>
  );
}
