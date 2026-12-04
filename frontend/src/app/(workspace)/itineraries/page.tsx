import type { Metadata } from "next";
import Link from "next/link";

import { UrlPagination } from "@/components/admin/url-pagination";
import { EmptyState } from "@/components/ui/states";
import { serverApiRequest } from "@/lib/api/server";
import { countryNames, formatDay, formatTimestamp, pageFrom } from "@/lib/itineraries/form";
import type { ItineraryListItem, Paginated } from "@/lib/itineraries/types";

export const metadata: Metadata = { title: "My itineraries" };

type SearchParams = Record<string, string | string[] | undefined>;

/**
 * My itineraries (ITN-03). Dynamic SSR: the list is the signed-in user's
 * own data, fetched per request with their session, most recently updated
 * first, 10 per page (GEN-05).
 */
export default async function MyItinerariesPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const page = pageFrom((await searchParams).page);
  const result = await serverApiRequest<Paginated<ItineraryListItem>>(
    `/itineraries/mine?page=${page}`,
  );

  return (
    <div className="form-stack">
      <div className="page-heading">
        <div>
          <p className="eyebrow-small">Plan</p>
          <h1>My itineraries</h1>
          <p>Plan trips day by day, keep a budget, and share the ones you like.</p>
        </div>
        <div className="field-actions">
          <Link className="button button-secondary button-default" href="/itineraries/public">
            Browse public itineraries
          </Link>
          <Link className="button button-primary button-default" href="/itineraries/new">
            New itinerary
          </Link>
        </div>
      </div>

      {result.items.length === 0 ? (
        <EmptyState
          title={page > 1 ? "No itineraries on this page" : "No itineraries yet"}
          message={
            page > 1
              ? "Go back to the first page to see your itineraries."
              : "Create your first itinerary to start planning a trip."
          }
          action={
            <Link className="button button-primary button-default" href={page > 1 ? "/itineraries" : "/itineraries/new"}>
              {page > 1 ? "First page" : "New itinerary"}
            </Link>
          }
        />
      ) : (
        <ul className="grid gap-4">
          {result.items.map((item) => (
            <li className="panel flex flex-wrap items-start justify-between gap-4" key={item.id}>
              <div className="grid gap-1 min-w-0">
                <h2 className="card-title">
                  <Link className="text-link" href={`/itineraries/${item.id}`}>
                    {item.title}
                  </Link>
                </h2>
                <p className="text-sm">
                  {countryNames(item.countries)} · starts {formatDay(item.startDate)} ·{" "}
                  {item.dayCount} day{item.dayCount === 1 ? "" : "s"}
                </p>
                <p className="field-hint">Updated {formatTimestamp(item.updatedAt)}</p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <span className={`status-badge ${item.isPublic ? "status-confirmed" : "status-pending"}`}>
                  {item.isPublic ? "Public" : "Private"}
                </span>
                {item.isHidden ? (
                  <span className="status-badge status-expired">Hidden by an admin</span>
                ) : null}
                <Link className="button button-secondary button-small" href={`/itineraries/${item.id}/edit`}>
                  Edit
                </Link>
              </div>
            </li>
          ))}
        </ul>
      )}
      <UrlPagination page={result.page} totalPages={result.totalPages} query={{}} />
    </div>
  );
}
