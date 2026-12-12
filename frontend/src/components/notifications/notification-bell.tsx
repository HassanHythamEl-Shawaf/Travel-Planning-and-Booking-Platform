"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { apiRequest } from "@/lib/api/client";
import {
  NOTIFICATION_REFRESH_MS,
  badgeText,
  timeAgo,
} from "@/lib/notifications/notifications";
import type { NotificationItem, Page } from "@/lib/notifications/notifications";


/** Unread count, or null when it can't be read (the header must never break). */
async function fetchUnreadCount(): Promise<number | null> {
  if (document.hidden) return null;
  try {
    const { count } = await apiRequest<{ count: number }>("/notifications/unread-count");
    return count;
  } catch {
    return null;
  }
}

type ListState =
  | { kind: "loading" }
  | { kind: "error" }
  | { kind: "ready"; items: NotificationItem[] };

/** Header bell (GEN-01): unread count, dropdown, mark as read. Polls, no push. */
export function NotificationBell() {
  const pathname = usePathname();
  const rootRef = useRef<HTMLDivElement>(null);
  const [count, setCount] = useState(0);
  const [open, setOpen] = useState(false);
  const [list, setList] = useState<ListState>({ kind: "loading" });

  // One timer for the component's lifetime, cleared on unmount.
  useEffect(() => {
    const timer = window.setInterval(() => {
      void fetchUnreadCount().then((unread) => {
        if (unread !== null) setCount(unread);
      });
    }, NOTIFICATION_REFRESH_MS);
    return () => window.clearInterval(timer);
  }, []);

  // Refresh on every navigation (and on first render); ignore a late reply.
  useEffect(() => {
    let current = true;
    void fetchUnreadCount().then((unread) => {
      if (current && unread !== null) setCount(unread);
    });
    return () => {
      current = false;
    };
  }, [pathname]);

  useEffect(() => {
    if (!open) return;
    function onPointer(event: PointerEvent) {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    }
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  async function loadList() {
    setList({ kind: "loading" });
    try {
      const page = await apiRequest<Page<NotificationItem>>("/notifications?page=1");
      setList({ kind: "ready", items: page.items });
    } catch {
      setList({ kind: "error" });
    }
  }

  function toggle() {
    const next = !open;
    setOpen(next);
    if (next) void loadList();
  }

  async function markRead(item: NotificationItem) {
    if (item.readAt) return;
    try {
      const { readAt } = await apiRequest<{ id: string; readAt: string }>(
        `/notifications/${item.id}/read`,
        { method: "PATCH" },
      );
      setList((current) =>
        current.kind === "ready"
          ? {
              kind: "ready",
              items: current.items.map((n) => (n.id === item.id ? { ...n, readAt } : n)),
            }
          : current,
      );
      setCount((current) => Math.max(0, current - 1));
    } catch {
      // Leave it unread; the next refresh shows the real state.
    }
  }

  async function markAllRead() {
    try {
      await apiRequest<{ updated: number }>("/notifications/read-all", { method: "PATCH" });
      const now = new Date().toISOString();
      setList((current) =>
        current.kind === "ready"
          ? { kind: "ready", items: current.items.map((n) => ({ ...n, readAt: n.readAt ?? now })) }
          : current,
      );
      setCount(0);
    } catch {
      setList({ kind: "error" });
    }
  }

  const badge = badgeText(count);

  return (
    <div className="relative" ref={rootRef}>
      <Button
        variant="ghost"
        size="small"
        className="relative"
        aria-label={count > 0 ? `Notifications, ${count} unread` : "Notifications"}
        aria-expanded={open}
        aria-haspopup="true"
        onClick={toggle}
      >
        <span aria-hidden="true">🔔</span>
        {badge ? (
          <span className="absolute -top-1.5 -right-1.5 min-w-[18px] rounded-full bg-[var(--forest)] px-[5px] text-center text-[length:var(--type-caption)] font-bold leading-4 text-white" aria-hidden="true">
            {badge}
          </span>
        ) : null}
      </Button>

      {open ? (
        <section className="fixed inset-x-4 top-16 z-40 rounded border border-[var(--line)] bg-white shadow-[var(--shadow)] sm:absolute sm:inset-x-auto sm:top-full sm:right-0 sm:mt-2 sm:w-[360px]" aria-label="Notifications">
          <div className="flex items-center justify-between gap-2 border-b border-[var(--line)] px-4 py-3 text-[length:var(--type-small)]">
            <strong>Notifications</strong>
            {count > 0 ? (
              <Button variant="ghost" size="small" onClick={markAllRead}>
                Mark all as read
              </Button>
            ) : null}
          </div>

          {list.kind === "loading" ? (
            <p className="grid justify-items-start gap-2 px-4 py-5 text-[length:var(--type-small)] text-[var(--ink-soft)]" role="status">
              Loading…
            </p>
          ) : list.kind === "error" ? (
            <div className="grid justify-items-start gap-2 px-4 py-5 text-[length:var(--type-small)] text-[var(--ink-soft)]" role="alert">
              <p>We couldn’t load your notifications.</p>
              <Button variant="secondary" size="small" onClick={loadList}>
                Try again
              </Button>
            </div>
          ) : list.items.length === 0 ? (
            <p className="grid justify-items-start gap-2 px-4 py-5 text-[length:var(--type-small)] text-[var(--ink-soft)]">You’re all caught up.</p>
          ) : (
            <ul className="m-0 max-h-[360px] list-none overflow-y-auto p-0">
              {list.items.map((item) => (
                <li key={item.id}>
                  <button
                    type="button"
                    className={`grid w-full cursor-pointer grid-cols-[10px_1fr] gap-2 border-0 border-b border-[var(--line)] bg-transparent px-4 py-3 text-left text-[length:var(--type-small)] [overflow-wrap:anywhere] hover:bg-[var(--mint)] ${item.readAt ? "" : "font-bold"}`}
                    onClick={() => markRead(item)}
                    aria-label={`${item.readAt ? "" : "Unread: "}${item.message}`}
                  >
                    <span className={item.readAt ? undefined : "mt-1 h-2 w-2 rounded-full bg-[var(--forest)]"} aria-hidden="true" />
                    <span>
                      {item.message}
                      <span className="mt-0.5 block font-normal text-[var(--ink-soft)]">{timeAgo(item.createdAt)}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}

          <div className="flex items-center justify-between gap-2 border-t border-[var(--line)] px-4 py-3 text-[length:var(--type-small)]">
            <Link
              className="text-link"
              href="/account/notifications"
              onClick={() => setOpen(false)}
            >
              See all notifications
            </Link>
          </div>
        </section>
      ) : null}
    </div>
  );
}
