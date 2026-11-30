import type { Metadata } from "next";
import Link from "next/link";

import { MarkReadButton } from "@/components/notifications/notification-actions";
import { EmptyState } from "@/components/ui/states";
import { serverApiRequest } from "@/lib/api/server";
import { timeAgo } from "@/lib/notifications/notifications";
import type { NotificationItem, Page } from "@/lib/notifications/notifications";

export const metadata: Metadata = { title: "Notifications" };

type SearchParams = Record<string, string | string[] | undefined>;

function href(unreadOnly: boolean, page: number): string {
  const query = new URLSearchParams();
  if (unreadOnly) query.set("unreadOnly", "true");
  if (page > 1) query.set("page", String(page));
  const text = query.toString();
  return text ? `/account/notifications?${text}` : "/account/notifications";
}

/** Dynamic SSR (GEN-01), every role: the filter and page live in the URL. */
export default async function NotificationsPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const sp = await searchParams;
  const unreadOnly = sp.unreadOnly === "true";
  const requested = Number(sp.page);
  const page = Number.isInteger(requested) && requested > 0 ? requested : 1;
  const [list, unread] = await Promise.all([
    serverApiRequest<Page<NotificationItem>>(`/notifications?page=${page}${unreadOnly ? "&unreadOnly=true" : ""}`),
    serverApiRequest<{ count: number }>("/notifications/unread-count"),
  ]);

  return (
    <div className="form-stack">
      <div className="page-heading">
        <div>
          <p className="eyebrow-small">Account</p>
          <h1>Notifications</h1>
          <p>{unread.count > 0 ? `${unread.count} unread` : "Everything is read."}</p>
        </div>
        {unread.count > 0 ? <MarkReadButton label="Mark all as read" /> : null}
      </div>

      <nav className="field-actions" aria-label="Show">
        {[false, true].map((option) => (
          <Link
            key={String(option)}
            href={href(option, 1)}
            aria-current={option === unreadOnly ? "page" : undefined}
            className={`button button-small ${option === unreadOnly ? "button-primary" : "button-secondary"}`}
          >
            {option ? "Unread only" : "All"}
          </Link>
        ))}
      </nav>

      {list.items.length === 0 ? (
        <EmptyState
          title={unreadOnly ? "No unread notifications" : "No notifications yet"}
          message={unreadOnly ? "You’re all caught up." : "Booking updates, account changes and moderation results appear here."}
        />
      ) : (
        <ul className="panel m-0 list-none p-0">
          {list.items.map((item) => (
            <li
              key={item.id}
              className="flex items-start gap-3 border-b border-[var(--line)] px-4 py-3 last:border-b-0"
            >
              <span
                aria-hidden="true"
                className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${item.readAt ? "bg-transparent" : "bg-[var(--forest)]"}`}
              />
              <div className="min-w-0 flex-1 [overflow-wrap:anywhere]">
                <p className={`m-0 ${item.readAt ? "" : "font-bold"}`}>
                  {item.readAt ? null : <span className="sr-only">Unread: </span>}
                  {item.message}
                </p>
                <p className="field-hint m-0">{timeAgo(item.createdAt)}</p>
              </div>
              {item.readAt ? null : <MarkReadButton id={item.id} label="Mark read" />}
            </li>
          ))}
        </ul>
      )}

      {list.totalPages > 1 ? (
        <nav className="pagination" aria-label="Pagination">
          {page > 1 ? (
            <Link className="button button-secondary button-small" href={href(unreadOnly, page - 1)}>
              Previous
            </Link>
          ) : null}
          <span>
            Page <strong>{list.page}</strong> of {list.totalPages}
          </span>
          {page < list.totalPages ? (
            <Link className="button button-secondary button-small" href={href(unreadOnly, page + 1)}>
              Next
            </Link>
          ) : null}
        </nav>
      ) : null}
    </div>
  );
}
