"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  ChevronDown,
  ExternalLink,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  ShieldAlert,
  Sparkles,
  X
} from "lucide-react";
import { useSession } from "@/state/session";
import { rpc } from "@/lib/backend/admin";
import { AdminNotificationBell } from "@/components/admin/AdminNotificationBell";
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
const RAIL_COLLAPSED_STORAGE_KEY = "pm_admin_sidebar_rail_collapsed_v1";

type NavBadges = Partial<Record<AdminBadgeKey, number>>;

type RailHoverTooltip = {
  label: string;
  sectionTitle: string;
  badge: number;
  top: number;
};

function isItemActive(pathname: string, href: string, search = ""): boolean {
  const [cleanPath, query] = href.split("?");
  const pathMatches = cleanPath === "/admin" ? pathname === "/admin" : pathname === cleanPath || pathname.startsWith(`${cleanPath}/`);
  if (!pathMatches) return false;
  if (!query) {
    // If another nav item explicitly owns the active tab query on this route, let that item highlight instead.
    if (cleanPath === "/admin/payments" && search.includes("tab=keys")) return false;
    return true;
  }
  const targetParams = new URLSearchParams(query);
  const currentParams = new URLSearchParams(search);
  for (const [k, v] of targetParams.entries()) {
    if (currentParams.get(k) !== v) return false;
  }
  return true;
}

export function AdminShell({ children }: { children: React.ReactNode }) {
  const { adminSignedIn, adminLoading, adminSignOut, hydrated } = useSession();
  const pathname = usePathname();
  const router = useRouter();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [copilotOpen, setCopilotOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(true);
  const [focusSearchOnExpand, setFocusSearchOnExpand] = useState(false);
  const [railHover, setRailHover] = useState<RailHoverTooltip | null>(null);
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
    setRailHover(null);
  }, [pathname]);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(RAIL_COLLAPSED_STORAGE_KEY);
      if (saved === "false") setSidebarCollapsed(false);
    } catch {
      /* ignore */
    }
  }, []);

  const setRailCollapsed = useCallback((collapsed: boolean) => {
    setSidebarCollapsed(collapsed);
    setRailHover(null);
    if (collapsed) setFocusSearchOnExpand(false);
    try {
      window.localStorage.setItem(RAIL_COLLAPSED_STORAGE_KEY, String(collapsed));
    } catch {
      /* ignore */
    }
  }, []);

  const toggleSidebarCollapsed = useCallback(() => {
    setRailCollapsed(!sidebarCollapsed);
  }, [setRailCollapsed, sidebarCollapsed]);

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

  const shellStyle = { [HEAD_VAR]: "4rem" } as React.CSSProperties;

  if (!hydrated || (adminLoading && !onLoginPage)) {
    return (
      <div data-surface="admin" style={shellStyle} className="min-h-dvh bg-page">
        <div className="border-b border-line/70 bg-surface px-4 py-4">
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
      <div data-surface="admin" style={shellStyle} className="min-h-dvh bg-page">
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
      <div data-surface="admin" style={shellStyle} className="flex min-h-dvh flex-col bg-page">
        <div className="flex h-16 items-center gap-3 border-b border-line/70 bg-surface px-4 sm:px-6">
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

  return (
    <div data-surface="admin" style={shellStyle} className="pm-admin-canvas min-h-dvh">
      <header className="sticky top-0 z-50 bg-surface/95 backdrop-blur">
        <div className="flex h-16 items-center gap-3 px-4 sm:px-6">
          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            aria-label="Open admin navigation"
            aria-expanded={drawerOpen}
            aria-controls="pm-admin-drawer"
            className="flex size-9 shrink-0 items-center justify-center rounded-full bg-subtle text-ink transition-colors hover:bg-hair lg:hidden"
          >
            <Menu className="size-4" aria-hidden />
          </button>

          <button
            type="button"
            onClick={toggleSidebarCollapsed}
            aria-label={sidebarCollapsed ? "Expand main sidebar" : "Collapse main sidebar to icons"}
            aria-expanded={!sidebarCollapsed}
            aria-controls="pm-admin-desktop-sidebar"
            title={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar (icons only)"}
            className="hidden size-9 shrink-0 items-center justify-center rounded-full bg-subtle text-ink transition-colors hover:bg-hair lg:inline-flex"
          >
            {sidebarCollapsed ? <PanelLeftOpen className="size-4" aria-hidden /> : <PanelLeftClose className="size-4" aria-hidden />}
          </button>

          <Link href="/admin" className="flex min-w-0 items-center gap-2">
            <span className="font-display text-h4 font-extrabold tracking-tight text-ink">Plusmark</span>
            <span className="hidden rounded-full bg-subtle px-2.5 py-0.5 text-[0.6875rem] font-medium text-muted sm:inline-flex">
              Admin
            </span>
          </Link>

          <div className="hidden min-w-0 items-center gap-1.5 text-body-sm md:flex">
            <span className="text-muted">/</span>
            <span className="truncate font-medium text-ink">{areaLabel}</span>
          </div>

          <div className="ml-auto flex shrink-0 items-center gap-2">
            <AdminNotificationBell />
            {pathname !== "/admin/agent" && (
              <button
                type="button"
                onClick={() => setCopilotOpen(true)}
                className="inline-flex h-9 items-center gap-1.5 rounded-full bg-subtle px-3.5 text-caption font-medium text-ink transition-colors hover:bg-hair"
              >
                <Sparkles className="size-3.5" aria-hidden />
                <span className="hidden sm:inline">Ask AI</span>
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
            <Button
              variant="secondary"
              size="sm"
              className="rounded-full !border-0 !bg-subtle !text-ink hover:!bg-hair"
              onClick={() => {
                void adminSignOut();
                router.replace("/admin/login");
              }}
            >
              <LogOut className="size-3.5" aria-hidden />
              <span className="hidden sm:inline">Sign out</span>
            </Button>
          </div>
        </div>
        <div className="h-1 border-t border-dashed border-[var(--pm-paper-border)]/75 bg-[var(--pm-paper-tint)]" aria-hidden />
        <div className="pm-admin-head-edge pointer-events-none -mb-[6px]" aria-hidden />
      </header>

      <aside
        id="pm-admin-desktop-sidebar"
        className={classNames(
          "fixed bottom-0 left-0 top-0 hidden border-r border-dashed border-[var(--pm-paper-border)]/80 bg-surface pt-[var(--pm-admin-head)] transition-[width] duration-200 ease-out lg:block",
          sidebarCollapsed ? "w-[4.25rem]" : "w-[15rem]"
        )}
        aria-label="Admin sections"
      >
        <div className="h-full overflow-y-auto overflow-x-hidden pb-10">
          <SidebarNav
            badges={badges}
            collapsed={sidebarCollapsed}
            onToggleCollapse={toggleSidebarCollapsed}
            onExpandForSearch={() => {
              setFocusSearchOnExpand(true);
              setRailCollapsed(false);
            }}
            focusSearchOnExpand={focusSearchOnExpand}
            onSearchFocused={() => setFocusSearchOnExpand(false)}
            onHoverTooltip={setRailHover}
          />
        </div>
      </aside>

      {sidebarCollapsed && railHover && (
        <div
          role="tooltip"
          style={{ top: railHover.top }}
          className="pointer-events-none fixed left-[4.65rem] z-[60] hidden -translate-y-1/2 items-center gap-2 rounded-xl border border-[var(--pm-paper-border)] bg-surface px-3 py-1.5 shadow-lg lg:flex"
        >
          <div>
            <p className="text-[0.625rem] font-semibold uppercase tracking-[0.06em] text-muted">
              {railHover.sectionTitle}
            </p>
            <p className="whitespace-nowrap text-caption font-semibold text-ink">{railHover.label}</p>
          </div>
          {railHover.badge > 0 && (
            <span className="tabular rounded-full bg-amber-100 px-1.5 py-0.5 text-[0.625rem] font-bold text-amber-900">
              {railHover.badge}
            </span>
          )}
        </div>
      )}

      <div
        className={classNames(
          "transition-[padding] duration-200 ease-out",
          sidebarCollapsed ? "lg:pl-[4.25rem]" : "lg:pl-[15rem]"
        )}
      >
        <main id="main" className="mx-auto w-full max-w-[88rem] px-4 py-6 sm:px-8 sm:py-8">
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

function SidebarNav({
  badges,
  collapsed = false,
  onToggleCollapse,
  onExpandForSearch,
  focusSearchOnExpand = false,
  onSearchFocused,
  onHoverTooltip
}: {
  badges: NavBadges;
  collapsed?: boolean;
  onToggleCollapse?: () => void;
  onExpandForSearch?: () => void;
  focusSearchOnExpand?: boolean;
  onSearchFocused?: () => void;
  onHoverTooltip?: (tip: RailHoverTooltip | null) => void;
}) {
  const pathname = usePathname();
  const [query, setQuery] = useState("");
  const [searchStr, setSearchStr] = useState("");
  const searchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setSearchStr(typeof window !== "undefined" ? window.location.search : "");
  }, [pathname]);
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
      section.items.some((item) => isItemActive(pathname, item.href, searchStr))
    );
    if (activeSection) {
      setOpenMap((prev) => (prev[activeSection.id] ? prev : { ...prev, [activeSection.id]: true }));
    }
  }, [pathname, searchStr]);

  useEffect(() => {
    if (!collapsed && focusSearchOnExpand) {
      const id = window.setTimeout(() => {
        searchInputRef.current?.focus();
        onSearchFocused?.();
      }, 60);
      return () => window.clearTimeout(id);
    }
  }, [collapsed, focusSearchOnExpand, onSearchFocused]);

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

  const showRailTip = (el: HTMLElement, label: string, sectionTitle: string, badge = 0) => {
    const rect = el.getBoundingClientRect();
    onHoverTooltip?.({ label, sectionTitle, badge, top: rect.top + rect.height / 2 });
  };

  if (collapsed) {
    return (
      <div className="flex flex-col items-center gap-3 px-2 pt-4 pb-3">
        <div className="flex w-full flex-col items-center gap-1.5 border-b border-dashed border-[var(--pm-paper-border)]/75 pb-3">
          {onToggleCollapse && (
            <button
              type="button"
              onClick={onToggleCollapse}
              onMouseEnter={(e) => showRailTip(e.currentTarget, "Expand sidebar", "Admin Menu")}
              onMouseLeave={() => onHoverTooltip?.(null)}
              onFocus={(e) => showRailTip(e.currentTarget, "Expand sidebar", "Admin Menu")}
              onBlur={() => onHoverTooltip?.(null)}
              aria-label="Expand sidebar"
              title="Expand sidebar"
              className="flex size-9 items-center justify-center rounded-xl border border-[var(--pm-paper-border)] bg-[var(--pm-paper-soft)] text-ink transition-colors hover:bg-subtle"
            >
              <PanelLeftOpen className="size-4" aria-hidden />
            </button>
          )}
          {onExpandForSearch && (
            <button
              type="button"
              onClick={onExpandForSearch}
              onMouseEnter={(e) => showRailTip(e.currentTarget, "Search menu…", "Quick Jump")}
              onMouseLeave={() => onHoverTooltip?.(null)}
              onFocus={(e) => showRailTip(e.currentTarget, "Search menu…", "Quick Jump")}
              onBlur={() => onHoverTooltip?.(null)}
              aria-label="Expand sidebar and search menu"
              title="Search menu…"
              className="flex size-9 items-center justify-center rounded-xl text-ink-soft transition-colors hover:bg-subtle hover:text-ink"
            >
              <Search className="size-4" aria-hidden />
            </button>
          )}
        </div>

        <nav aria-label="Admin" className="flex w-full flex-col items-center gap-2">
          {ADMIN_NAV.map((section, sectionIdx) => (
            <div
              key={section.id}
              className={classNames(
                "flex w-full flex-col items-center gap-1",
                sectionIdx > 0 && "border-t border-dashed border-[var(--pm-paper-border)]/70 pt-2"
              )}
            >
              <ul className="flex flex-col items-center gap-1">
                {section.items.map((item) => {
                  const active = isItemActive(pathname, item.href, searchStr);
                  const Icon = item.icon;
                  const badge = item.badgeKey ? badges[item.badgeKey] ?? 0 : 0;

                  return (
                    <li key={item.href}>
                      <Link
                        href={item.href}
                        onClick={() => setSearchStr(item.href.includes("?") ? `?${item.href.split("?")[1]}` : "")}
                        aria-current={active ? "page" : undefined}
                        aria-label={badge > 0 ? `${item.label} (${badge})` : item.label}
                        title={badge > 0 ? `${item.label} (${badge})` : item.label}
                        onMouseEnter={(e) => showRailTip(e.currentTarget, item.label, section.title, badge)}
                        onMouseLeave={() => onHoverTooltip?.(null)}
                        onFocus={(e) => showRailTip(e.currentTarget, item.label, section.title, badge)}
                        onBlur={() => onHoverTooltip?.(null)}
                        className={classNames(
                          "relative flex size-9 items-center justify-center rounded-xl transition-colors",
                          active
                            ? "bg-ink text-surface shadow-xs"
                            : "text-ink-soft hover:bg-subtle/85 hover:text-ink"
                        )}
                      >
                        <Icon className="size-[1.0625rem] shrink-0" aria-hidden />
                        {badge > 0 && (
                          <span
                            className={classNames(
                              "tabular pointer-events-none absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[0.5625rem] font-bold leading-none ring-2 ring-surface",
                              item.badgeKey === "low_stock" || item.badgeKey === "open_returns"
                                ? "bg-amber-200 text-amber-950"
                                : "bg-ink text-surface"
                            )}
                          >
                            {badge > 99 ? "99+" : badge}
                          </span>
                        )}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </nav>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4 px-3 py-4">
      {onToggleCollapse && (
        <div className="flex items-center justify-between gap-2 px-1">
          <span className="text-[0.6875rem] font-semibold uppercase tracking-[0.08em] text-muted">
            Navigation
          </span>
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label="Collapse sidebar to icons"
            title="Collapse to icons"
            className="inline-flex h-7 items-center gap-1 rounded-lg border border-[var(--pm-paper-border)] bg-[var(--pm-paper-soft)] px-2 text-[0.6875rem] font-medium text-ink transition-colors hover:bg-subtle"
          >
            <PanelLeftClose className="size-3.5" aria-hidden />
            Icons only
          </button>
        </div>
      )}

      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-muted" aria-hidden />
        <input
          ref={searchInputRef}
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search menu…"
          aria-label="Filter admin menu"
          className="h-9 w-full rounded-full bg-subtle/70 pl-8 pr-3 text-caption text-ink placeholder:text-muted/80 focus:bg-subtle focus:outline-none focus:ring-2 focus:ring-ink/15"
        />
      </div>

      <nav aria-label="Admin" className="flex flex-col gap-4">
        {filteredSections.length === 0 ? (
          <p className="px-3 py-4 text-center text-caption text-muted">No matching page.</p>
        ) : (
          filteredSections.map((section) => {
            const isOpen = q ? true : openMap[section.id] ?? true;
            const groupAlerts = sectionAlertCount(section.items);

            return (
              <div key={section.id} className="flex flex-col gap-1 border-t border-dashed border-[var(--pm-paper-border)]/70 pt-3 first:border-t-0 first:pt-0">
                <button
                  type="button"
                  onClick={() => toggleGroup(section.id)}
                  aria-expanded={isOpen}
                  className="flex w-full items-center justify-between gap-2 px-2.5 py-1 text-left text-[0.6875rem] font-semibold uppercase tracking-[0.08em] text-muted transition-colors hover:text-ink"
                >
                  <span className="truncate">{section.title}</span>
                  <span className="flex shrink-0 items-center gap-1.5">
                    {!isOpen && groupAlerts > 0 && (
                      <span className="tabular rounded-full bg-subtle px-1.5 py-0.5 text-[0.625rem] font-semibold text-ink">
                        {groupAlerts}
                      </span>
                    )}
                    <ChevronDown
                      className={classNames(
                        "size-3 text-muted transition-transform duration-200",
                        isOpen && "rotate-180"
                      )}
                      aria-hidden
                    />
                  </span>
                </button>

                {isOpen && (
                  <ul className="flex flex-col gap-0.5">
                    {section.items.map((item) => {
                      const active = isItemActive(pathname, item.href, searchStr);
                      const Icon = item.icon;
                      const badge = item.badgeKey ? badges[item.badgeKey] ?? 0 : 0;
                      return (
                        <li key={item.href}>
                          <Link
                            href={item.href}
                            onClick={() => setSearchStr(item.href.includes("?") ? `?${item.href.split("?")[1]}` : "")}
                            aria-current={active ? "page" : undefined}
                            className={classNames(
                              "flex h-9 items-center justify-between gap-2 rounded-full px-3 text-body-sm transition-colors",
                              active
                                ? "bg-ink font-medium text-surface"
                                : "text-ink-soft hover:bg-subtle/75 hover:text-ink"
                            )}
                          >
                            <span className="flex min-w-0 items-center gap-2.5">
                              <Icon className="size-4 shrink-0" aria-hidden />
                              <span className="truncate">{item.label}</span>
                            </span>
                            {badge > 0 && (
                              <span
                                className={classNames(
                                  "tabular shrink-0 rounded-full px-1.5 py-0.5 text-[0.625rem] font-semibold leading-none",
                                  active
                                    ? "bg-surface/20 text-surface"
                                    : item.badgeKey === "low_stock" || item.badgeKey === "open_returns"
                                      ? "bg-amber-100 text-amber-900"
                                      : "bg-subtle text-ink"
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
