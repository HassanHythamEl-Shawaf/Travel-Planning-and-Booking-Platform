import Link from "next/link";

import { HotelBookingForm } from "@/components/hotels/hotel-booking-form";
import { getViewer } from "@/lib/flight-bookings/viewer";
import { bookingHref, type RoomSelection } from "@/lib/hotel-bookings/selection";
import type { AvailableRoom } from "@/lib/hotel-bookings/types";

/**
 * Booking area under the room selection on /hotels/book (HTL-16).
 * Guests log in first and come straight back to this selection (ACC-10).
 */
export async function HotelBookingEntry({
  selection,
  rooms,
  roomListHref,
}: {
  selection: RoomSelection;
  rooms: AvailableRoom[];
  roomListHref: string;
}) {
  const here = bookingHref(selection);
  const viewer = await getViewer();

  if (viewer === "guest") {
    return (
      <section className="panel form-stack">
        <h2>Log in to book</h2>
        <p>You need a traveller account to book rooms. We’ll bring you back to this selection.</p>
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
        <p>Administrator and moderator accounts can view hotels but cannot book them.</p>
      </section>
    );
  }

  return <HotelBookingForm selection={selection} rooms={rooms} roomListHref={roomListHref} />;
}
