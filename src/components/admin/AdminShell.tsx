"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { ExternalLink, LogOut, Menu, ShieldAlert, ShieldCheck, Sparkles, X } from "lucide-react";
import { useSession } from "@/state/session";
import { classNames } from "@/lib/format";
import { useFocusTrap } from "@/lib/useFocusTrap";
import { AdminAiCopilot } from "@/components/admin/AdminAiCopilot";
import { Button } from "@/components/ui/Button";
import { Skeleton } from "@/components/ui/States";
import { StorefrontLink } from "@/components/admin/StorefrontLink";
import { ADMIN_AREA_LABELS, ADMIN_NAV, isAdminArea } from "@/components/admin/adminNav";

const HEAD_VAR = "--pm-admin-head";

export function AdminShell({ children }: { children: React.ReactNode }) {
  const { adminSignedIn, adminLoading, adminSignOut, account, hydrated } = useSession();
  const pathname = usePathname();
  const router = useRouter();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [copilotOpen, setCopilotOpen] = useState(false);
  const drawerPanel = useRef<HTMLDivElement>(null);
  const copilotPanel = useRef<HTMLDivElement>(null);

  const onLoginPage = pathname === "/admin/login";

  /* Middleware already blocks the route server-side; this keeps the UI consistent
     while the client session hydrates and after a sign-out. */
  useEffect(() => {
    if (!hydrated || adminLoading) return;
    if (adminSignedIn && onLoginPage) router.replace("/admin");
    else if (!adminSignedIn && !onLoginPage) router.replace("/admin/login");
  }, [adminSignedIn, adminLoading, hydrated, onLoginPage, router]);

  useEffect(() => {
    setDrawerOpen(false);
  }, [pathname]);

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
        <div className="flex h-14 items-center gap-3 bg-page px-4 sm:px-6">
          <Link href="/admin" className="flex items-baseline gap-2.5">
            <span className="font-display text-h4 font-extrabold tracking-tight text-ink">Plusmark</span>
            <span className="rounded-full bg-subtle px-2 py-0.5 text-[0.625rem] font-semibold uppercase tracking-[0.08em] text-muted">Admin</span>
          </Link>
          <StorefrontLink href="/" target="_self" className="ml-auto inline-flex items-center gap-1.5 rounded-full bg-subtle px-3.5 py-1.5 text-caption font-medium text-ink transition-colors hover:bg-hair">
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
    <div style={shellStyle} className="min-h-dvh bg-page">
      <header className="sticky top-0 z-50">
        <AdminBand />
        <div className="flex h-14 items-center gap-3 bg-page/90 px-3 backdrop-blur sm:px-6">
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
            <span className="hidden rounded-full bg-subtle px-2 py-0.5 text-[0.625rem] font-semibold uppercase tracking-[0.08em] text-muted sm:inline-flex">
              Admin
            </span>
          </Link>

          <span className="hidden shrink-0 text-caption text-muted md:inline">/</span>
          <span className="hidden shrink-0 text-caption font-medium text-ink-soft md:inline">{areaLabel}</span>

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
              <span className="hidden sm:inline">View storefront</span>
              <span className="sm:hidden">Shop</span>
              <ExternalLink className="size-3.5 text-muted" aria-hidden />
            </StorefrontLink>
            <span className="hidden text-caption font-medium text-muted sm:inline">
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
        className="fixed bottom-0 left-0 top-0 hidden w-[15rem] bg-page pt-[var(--pm-admin-head)] lg:block"
        aria-label="Admin sections"
      >
        <div className="h-full overflow-y-auto pb-10">
          <SidebarNav />
        </div>
      </aside>

      <div className="lg:pl-[15rem]">
        <main id="main" className="mx-auto w-full max-w-[90rem] px-3 py-5 sm:px-6 sm:py-7">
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
            className="absolute inset-y-0 left-0 flex w-[17rem] max-w-[85vw] flex-col overflow-y-auto bg-page shadow-drawer pm-slide-in-left"
          >
            <div className="flex items-center justify-between gap-3 px-4 py-3">
              <span className="font-display text-h4">Admin</span>
              <button
                type="button"
                onClick={closeDrawer}
                aria-label="Close admin navigation"
                className="flex size-10 items-center justify-center rounded-full bg-subtle text-ink transition-colors hover:bg-hair"
              >
                <X className="size-5" aria-hidden />
              </button>
            </div>
            <SidebarNav />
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

function SidebarNav() {
  const pathname = usePathname();

  return (
      <nav aria-label="Admin" className="flex flex-col gap-5 px-3 py-4">
      {ADMIN_NAV.map((section) => (
        <div key={section.title} className="flex flex-col gap-1">
          <p className="px-3 pb-1 text-[0.6875rem] font-semibold uppercase tracking-[0.09em] text-muted">{section.title}</p>
          <ul className="flex flex-col gap-0.5">
            {section.items.map((item) => {
              const active =
                item.href === "/admin"
                  ? pathname === "/admin"
                  : pathname === item.href || pathname.startsWith(`${item.href}/`);
              const Icon = item.icon;
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    className={classNames(
                      "flex h-10 items-center gap-2.5 rounded-full px-3.5 text-body-sm transition-colors",
                      active
                        ? "bg-subtle font-semibold text-ink"
                        : "text-ink-soft hover:bg-subtle/60 hover:text-ink"
                    )}
                  >
                    <Icon className="size-4 shrink-0" aria-hidden />
                    {item.label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}

/** Thin band above every admin screen. */
export function AdminBand() {
  return (
    <div className="flex h-[1.75rem] items-center gap-2 bg-shell px-3 text-shell-on sm:h-9 sm:px-5">
      <ShieldCheck className="size-3.5 shrink-0" aria-hidden />
      <p className="truncate text-[0.625rem] font-medium uppercase tracking-[0.12em] sm:text-[0.6875rem]">
        Plusmark Admin
      </p>
    </div>
  );
}
