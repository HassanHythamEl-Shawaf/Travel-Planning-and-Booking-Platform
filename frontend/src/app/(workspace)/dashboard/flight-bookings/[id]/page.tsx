import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { BookingSummary } from "@/components/flight-bookings/booking-summary";
import { CancelBookingSlot } from "@/components/flight-bookings/cancel-booking-slot";
import { ETicketButton } from "@/components/flight-bookings/e-ticket-button";
import { StatusBadge } from "@/components/ui/status-badge";
import { serverApiRequest } from "@/lib/api/server";
import { displayStatus, hasDeparted, holdIsActive, routeLabel } from "@/lib/flight-bookings/display";
import { formatMoney } from "@/lib/flight-bookings/money";
import { checkoutHref, MY_FLIGHT_BOOKINGS } from "@/lib/flight-bookings/routes";
import type { FlightBookingDetails } from "@/lib/flight-bookings/types";
import { PaymentStatus, RefundStatus } from "@/components/payments/payment-status";

export const metadata: Metadata = { title: "Flight booking details", robots: { index: false } };

function formatUtc(iso: string | null): string | null {
  if (!iso) return null;
  return `${new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "UTC" }).format(new Date(iso))} UTC`;
}

function minutesLeft(iso: string): number {
  return Math.max(1, Math.ceil((Date.parse(iso) - Date.now()) / 60_000));
}

/** FLT-25 / FLT-26: one booking, owner only (ACC-11). Dynamic SSR. */
export default async function FlightBookingDetailsPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  if (!/^[a-f\d]{24}$/i.test(id)) notFound();
  const booking = await serverApiRequest<FlightBookingDetails>(`/flight-bookings/${id}`);
  const status = displayStatus(booking);
  const payable = holdIsActive(booking);
  const departed = hasDeparted(booking.segments);
  const timeline = [
    ["Booked", formatUtc(booking.createdAt)],
    ["Confirmed", formatUtc(booking.confirmedAt)],
    ["Expired", formatUtc(booking.expiredAt)],
    ["Cancelled", formatUtc(booking.cancelledAt)],
    ["Completed", formatUtc(booking.completedAt)],
  ].filter((entry): entry is [string, string] => entry[1] !== null);

  return (
    <div className="form-stack">
      <Link className="text-link" href={MY_FLIGHT_BOOKINGS}>
        Back to my bookings
      </Link>
      <header className="page-heading">
        <div>
          <p className="eyebrow-small">Flight booking · {routeLabel(booking.segments)}</p>
          <h1>{booking.bookingReference ?? "Awaiting payment"}</h1>
          <p>
            <StatusBadge status={status} />
          </p>
        </div>
      </header>

      {payable && booking.holdExpiresAt ? (
        <section className="panel form-stack" aria-label="Payment">
          <h2>Complete your payment</h2>
          <p>
            Your seats are held for about {minutesLeft(booking.holdExpiresAt)} more minute(s). After that the booking
            expires and the seats are released.
          </p>
          <div className="field-actions">
            <Link className="button button-primary" href={checkoutHref(booking.id)}>
              Continue to payment
            </Link>
          </div>
        </section>
      ) : null}

      {status === "Expired" ? (
        <section className="panel form-stack" aria-label="Expired">
          <h2>This booking expired</h2>
          <p>The hold ended before the payment was confirmed, so the seats were released. You were not charged.</p>
          <div className="field-actions">
            <Link className="button button-secondary" href="/flights">
              Search flights
            </Link>
          </div>
        </section>
      ) : null}

      {status === "Confirmed" || status === "Completed" ? (
        <section className="panel form-stack" aria-label="Ticket">
          <h2>Your e-ticket</h2>
          <div className="field-actions">
            <ETicketButton bookingId={booking.id} bookingReference={booking.bookingReference ?? ""} />
          </div>
          {status === "Confirmed" && !departed ? (
            <>
              <h2>Change of plans?</h2>
              <p className="field-hint">
                You can cancel before departure. You&apos;ll see the refund from the airline&apos;s policy before
                confirming.
              </p>
              <div className="field-actions">
                <CancelBookingSlot bookingId={booking.id} />
              </div>
            </>
          ) : null}
        </section>
      ) : null}

      {status === "Cancelled" ? (
        <section className="panel form-stack" aria-label="Cancellation">
          <h2>Cancelled</h2>
          <p>
            {booking.cancellationSource === "flight-cancelled"
              ? "The airline cancelled this flight, so the whole booking was cancelled with a full refund."
              : "You cancelled this booking."}
          </p>
          {booking.refundAmount !== null ? (
            <p>
              Refund: <strong>{formatMoney(booking.refundAmount, booking.currency)}</strong>
              {booking.refundPercentage !== null ? ` (${booking.refundPercentage}% of the total)` : null}
            </p>
          ) : null}
          {/* Person 7's RefundStatus (Pending, Refunded, Failed) mounts here. */}
          <div data-slot="refund-status" data-booking-type="flight" data-booking-id={booking.id}>
            <RefundStatus refundId={booking.refundId} />
          </div>
        </section>
      ) : null}

      <BookingSummary summary={booking} />

      <section className="panel form-stack" aria-label="Payment and history">
        <h2>Payment and history</h2>
        {/* Person 7's PaymentStatus mounts here. */}
        <div data-slot="payment-status" data-booking-type="flight" data-booking-id={booking.id}>
          <PaymentStatus
            status={
              booking.status === "Confirmed"
                ? "Confirmed"
                : booking.status === "Pending Payment"
                ? "Pending"
                : booking.status === "Cancelled"
                ? "Cancelled"
                : booking.status === "Expired"
                ? "Expired"
                : "Unknown"
            }
          />
        </div>
        <dl className="form-stack">
          {timeline.map(([label, value]) => (
            <div key={label} className="field-actions">
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
      </section>
    </div>
  );
}
