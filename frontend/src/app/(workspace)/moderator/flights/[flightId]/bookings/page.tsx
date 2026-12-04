import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { DownloadButton } from "@/components/flight-bookings/download-button";
import { DataTable } from "@/components/ui/data-table";
import type { TableColumn } from "@/components/ui/data-table";
import { EmptyState } from "@/components/ui/states";
import { StatusBadge } from "@/components/ui/status-badge";
import { serverApiRequest } from "@/lib/api/server";
import { MODERATOR_FLIGHTS, passengerExportPath } from "@/lib/flight-bookings/routes";
import type { ModeratorFlightBookings } from "@/lib/flight-bookings/types";
import { getFlightDetails } from "@/lib/flights/details";
import type { FlightDetails } from "@/lib/flights/details";
import { formatInZone } from "@/lib/flights/format-in-zone";

export const metadata: Metadata = { title: "Flight bookings · Airline dashboard", robots: { index: false } };

type BookingRow = ModeratorFlightBookings["items"][number];
type CabinRow = FlightDetails["cabins"][number];
interface PassengerRow {
  key: string;
  name: string;
  reference: string;
  cabin: string;
  status: BookingRow["status"];
}

const bookingColumns: TableColumn<BookingRow>[] = [
  { key: "reference", heading: "Reference", render: (b) => b.bookingReference },
  { key: "passengers", heading: "Passengers", render: (b) => b.passengers.map((p) => p.name).join(", ") },
  { key: "cabin", heading: "Cabin", render: (b) => b.cabin },
  { key: "seats", heading: "Seats", render: (b) => b.seats },
  { key: "status", heading: "Status", render: (b) => <StatusBadge status={b.status} /> },
];

const cabinColumns: TableColumn<CabinRow>[] = [
  { key: "cabin", heading: "Cabin", render: (c) => c.category },
  { key: "remaining", heading: "Seats remaining", render: (c) => c.seatsRemaining },
];

const passengerColumns: TableColumn<PassengerRow>[] = [
  { key: "name", heading: "Passenger", render: (p) => p.name },
  { key: "reference", heading: "Booking", render: (p) => p.reference },
  { key: "cabin", heading: "Cabin", render: (p) => p.cabin },
  { key: "status", heading: "Status", render: (p) => <StatusBadge status={p.status} /> },
];

/**
 * FLT-29: one flight's bookings for its airline's moderator, inside Person 3's
 * dashboard. The backend checks the moderator is assigned to this airline
 * (403 goes to /forbidden). Dynamic SSR.
 */
export default async function ModeratorFlightBookingsPage({
  params,
}: {
  params: Promise<{ flightId: string }>;
}) {
  const { flightId } = await params;
  if (!/^[a-f\d]{24}$/i.test(flightId)) notFound();
  const [bookings, flight] = await Promise.all([
    serverApiRequest<ModeratorFlightBookings>(`/flights/${flightId}/bookings`),
    getFlightDetails(flightId),
  ]);
  const passengers: PassengerRow[] = bookings.items.flatMap((b) =>
    b.passengers.map((p) => ({ key: p.id, name: p.name, reference: b.bookingReference, cabin: b.cabin, status: b.status })),
  );

  return (
    <div className="form-stack">
      <Link className="text-link" href={MODERATOR_FLIGHTS}>
        Back to flights
      </Link>
      <header className="page-heading">
        <div>
          <p className="eyebrow-small">Airline dashboard · Bookings</p>
          <h1>
            {flight.flightNumber} · {flight.departureAirportCode} → {flight.arrivalAirportCode}
          </h1>
          <p>
            Departs {formatInZone(flight.departureLocalTime, flight.departureTimeZone)} · {flight.status}
          </p>
        </div>
      </header>

      <section className="panel form-stack" aria-labelledby="cabins-title">
        <h2 id="cabins-title">Seats remaining</h2>
        <DataTable columns={cabinColumns} rows={flight.cabins} rowKey={(c) => c.id} />
      </section>

      {bookings.items.length === 0 ? (
        <EmptyState
          title="No bookings yet"
          message="Confirmed, cancelled and completed bookings for this flight will appear here. Unpaid holds are not listed."
        />
      ) : (
        <>
          <section className="panel form-stack" aria-labelledby="bookings-title">
            <h2 id="bookings-title">Bookings ({bookings.items.length})</h2>
            <DataTable columns={bookingColumns} rows={bookings.items} rowKey={(b) => b.id} />
          </section>

          <section className="panel form-stack" aria-labelledby="passengers-title">
            <div className="field-actions">
              <h2 id="passengers-title">Passenger list ({passengers.length})</h2>
            </div>
            <DownloadButton
              path={passengerExportPath(flightId)}
              fileName={`passengers-${flight.flightNumber}.csv`}
              label="Export passenger list (CSV)"
              busyLabel="Preparing CSV…"
              variant="secondary"
            />
            <DataTable columns={passengerColumns} rows={passengers} rowKey={(p) => p.key} />
          </section>
        </>
      )}
    </div>
  );
}
