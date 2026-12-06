"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  ChevronDown,
  ExternalLink,
  LogOut,
  Menu,
  Search,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  X
} from "lucide-react";
import { useSession } from "@/state/session";
import { rpc } from "@/lib/backend/admin";
import { classNames } from "@/lib/format";
import { useFocusTrap } from "@/lib/useFocusTrap";
import { AdminAiCopilot } from "@/components/admin/AdminAiCopilot";
import { Button } from "@/components/ui/Button";
import { Skeleton } from "@/components/ui/States";
import { StorefrontLink } from "@/components/admin/StorefrontLink";
import {
  ADMIN_AREA_LABELS,
  ADMIN_NAV,
  isAdminArea,
  type AdminBadgeKey,
  type AdminNavItem
} from "@/components/admin/adminNav";

const HEAD_VAR = "--pm-admin-head";
const COLLAPSED_STORAGE_KEY = "pm_admin_sidebar_groups_v1";

type NavBadges = Partial<Record<AdminBadgeKey, number>>;

function isItemActive(pathname: string, href: string): boolean {
  return href === "/admin" ? pathname === "/admin" : pathname === itemHrefClean(href) || pathname.startsWith(`${itemHrefClean(href)}/`);
}

function itemHrefClean(href: string): string {
  return href.split("?")[0];
}

export function AdminShell({ children }: { children: React.ReactNode }) {
  const { adminSignedIn, adminLoading, adminSignOut, account, hydrated } = useSession();
  const pathname = usePathname();
  const router = useRouter();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [copilotOpen, setCopilotOpen] = useState(false);
  const [badges, setBadges] = useState<NavBadges>({});
  const drawerPanel = useRef<HTMLDivElement>(null);
  const copilotPanel = useRef<HTMLDivElement>(null);

  const onLoginPage = pathname === "/admin/login";

  useEffect(() => {
    if (!hydrated || adminLoading) return;
    if (adminSignedIn && onLoginPage) router.replace("/admin");
    else if (!adminSignedIn && !onLoginPage) router.replace("/admin/login");
  }, [adminSignedIn, adminLoading, hydrated, onLoginPage, router]);

  useEffect(() => {
    setDrawerOpen(false);
  }, [pathname]);

  // Lightweight live queue counts for the left sidebar badges
  useEffect(() => {
    if (!adminSignedIn || onLoginPage) return;
    let alive = true;
    void rpc<{
      to_ship?: number;
      open_returns?: number;
      awaiting_payment?: number;
      low_stock_variants?: number;
    }>("admin_dashboard")
      .then((d) => {
        if (!alive || !d) return;
        setBadges({
          to_ship: Number(d.to_ship ?? 0),
          open_returns: Number(d.open_returns ?? 0),
          awaiting_payment: Number(d.awaiting_payment ?? 0),
          low_stock: Number(d.low_stock_variants ?? 0)
        });
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [adminSignedIn, onLoginPage, pathname]);

  const closeDrawer = useCallback(() => setDrawerOpen(false), []);
  const closeCopilot = useCallback(() => setCopilotOpen(false), []);

  useFocusTrap(drawerOpen, drawerPanel, closeDrawer);
  useFocusTrap(copilotOpen, copilotPanel, closeCopilot);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k" && adminSignedIn) {
        e.preventDefault();
        setCopilotOpen((v) => !v);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [adminSignedIn]);

  const shellStyle = { [HEAD_VAR]: "5.75rem" } as React.CSSProperties;

  if (!hydrated || (adminLoading && !onLoginPage)) {
    return (
      <div style={shellStyle} className="min-h-dvh bg-page">
        <AdminBand />
        <div className="bg-surface px-4 py-4">
          <Skeleton className="h-5 w-40" />
        </div>
        <div className="mx-auto flex max-w-page flex-col gap-4 px-4 py-8 sm:px-6" role="status" aria-live="polite">
          <span className="sr-only">Checking the administrator session</span>
          <Skeleton className="h-8 w-56" />
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-64 w-full" />
        </div>
      </div>
    );
  }

  if (!adminSignedIn && !onLoginPage) {
    return (
      <div style={shellStyle} className="min-h-dvh bg-page">
        <AdminBand />
        <div className="px-4 py-16 text-center text-body-sm text-muted">
          <ShieldAlert className="mx-auto mb-3 size-6 text-ink-soft" aria-hidden />
          Administrative access is required for this screen.
          <div className="mt-4">
            <Link href="/admin/login" className="pm-link text-body-sm">
              Go to admin sign-in
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (onLoginPage && !adminSignedIn) {
    return (
      <div style={shellStyle} className="flex min-h-dvh flex-col bg-page">
        <AdminBand />
        <div className="flex h-14 items-center gap-3 border-b border-line/70 bg-surface px-4 sm:px-6">
          <Link href="/admin" className="flex items-baseline gap-2.5">
            <span className="font-display text-h4 font-extrabold tracking-tight text-ink">Plusmark</span>
            <span className="rounded-full bg-subtle px-2 py-0.5 text-[0.625rem] font-semibold uppercase tracking-[0.08em] text-muted">
              Admin
            </span>
          </Link>
          <StorefrontLink
            href="/"
            target="_self"
            className="ml-auto inline-flex items-center gap-1.5 rounded-full bg-subtle px-3.5 py-1.5 text-caption font-medium text-ink transition-colors hover:bg-hair"
          >
            Storefront
            <ExternalLink className="size-3.5" aria-hidden />
          </StorefrontLink>
        </div>
        <main id="main" className="flex-1">
          {children}
        </main>
      </div>
    );
  }

  const area = pathname.split("/")[2] ?? "";
  const areaLabel = isAdminArea(area) ? ADMIN_AREA_LABELS[area] : ADMIN_AREA_LABELS[""];
  const activeGroup = ADMIN_NAV.find((section) => section.items.some((item) => isItemActive(pathname, item.href)));

  return (
    <div style={shellStyle} className="min-h-dvh bg-page">
      <header className="sticky top-0 z-50 border-b border-line/70 bg-surface/95 backdrop-blur">
        <AdminBand />
        <div className="flex h-14 items-center gap-3 px-3 sm:px-6">
          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            aria-label="Open admin navigation"
            aria-expanded={drawerOpen}
            aria-controls="pm-admin-drawer"
            className="flex size-10 shrink-0 items-center justify-center rounded-full bg-subtle text-ink transition-colors hover:bg-hair lg:hidden"
          >
            <Menu className="size-5" aria-hidden />
          </button>

          <Link href="/admin" className="flex min-w-0 items-center gap-2">
            <span className="font-display text-h4 font-extrabold tracking-tight text-ink">Plusmark</span>
            <span className="hidden rounded-full bg-primary/10 px-2.5 py-0.5 text-[0.625rem] font-semibold uppercase tracking-[0.08em] text-primary sm:inline-flex">
              Admin
            </span>
          </Link>

          <div className="hidden min-w-0 items-center gap-1.5 text-caption md:flex">
            <span className="text-muted">/</span>
            {activeGroup && <span className="text-muted">{activeGroup.title}</span>}
            {activeGroup && <span className="text-muted">/</span>}
            <span className="truncate font-semibold text-ink">{areaLabel}</span>
          </div>

          <div className="ml-auto flex shrink-0 items-center gap-2 sm:gap-2.5">
            {pathname !== "/admin/agent" && (
              <button
                type="button"
                onClick={() => setCopilotOpen(true)}
                className="inline-flex h-9 items-center gap-1.5 rounded-full bg-ink px-3.5 text-caption font-medium text-surface transition-opacity hover:opacity-90"
              >
                <Sparkles className="size-3.5" aria-hidden />
                <span>Ask AI</span>
              </button>
            )}
            <StorefrontLink
              href="/"
              target="_blank"
              className="inline-flex h-9 items-center gap-1.5 rounded-full bg-subtle px-3.5 text-caption font-medium text-ink transition-colors hover:bg-hair"
            >
              <span className="hidden sm:inline">View shop</span>
              <span className="sm:hidden">Shop</span>
              <ExternalLink className="size-3.5 text-muted" aria-hidden />
            </StorefrontLink>
            <span className="hidden rounded-full bg-subtle/70 px-3 py-1 text-caption font-medium text-muted xl:inline">
              {account?.fullName || "Administrator"}
            </span>
            <Button
              variant="secondary"
              size="sm"
              className="rounded-full !border-0 !bg-subtle !text-ink hover:!bg-hair"
              onClick={() => {
                void adminSignOut();
                router.replace("/admin/login");
              }}
            >
              <LogOut className="size-4" aria-hidden />
              <span className="hidden sm:inline">Sign out</span>
            </Button>
          </div>
        </div>
      </header>

      <aside
        className="fixed bottom-0 left-0 top-0 hidden w-[15.5rem] border-r border-line bg-surface pt-[var(--pm-admin-head)] lg:block"
        aria-label="Admin sections"
      >
        <div className="h-full overflow-y-auto pb-10">
          <SidebarNav badges={badges} />
        </div>
      </aside>

      <div className="lg:pl-[15.5rem]">
        <main id="main" className="mx-auto w-full max-w-[92rem] px-3 py-5 sm:px-6 sm:py-7">
          {children}
        </main>
      </div>

      {drawerOpen && (
        <div id="pm-admin-drawer" className="fixed inset-0 z-[70] lg:hidden">
          <div className="absolute inset-0 bg-scrim/50" onClick={closeDrawer} aria-hidden />
          <div
            ref={drawerPanel}
            role="dialog"
            aria-modal="true"
            aria-label="Admin navigation"
            tabIndex={-1}
            className="absolute inset-y-0 left-0 flex w-[17.5rem] max-w-[85vw] flex-col overflow-y-auto bg-surface shadow-drawer pm-slide-in-left"
          >
            <div className="flex items-center justify-between gap-3 border-b border-line/70 px-4 py-3">
              <span className="font-display text-h4 font-bold">Admin Menu</span>
              <button
                type="button"
                onClick={closeDrawer}
                aria-label="Close admin navigation"
                className="flex size-10 items-center justify-center rounded-full bg-subtle text-ink transition-colors hover:bg-hair"
              >
                <X className="size-5" aria-hidden />
              </button>
            </div>
            <SidebarNav badges={badges} />
          </div>
        </div>
      )}

      {copilotOpen && (
        <div className="fixed inset-0 z-[75]">
          <div className="absolute inset-0 bg-scrim/45" onClick={closeCopilot} aria-hidden />
          <div
            ref={copilotPanel}
            role="dialog"
            aria-modal="true"
            aria-label="Admin AI Copilot"
            tabIndex={-1}
            className="absolute inset-y-0 right-0 flex w-full max-w-[34rem] flex-col overflow-hidden bg-page shadow-drawer"
          >
            <AdminAiCopilot variant="drawer" onClose={closeCopilot} />
          </div>
        </div>
      )}
    </div>
  );
}

function SidebarNav({ badges }: { badges: NavBadges }) {
  const pathname = usePathname();
  const [query, setQuery] = useState("");
  const [openMap, setOpenMap] = useState<Record<string, boolean>>(() => {
    const initial: Record<string, boolean> = {};
    for (const section of ADMIN_NAV) {
      initial[section.id] = section.defaultOpen ?? true;
    }
    return initial;
  });

  // Restore saved collapse preferences while keeping active route's category expanded
  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(COLLAPSED_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as Record<string, boolean>;
        setOpenMap((prev) => ({ ...prev, ...parsed }));
      }
    } catch {
      /* ignore */
    }
  }, []);

  useEffect(() => {
    const activeSection = ADMIN_NAV.find((section) =>
      section.items.some((item) => isItemActive(pathname, item.href))
    );
    if (activeSection) {
      setOpenMap((prev) => (prev[activeSection.id] ? prev : { ...prev, [activeSection.id]: true }));
    }
  }, [pathname]);

  const toggleGroup = (id: string) => {
    setOpenMap((prev) => {
      const next = { ...prev, [id]: !prev[id] };
      try {
        window.localStorage.setItem(COLLAPSED_STORAGE_KEY, JSON.stringify(next));
      } catch {
        /* ignore */
      }
      return next;
    });
  };

  const q = query.trim().toLowerCase();

  const filteredSections = useMemo(() => {
    if (!q) return ADMIN_NAV;
    return ADMIN_NAV.map((section) => {
      const catMatch = section.title.toLowerCase().includes(q);
      const items = catMatch
        ? section.items
        : section.items.filter(
            (item) =>
              item.label.toLowerCase().includes(q) ||
              (item.keywords ?? "").toLowerCase().includes(q)
          );
      return { ...section, items };
    }).filter((section) => section.items.length > 0);
  }, [q]);

  const sectionAlertCount = (items: AdminNavItem[]) =>
    items.reduce((sum, item) => sum + (item.badgeKey ? badges[item.badgeKey] ?? 0 : 0), 0);

  return (
    <div className="flex flex-col gap-3 px-3 py-4">
      <div className="relative border-b border-line/70 pb-3">
        <Search className="pointer-events-none absolute left-3 top-[1.125rem] size-3.5 -translate-y-1/2 text-muted" aria-hidden />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Quick find menu…"
          aria-label="Filter admin menu"
          className="h-9 w-full rounded-xl border border-line-strong bg-page pl-8 pr-3 text-caption text-ink placeholder:text-muted/75 focus:border-primary focus:bg-surface focus:outline-none focus:ring-2 focus:ring-primary/15"
        />
      </div>

      <nav aria-label="Admin" className="flex flex-col gap-2.5">
        {filteredSections.length === 0 ? (
          <p className="px-3 py-4 text-center text-caption text-muted">No matching admin page.</p>
        ) : (
          filteredSections.map((section) => {
            const SectionIcon = section.icon;
            const isOpen = q ? true : openMap[section.id] ?? true;
            const hasActive = section.items.some((item) => isItemActive(pathname, item.href));
            const groupAlerts = sectionAlertCount(section.items);

            return (
              <div
                key={section.id}
                className={classNames(
                  "rounded-2xl border transition-colors",
                  hasActive ? "border-primary/30 bg-subtle/60 p-1.5" : "border-line/75 bg-page/45 p-1"
                )}
              >
                <button
                  type="button"
                  onClick={() => toggleGroup(section.id)}
                  aria-expanded={isOpen}
                  className="flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left transition-colors hover:bg-subtle/80"
                >
                  <span className="flex min-w-0 items-center gap-2">
                    <SectionIcon
                      className={classNames("size-3.5 shrink-0", hasActive ? "text-primary" : "text-muted")}
                      aria-hidden
                    />
                    <span className="truncate text-[0.6875rem] font-semibold uppercase tracking-[0.08em] text-ink-soft">
                      {section.title}
                    </span>
                  </span>
                  <span className="flex shrink-0 items-center gap-1.5">
                    {!isOpen && groupAlerts > 0 && (
                      <span className="tabular rounded-full bg-amber-100 px-1.5 py-0.2 text-[0.625rem] font-semibold text-amber-900">
                        {groupAlerts}
                      </span>
                    )}
                    <ChevronDown
                      className={classNames(
                        "size-3.5 text-muted transition-transform duration-200",
                        isOpen && "rotate-180"
                      )}
                      aria-hidden
                    />
                  </span>
                </button>

                {isOpen && (
                  <ul className="mt-1 flex flex-col gap-0.5 pl-1">
                    {section.items.map((item) => {
                      const active = isItemActive(pathname, item.href);
                      const Icon = item.icon;
                      const badge = item.badgeKey ? badges[item.badgeKey] ?? 0 : 0;
                      return (
                        <li key={item.href}>
                          <Link
                            href={item.href}
                            aria-current={active ? "page" : undefined}
                            className={classNames(
                              "flex h-9 items-center justify-between gap-2 rounded-xl px-3 text-body-sm transition-colors",
                              active
                                ? "bg-surface font-semibold text-primary shadow-sm ring-1 ring-line/60"
                                : "text-ink-soft hover:bg-surface/75 hover:text-ink"
                            )}
                          >
                            <span className="flex min-w-0 items-center gap-2.5">
                              <Icon className={classNames("size-4 shrink-0", active && "text-primary")} aria-hidden />
                              <span className="truncate">{item.label}</span>
                            </span>
                            {badge > 0 && (
                              <span
                                className={classNames(
                                  "tabular shrink-0 rounded-full px-1.5 py-0.5 text-[0.625rem] font-semibold leading-none",
                                  item.badgeKey === "low_stock" || item.badgeKey === "open_returns"
                                    ? "bg-amber-100 text-amber-900"
                                    : "bg-primary/10 text-primary"
                                )}
                              >
                                {badge}
                              </span>
                            )}
                          </Link>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            );
          })
        )}
      </nav>
    </div>
  );
}

/** Thin band above every admin screen. */
export function AdminBand() {
  return (
    <div className="flex h-[1.75rem] items-center gap-2 bg-shell px-3 text-shell-on sm:h-8 sm:px-5">
      <ShieldCheck className="size-3.5 shrink-0" aria-hidden />
      <p className="truncate text-[0.625rem] font-medium uppercase tracking-[0.12em] sm:text-[0.6875rem]">
        Plusmark Operations Desk
      </p>
    </div>
  );
}
