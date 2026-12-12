import Link from "next/link";

import { HotelBookingEntry } from "@/components/hotels/hotel-booking-entry";
import { getAvailableRooms, getHotel } from "@/lib/hotel-bookings/api";
import { hotelCityLabel } from "@/lib/hotels/details";
import { parseRoomSelection, roomListHref } from "@/lib/hotel-bookings/selection";
import type { AvailableRoom, PageQuery } from "@/lib/hotel-bookings/types";
import { HOTEL_SEARCH_PATH, nightsLabel, stayLabel } from "@/lib/hotel-bookings/view";

export const metadata = { title: "Book your stay | Wayfarer", robots: { index: false } };

function unavailable(message: string, href: string, label: string) {
  return (
    <main className="workspace-main form-stack">
      <h1>Check your room selection</h1>
      <p>{message}</p>
      <Link className="text-link" href={href}>
        {label}
      </Link>
    </main>
  );
}

/**
 * HTL-16 / HTL-18: books the rooms chosen on the hotel page. Like the flight
 * booking page, it re-reads the selection from the URL and re-checks it on the
 * server before showing the form. Dynamic SSR, with a client form.
 */
export default async function HotelBookingPage({
  searchParams,
}: {
  searchParams: Promise<PageQuery>;
}) {
  const result = parseRoomSelection(await searchParams, new Date());
  if (!result.ok) return unavailable(result.message, HOTEL_SEARCH_PATH, "Return to hotel search");

  const { selection } = result;
  const backToRooms = roomListHref(selection);
  const [hotel, available] = await Promise.all([
    getHotel(selection.hotelId),
    getAvailableRooms(selection.hotelId, selection.checkIn, selection.checkOut),
  ]);

  const byId = new Map(available.rooms.map((room) => [String(room._id), room]));
  const rooms = selection.roomIds.map((roomId) => byId.get(roomId));
  if (!rooms.every((room): room is AvailableRoom => room !== undefined)) {
    return unavailable(
      "At least one of the rooms you chose is no longer free for these dates. Please choose your rooms again.",
      backToRooms,
      "Back to the room list",
    );
  }

  const place = [hotelCityLabel(hotel.city), hotel.country].filter(Boolean).join(", ");

  return (
    <main className="workspace-main form-stack">
      <header className="page-heading">
        <div>
          <p className="eyebrow-small">Book your stay</p>
          <h1>{hotel.name}</h1>
          {place ? <p>{place}</p> : null}
        </div>
      </header>

      <section className="panel form-stack" aria-label="Your stay">
        <p>
          <strong>{stayLabel(selection)}</strong> · {nightsLabel(available.nights)}
        </p>
        {hotel.checkInTime || hotel.checkOutTime ? (
          <p>
            Check-in from {hotel.checkInTime ?? "the hotel’s usual time"} · check-out by{" "}
            {hotel.checkOutTime ?? "the hotel’s usual time"}
          </p>
        ) : null}
        <Link className="text-link" href={backToRooms}>
          Change rooms or dates
        </Link>
      </section>

      <HotelBookingEntry selection={selection} rooms={rooms} roomListHref={backToRooms} />
    </main>
  );
}
