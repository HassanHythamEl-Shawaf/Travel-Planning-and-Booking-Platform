import Link from "next/link";
import { notFound } from "next/navigation";

import { EmptyState } from "@/components/ui/states";
import { StatusBadge } from "@/components/ui/status-badge";
import { serverApiRequest } from "@/lib/api/server";
import type { HotelBookingDetails } from "@/lib/hotel-bookings/types";
import { HotelPaymentConfirmationWaiter } from "@/components/hotels/payment-confirmation-waiter";

export default async function HotelConfirmationPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[a-f\d]{24}$/i.test(id)) notFound();
  const booking = await serverApiRequest<HotelBookingDetails>(`/hotel-bookings/${id}`);
  if (booking.status === "Pending Payment") {
    return <div className="form-stack"><header className="page-heading"><div><p className="eyebrow-small">Hotel booking</p><h1>Almost there</h1></div></header><HotelPaymentConfirmationWaiter bookingId={id} /></div>;
  }
  if (booking.status === "Expired" || booking.status === "Cancelled") {
    return <EmptyState title={booking.status === "Expired" ? "This reservation expired" : "This reservation was cancelled"} message="The hold may have ended or the reservation is no longer active." action={<Link className="button button-primary" href="/hotels">Search hotels</Link>} />;
  }
  return <main className="form-stack"><header className="page-heading"><div><p className="eyebrow-small">Booking confirmed</p><h1>You’re all set.</h1></div></header><section className="panel form-stack"><p className="eyebrow-small">Booking reference</p><p className="form-title">{booking.bookingReference}</p><StatusBadge status={booking.status} /><div className="field-actions"><Link className="button button-secondary" href={`/dashboard/hotel-reservations/${id}`}>View reservation</Link></div></section></main>;
import { HotelPaymentWaiter } from "@/components/hotels/hotel-payment-waiter";
import { EmptyState } from "@/components/ui/states";
import { StatusBadge } from "@/components/ui/status-badge";
import { getHotelBooking } from "@/lib/hotel-bookings/api";
import {
  HOTEL_SEARCH_PATH,
  RESERVATIONS_PATH,
  checkoutHref,
  effectiveStatus,
  formatDate,
  formatMoney,
  guestsLabel,
  holdIsActive,
  isObjectId,
  nightsLabel,
  reservationHref,
  roomGuestsLabel,
} from "@/lib/hotel-bookings/view";

export const metadata = {
  title: "Reservation confirmation | Wayfarer",
  robots: { index: false },
};

/**
 * HTL-17: where checkout (Person 7) sends the traveller after paying.
 * Dynamic SSR: always reads the reservation's current status from the backend.
 */
export default async function HotelReservationConfirmation({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  if (!isObjectId(id)) notFound();
  // 404 for unknown ids and other users' reservations (ACC-11), handled by the API client.
  const booking = await getHotelBooking(id);
  const now = new Date();
  const status = effectiveStatus(booking, now);

  if (status === "Pending Payment") {
    return (
      <div className="form-stack">
        <header className="page-heading">
          <div>
            <p className="eyebrow-small">Hotel reservation</p>
            <h1>Almost there</h1>
          </div>
        </header>
        <HotelPaymentWaiter
          bookingId={booking.id}
          holdExpiresAt={booking.holdExpiresAt}
          payHref={holdIsActive(booking, now) ? checkoutHref(booking.id) : null}
          reservationsHref={RESERVATIONS_PATH}
        />
      </div>
    );
  }

  if (status === "Expired" || status === "Cancelled") {
    return (
      <EmptyState
        title={status === "Expired" ? "This reservation expired" : "This reservation was cancelled"}
        message={
          status === "Expired"
            ? "The 10-minute hold ended before the payment was confirmed, so the rooms were released. You have not been charged for this reservation."
            : "This reservation is no longer active. Its details and any refund are in your reservations."
        }
        action={
          <div className="field-actions">
            <Link className="button button-primary" href={HOTEL_SEARCH_PATH}>
              Search hotels
            </Link>
            <Link className="button button-secondary" href={reservationHref(booking.id)}>
              View reservation
            </Link>
          </div>
        }
      />
    );
  }

  // Confirmed (or already Completed).
  const policy = booking.cancellationPolicy;
  const facts: [string, string][] = [
    ["Hotel", booking.hotelName],
    ["Check-in", `${formatDate(booking.checkIn)}${policy ? ` from ${policy.checkInTime}` : ""}`],
    ["Check-out", formatDate(booking.checkOut)],
    ["Length", nightsLabel(booking.nights)],
    [
      booking.rooms.length === 1 ? "Room" : "Rooms",
      booking.rooms.map((room) => `${room.roomName} (${roomGuestsLabel(room)})`).join("; "),
    ],
    ["Guests", guestsLabel(booking.guests)],
    ["Total paid", formatMoney(booking.totalPrice, booking.currency)],
  ];

  return (
    <div className="form-stack">
      <header className="page-heading">
        <div>
          <p className="eyebrow-small">Reservation confirmed</p>
          <h1>You’re all set.</h1>
          <p>
            We’ve sent the reservation details to your notifications. Keep your reference handy for
            check-in.
          </p>
        </div>
      </header>

      <section className="panel form-stack" aria-label="Booking reference">
        <p className="eyebrow-small">Booking reference</p>
        <p className="form-title">{booking.bookingReference}</p>
        <p>
          <StatusBadge status={status} />
        </p>
      </section>

      <section className="panel form-stack" aria-labelledby="stay-summary">
        <h2 id="stay-summary">Your stay</h2>
        <dl className="form-stack">
          {facts.map(([label, value]) => (
            <div key={label} className="field-actions">
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
      </section>

      <div className="field-actions">
        <Link className="button button-secondary" href={reservationHref(booking.id)}>
          View reservation details
        </Link>
        <Link className="text-link" href={RESERVATIONS_PATH}>
          All my hotel reservations
        </Link>
      </div>
    </div>
  );
}
