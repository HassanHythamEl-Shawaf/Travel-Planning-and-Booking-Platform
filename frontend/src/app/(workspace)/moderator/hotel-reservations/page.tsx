import Link from "next/link";
import type { ReactNode } from "react";

import { HotelReservationFilters } from "@/components/hotels/hotel-reservation-filters";
import { HotelReservationsPagination } from "@/components/hotels/hotel-reservations-pagination";
import { HotelReservationsTable } from "@/components/hotels/hotel-reservations-table";
import { EmptyState } from "@/components/ui/states";
import { getHotelReservations, getModeratorAssignment } from "@/lib/hotel-bookings/api";
import {
  MODERATOR_RESERVATIONS_PATH,
  hasActiveFilters,
  moderatorReservationsHref,
  parseReservationQuery,
  type ParsedReservationQuery,
} from "@/lib/hotel-bookings/moderator";
import type { HotelReservationList, PageQuery } from "@/lib/hotel-bookings/types";

export const metadata = { title: "Hotel reservations | Wayfarer", robots: { index: false } };

function results(query: ParsedReservationQuery, list: HotelReservationList, now: Date): ReactNode {
  if (list.total === 0) {
    return hasActiveFilters(query.filters) ? (
      <EmptyState
        title="No reservations match these filters"
        message="Try another status or a wider check-in range."
        action={
          <Link className="text-link" href={MODERATOR_RESERVATIONS_PATH}>
            Clear filters
          </Link>
        }
      />
    ) : (
      <EmptyState
        title="No reservations yet"
        message="Reservations for your hotel will appear here as soon as guests book."
      />
    );
  }
  if (list.data.length === 0) {
    return (
      <EmptyState
        title="This page is empty"
        message={`There ${list.totalPages === 1 ? "is only 1 page" : `are only ${list.totalPages} pages`} of reservations.`}
        action={
          <Link className="text-link" href={moderatorReservationsHref(query.filters)}>
            Go to the first page
          </Link>
        }
      />
    );
  }
  return (
    <>
      <HotelReservationsTable rows={list.data} now={now} />
      <HotelReservationsPagination filters={query.filters} page={list.page} totalPages={list.totalPages} />
    </>
  );
}

/**
 * HTL-22: reservations for the moderator's assigned hotel (guest, dates, status),
 * filterable by status and check-in range. Dynamic SSR, like the other dashboards.
 */
export default async function HotelReservationsForModerator({
  searchParams,
}: {
  searchParams: Promise<PageQuery>;
}) {
  const query = parseReservationQuery(await searchParams);
  const assignment = await getModeratorAssignment();

  if (assignment.providerType !== "hotel") {
    return (
      <EmptyState
        title="This page is for hotel moderators"
        message="Your account manages an airline. Its bookings are in your airline dashboard."
        action={
          <Link className="text-link" href="/moderator">
            Go to your dashboard
          </Link>
        }
      />
    );
  }

  const filtersInvalid = Boolean(query.errors.from || query.errors.to);
  const list = filtersInvalid
    ? null
    : await getHotelReservations(assignment.providerId, query.filters, query.page);
  const now = new Date();

  return (
    <div className="form-stack">
      <Link className="text-link" href="/moderator">
        Back to the dashboard
      </Link>
      <header className="page-heading">
        <div>
          <p className="eyebrow-small">Hotel dashboard</p>
          <h1>Reservations</h1>
          <p>Every reservation for your hotel, latest check-in first.</p>
        </div>
      </header>

      <HotelReservationFilters query={query} />

      <section className="form-stack" aria-label="Reservations">
        {list ? (
          results(query, list, now)
        ) : (
          <p className="table-empty">Fix the dates above to see reservations.</p>
        )}
      </section>
    </div>
  );
}
