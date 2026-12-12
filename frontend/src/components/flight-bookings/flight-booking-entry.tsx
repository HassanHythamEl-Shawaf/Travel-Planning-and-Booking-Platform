import Link from "next/link";

import { FlightBookingForm } from "@/components/flight-bookings/flight-booking-form";
import type { PartyCounts } from "@/lib/flight-bookings/passengers";
import type { FlightSelection } from "@/lib/flight-bookings/types";
import { getViewer } from "@/lib/flight-bookings/viewer";

/**
 * Booking area under the flight selection on /flights/book (FLT-19).
 * Guests log in first and come straight back to this selection (ACC-10).
 */
export async function FlightBookingEntry({
  selections,
  party,
  travelDate,
}: {
  selections: FlightSelection[];
  party: PartyCounts;
  /** Outbound departure date at the departure airport (YYYY-MM-DD). */
  travelDate: string;
}) {
  const [outbound, inbound] = selections;
  const query = new URLSearchParams({
    outboundId: outbound.flightId,
    outboundCabin: outbound.cabinCategory,
    adults: String(party.adults),
    children: String(party.children),
    infants: String(party.infants),
    ...(inbound && { returnId: inbound.flightId, returnCabin: inbound.cabinCategory }),
  });
  const here = `/flights/book?${query}`;
  const changeFlightHref = `/flights/${outbound.flightId}`;
  const viewer = await getViewer();

  if (viewer === "guest") {
    return (
      <section className="panel form-stack">
        <h2>Log in to book</h2>
        <p>You need a traveller account to enter passenger details. We’ll bring you back to this flight.</p>
        <div className="field-actions">
          <Link className="button button-primary" href={`/login?returnTo=${encodeURIComponent(here)}`}>
            Log in
          </Link>
          <Link className="button button-secondary" href={`/register?returnTo=${encodeURIComponent(here)}`}>
            Create an account
          </Link>
        </div>
      </section>
    );
  }

  if (viewer === "admin" || viewer === "moderator") {
    return (
      <section className="panel form-stack">
        <h2>Bookings are for traveller accounts</h2>
        <p>Administrator and moderator accounts can view flights but cannot book them.</p>
      </section>
    );
  }

  return (
    <FlightBookingForm
      selections={selections}
      party={party}
      travelDate={travelDate}
      changeFlightHref={changeFlightHref}
    />
  );
}
