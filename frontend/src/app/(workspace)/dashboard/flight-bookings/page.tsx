import type { Metadata } from "next";
import Link from "next/link";

import { UrlPagination } from "@/components/admin/url-pagination";
import { DataTable } from "@/components/ui/data-table";
import type { TableColumn } from "@/components/ui/data-table";
import { EmptyState } from "@/components/ui/states";
import { StatusBadge } from "@/components/ui/status-badge";
import { serverApiRequest } from "@/lib/api/server";
import {
  displayStatus,
  formatLocalIso,
  GROUPS,
  holdIsActive,
  parseGroup,
  routeLabel,
} from "@/lib/flight-bookings/display";
import { formatMoney } from "@/lib/flight-bookings/money";
import { bookingDetailsHref, checkoutHref, MY_FLIGHT_BOOKINGS } from "@/lib/flight-bookings/routes";
import type { FlightBookingList, FlightBookingListItem } from "@/lib/flight-bookings/types";

export const metadata: Metadata = { title: "My flight bookings", robots: { index: false } };

function passengersLabel(passengers: FlightBookingListItem["passengers"]): string {
  const [first, ...rest] = passengers;
  if (!first) return "—";
  return rest.length ? `${first.fullName} +${rest.length}` : first.fullName;
}

const columns: TableColumn<FlightBookingListItem>[] = [
  { key: "reference", heading: "Reference", render: (b) => b.bookingReference ?? "Not issued yet" },
  {
    key: "flight",
    heading: "Flight",
    render: (b) => (
      <>
        {routeLabel(b.segments)}
        <br />
        <span className="field-hint">{b.segments.map((s) => s.flightNumber).join(" · ")}</span>
      </>
    ),
  },
  {
    key: "date",
    heading: "Departure (local)",
    render: (b) => (b.segments[0] ? formatLocalIso(b.segments[0].departureLocalTime) : "—"),
  },
  { key: "passengers", heading: "Passengers", render: (b) => passengersLabel(b.passengers) },
  { key: "cabin", heading: "Cabin", render: (b) => [...new Set(b.segments.map((s) => s.cabinCategory))].join(" / ") },
  { key: "total", heading: "Total", render: (b) => formatMoney(b.totalPrice, b.currency) },
  { key: "status", heading: "Status", render: (b) => <StatusBadge status={displayStatus(b)} /> },
  {
    key: "actions",
    heading: "",
    render: (b) => (
      <span className="field-actions">
        <Link className="text-link" href={bookingDetailsHref(b.id)}>
          View<span className="visually-hidden"> booking {b.bookingReference ?? routeLabel(b.segments)}</span>
        </Link>
        {holdIsActive(b) ? (
          <Link className="button button-primary button-small" href={checkoutHref(b.id)}>
            Continue to payment
          </Link>
        ) : null}
      </span>
    ),
  },
];

/** FLT-25: the traveller's flight bookings by group. Dynamic SSR. */
export default async function MyFlightBookings({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const query = await searchParams;
  const group = parseGroup(query.group);
  const page = typeof query.page === "string" && /^\d+$/.test(query.page) && Number(query.page) > 0 ? query.page : "1";
  const result = await serverApiRequest<FlightBookingList>(
    `/flight-bookings?group=${group}&page=${encodeURIComponent(page)}`,
  );
  const current = GROUPS.find((g) => g.value === group)!;

  return (
    <div className="form-stack">
      <header className="page-heading">
        <div>
          <p className="eyebrow-small">Your trips</p>
          <h1>Flight bookings</h1>
        </div>
        <Link className="button button-primary" href="/flights">
          Book a flight
        </Link>
      </header>

      <nav className="field-actions" aria-label="Booking groups">
        {GROUPS.map((g) => (
          <Link
            key={g.value}
            href={g.value === "upcoming" ? MY_FLIGHT_BOOKINGS : `${MY_FLIGHT_BOOKINGS}?group=${g.value}`}
            className={`button button-small ${g.value === group ? "button-primary" : "button-secondary"}`}
            aria-current={g.value === group ? "page" : undefined}
          >
            {g.label} ({result.counts[g.value]})
          </Link>
        ))}
      </nav>

      {result.items.length === 0 ? (
        <EmptyState
          title={`No ${current.label.toLowerCase()} bookings`}
          message={current.empty}
          action={
            group === "upcoming" ? (
              <Link className="button button-secondary" href="/flights">
                Search flights
              </Link>
            ) : undefined
          }
        />
      ) : (
        <section className="panel form-stack" aria-label={`${current.label} bookings`}>
          <DataTable columns={columns} rows={result.items} rowKey={(b) => b.id} />
          <UrlPagination
            page={result.page}
            totalPages={result.totalPages}
            query={group === "upcoming" ? {} : { group }}
          />
        </section>
      )}
    </div>
  );
}
