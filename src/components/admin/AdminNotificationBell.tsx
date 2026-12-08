"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { AlertTriangle, Bell, CheckCheck, PackageCheck, ShoppingBag, XCircle } from "lucide-react";
import { db, rpc, when } from "@/lib/backend/admin";
import { classNames } from "@/lib/format";

interface AdminNotificationRow {
  id: string;
  order_id: string | null;
  kind: "new_order" | "auto_assigned" | "auto_failed" | "order_cancelled";
  title: string;
  body: string | null;
  action_href: string | null;
  read_at: string | null;
  created_at: string;
}

function KindBadge({ kind }: { kind: AdminNotificationRow["kind"] }) {
  if (kind === "auto_failed") {
    return (
      <span className="mt-0.5 grid size-7 shrink-0 place-items-center rounded-full bg-rose-100 text-rose-700">
        <AlertTriangle className="size-3.5" aria-hidden />
      </span>
    );
  }
  if (kind === "auto_assigned") {
    return (
      <span className="mt-0.5 grid size-7 shrink-0 place-items-center rounded-full bg-emerald-100 text-emerald-700">
        <PackageCheck className="size-3.5" aria-hidden />
      </span>
    );
  }
  if (kind === "order_cancelled") {
    return (
      <span className="mt-0.5 grid size-7 shrink-0 place-items-center rounded-full bg-amber-100 text-amber-800">
        <XCircle className="size-3.5" aria-hidden />
      </span>
    );
  }
  return (
    <span className="mt-0.5 grid size-7 shrink-0 place-items-center rounded-full bg-primary/15 text-primary">
      <ShoppingBag className="size-3.5" aria-hidden />
    </span>
  );
}

/**
 * Header alert bell surfacing new orders, cancel-window holds, auto-3PL assignments,
 * and dispatch failures directly inside the Admin shell.
 */
export function AdminNotificationBell() {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<AdminNotificationRow[]>([]);
  const [busy, setBusy] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);

  const load = useCallback(async () => {
    try {
      const { data, error } = await db()
        .from("admin_notifications")
        .select("id,order_id,kind,title,body,action_href,read_at,created_at")
        .order("created_at", { ascending: false })
        .limit(15);
      if (!error && Array.isArray(data)) {
        setItems(data as AdminNotificationRow[]);
      }
    } catch {
      // Ignore quietly if migration 000023 has not been applied yet.
    }
  }, []);

  useEffect(() => {
    void load();
    const id = window.setInterval(() => void load(), 25_000);
    const onFocus = () => void load();
    window.addEventListener("focus", onFocus);
    return () => {
      window.clearInterval(id);
      window.removeEventListener("focus", onFocus);
    };
  }, [load]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      if (boxRef.current && !boxRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  const unreadCount = items.filter((n) => !n.read_at).length;

  const markRead = async (ids?: string[]) => {
    setBusy(true);
    try {
      await rpc("admin_mark_notifications_read", ids ? { p_ids: ids } : {});
      const nowIso = new Date().toISOString();
      setItems((cur) =>
        cur.map((n) => (!ids || ids.includes(n.id) ? { ...n, read_at: n.read_at ?? nowIso } : n))
      );
    } catch {
      // Best-effort mark-read so navigation never stalls.
    } finally {
      setBusy(false);
    }
  };

  return (
    <div ref={boxRef} className="relative">
      <button
        type="button"
        onClick={() => {
          const next = !open;
          setOpen(next);
          if (next) void load();
        }}
        aria-label={unreadCount > 0 ? `Admin notifications (${unreadCount} unread)` : "Admin notifications"}
        aria-expanded={open}
        className="relative inline-flex h-9 w-9 items-center justify-center rounded-full border border-line bg-surface text-ink transition-colors hover:bg-subtle"
      >
        <Bell className="size-4" aria-hidden />
        {unreadCount > 0 && (
          <span className="absolute -right-0.5 -top-0.5 grid min-w-[1.125rem] place-items-center rounded-full bg-rose-600 px-1 text-[0.625rem] font-bold leading-4 text-white">
            {unreadCount > 9 ? "9+" : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Order & dispatch alerts"
          className="absolute right-0 top-11 z-50 w-[min(92vw,24rem)] overflow-hidden rounded-2xl border border-line bg-surface shadow-lift"
        >
          <div className="flex items-center justify-between border-b border-line px-4 py-3">
            <div>
              <p className="text-body-sm font-semibold text-ink">Order &amp; Dispatch Alerts</p>
              <p className="text-[0.6875rem] text-muted">
                {unreadCount > 0 ? `${unreadCount} unread notification${unreadCount > 1 ? "s" : ""}` : "All caught up"}
              </p>
            </div>
            {unreadCount > 0 && (
              <button
                type="button"
                disabled={busy}
                onClick={() => void markRead()}
                className="inline-flex items-center gap-1 rounded-full bg-subtle px-2.5 py-1 text-[0.6875rem] font-semibold text-ink transition-colors hover:bg-hair disabled:opacity-50"
              >
                <CheckCheck className="size-3" aria-hidden />
                Mark all read
              </button>
            )}
          </div>

          <div className="max-h-96 overflow-y-auto divide-y divide-line/70">
            {items.length === 0 ? (
              <div className="px-4 py-8 text-center text-caption text-muted">
                No order notifications yet. New orders, cancel-window holds, and 3PL alerts will appear here.
              </div>
            ) : (
              items.map((n) => (
                <Link
                  key={n.id}
                  href={n.action_href || "/admin/orders"}
                  onClick={() => {
                    setOpen(false);
                    if (!n.read_at) void markRead([n.id]);
                  }}
                  className={classNames(
                    "flex items-start gap-3 px-4 py-3 transition-colors hover:bg-subtle/70",
                    !n.read_at && "bg-primary/5"
                  )}
                >
                  <KindBadge kind={n.kind} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <p className="truncate text-caption font-semibold text-ink">{n.title}</p>
                      {!n.read_at && <span className="size-2 shrink-0 rounded-full bg-primary" aria-label="Unread" />}
                    </div>
                    {n.body && <p className="mt-0.5 line-clamp-2 text-[0.75rem] leading-snug text-ink-soft">{n.body}</p>}
                    <p className="mt-1 text-[0.6875rem] text-muted">{when(n.created_at)}</p>
                  </div>
                </Link>
              ))
            )}
          </div>

          <div className="flex items-center justify-between border-t border-line bg-page/60 px-4 py-2 text-[0.75rem]">
            <Link href="/admin/orders" onClick={() => setOpen(false)} className="font-semibold text-primary hover:underline">
              Open Orders →
            </Link>
            <Link href="/admin/settings" onClick={() => setOpen(false)} className="text-muted hover:text-ink">
              Alert Settings
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
