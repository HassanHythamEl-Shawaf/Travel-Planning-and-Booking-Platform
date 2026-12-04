import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { BookingSummary } from "@/components/flight-bookings/booking-summary";
import { ETicketButton } from "@/components/flight-bookings/e-ticket-button";
import { PaymentConfirmationWaiter } from "@/components/flight-bookings/payment-confirmation-waiter";
import { EmptyState } from "@/components/ui/states";
import { StatusBadge } from "@/components/ui/status-badge";
import { serverApiRequest } from "@/lib/api/server";
import { bookingDetailsHref, MY_FLIGHT_BOOKINGS } from "@/lib/flight-bookings/routes";
import type { FlightBookingDetails } from "@/lib/flight-bookings/types";

export const metadata: Metadata = {
  title: "Booking confirmation",
  robots: { index: false },
};

/**
 * FLT-23: where checkout (Person 7) sends the traveller after paying.
 * Dynamic SSR: always reads the booking's current status from the backend.
 */
export default async function FlightBookingConfirmation({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  if (!/^[a-f\d]{24}$/i.test(id)) notFound();
  // 404 for unknown ids and other users' bookings (ACC-11), handled by the API client.
  const booking = await serverApiRequest<FlightBookingDetails>(`/flight-bookings/${id}`);

  if (booking.status === "Pending Payment") {
    return (
      <div className="form-stack">
        <header className="page-heading">
          <div>
            <p className="eyebrow-small">Flight booking</p>
            <h1>Almost there</h1>
          </div>
        </header>
        <PaymentConfirmationWaiter bookingId={booking.id} />
      </div>
    );
  }

  if (booking.status === "Expired" || booking.status === "Cancelled") {
    return (
      <EmptyState
        title={booking.status === "Expired" ? "This booking expired" : "This booking was cancelled"}
        message={
          booking.status === "Expired"
            ? "The 10-minute hold ended before the payment was confirmed, so the seats were released. You have not been charged for this booking."
            : "This booking is no longer active. Its details and any refund are in your bookings."
        }
        action={
          <div className="field-actions">
            <Link className="button button-primary" href="/flights">Search flights</Link>
            <Link className="button button-secondary" href={bookingDetailsHref(booking.id)}>View booking</Link>
          </div>
        }
      />
    );
  }

  // Confirmed (or already Completed).
  const reference = booking.bookingReference ?? "";
  return (
    <div className="form-stack">
      <header className="page-heading">
        <div>
          <p className="eyebrow-small">Booking confirmed</p>
          <h1>You’re all set.</h1>
          <p>
            We’ve sent the booking details to your notifications. Keep your reference handy and bring the
            passport or ID used for each passenger.
          </p>
        </div>
      </header>

      <section className="panel form-stack" aria-label="Booking reference">
        <p className="eyebrow-small">Booking reference</p>
        <p className="form-title">{reference}</p>
        <p>
          <StatusBadge status={booking.status} />
        </p>
        <div className="field-actions">
          <ETicketButton bookingId={booking.id} bookingReference={reference} />
        </div>
      </section>

      <BookingSummary summary={booking} />

      <div className="field-actions">
        <Link className="button button-secondary" href={bookingDetailsHref(booking.id)}>
          View booking details
        </Link>
        <Link className="text-link" href={MY_FLIGHT_BOOKINGS}>
          All my bookings
        </Link>
      </div>
    </div>
  );
}
