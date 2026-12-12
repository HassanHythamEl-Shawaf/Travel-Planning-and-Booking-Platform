import Link from "next/link";
import type { ReactNode } from "react";

import { ReservationList } from "@/components/hotels/reservation-list";
import { ReservationPagination } from "@/components/hotels/reservation-pagination";
import { ReservationTabs } from "@/components/hotels/reservation-tabs";
import { EmptyState } from "@/components/ui/states";
import { getHotelBookings } from "@/lib/hotel-bookings/api";
import type {
  HotelBookingGroup,
  HotelBookingList,
  PageQuery,
} from "@/lib/hotel-bookings/types";
import {
  EMPTY_COPY,
  GROUP_LABELS,
  HOTEL_SEARCH_PATH,
  parseGroup,
  parsePage,
  reservationsHref,
} from "@/lib/hotel-bookings/view";

export const metadata = {
  title: "My hotel reservations | Wayfarer",
  robots: { index: false },
};

function groupContent(group: HotelBookingGroup, list: HotelBookingList, now: Date): ReactNode {
  if (list.total === 0) {
    const copy = EMPTY_COPY[group];
    return (
      <EmptyState
        title={copy.title}
        message={copy.message}
        action={
          group === "upcoming" ? (
            <Link className="text-link" href={HOTEL_SEARCH_PATH}>
              Search hotels
            </Link>
          ) : undefined
        }
      />
    );
  }

  if (list.data.length === 0) {
    const pages = list.totalPages === 1 ? "is only 1 page" : `are only ${list.totalPages} pages`;
    return (
      <EmptyState
        title="This page is empty"
        message={`There ${pages} of ${GROUP_LABELS[group].toLowerCase()} reservations.`}
        action={
          <Link className="text-link" href={reservationsHref(group)}>
            Go to the first page
          </Link>
        }
      />
    );
  }

  return (
    <>
      <ReservationList bookings={list.data} now={now} />
      <ReservationPagination group={group} page={list.page} totalPages={list.totalPages} />
    </>
  );
}

export default async function ReservationsPage({
  searchParams,
}: {
  searchParams: Promise<PageQuery>;
}) {
  const query = await searchParams;
  const group = parseGroup(query.group);
  const page = parsePage(query.page);
  const list = await getHotelBookings(group, page);
  // Read the clock after the request, so the page is already dynamic.
  const now = new Date();

  return (
    <div className="form-stack">
      <header className="page-heading">
        <div>
          <h1>My hotel reservations</h1>
          <p>Your hotel stays, grouped by when they happen.</p>
        </div>
      </header>
      <ReservationTabs active={group} counts={list.counts} />
      <section className="form-stack" aria-label={`${GROUP_LABELS[group]} reservations`}>
        {groupContent(group, list, now)}
      </section>
    </div>
  );
}
