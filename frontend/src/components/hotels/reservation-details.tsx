import Link from "next/link";

import { CancelReservationSlot } from "@/components/hotels/cancel-reservation-slot";
import { StayReview } from "@/components/hotels/stay-review";
import { DataTable, type TableColumn } from "@/components/ui/data-table";
import { StatusBadge } from "@/components/ui/status-badge";
import { stayEnded } from "@/lib/hotel-bookings/reviews";
import type { HotelBookingDetails, HotelBookingRoom } from "@/lib/hotel-bookings/types";
import {
  HOTEL_SEARCH_PATH,
  RESERVATIONS_PATH,
  checkoutHref,
  effectiveStatus,
  formatDate,
  formatDateTimeUtc,
  formatMoney,
  guestsLabel,
  holdIsActive,
  nightsLabel,
  refundTerms,
  roomGuestsLabel,
} from "@/lib/hotel-bookings/view";
import { PaymentStatus, RefundStatus } from "@/components/payments/payment-status";

import styles from "./reservation-details.module.css";

/** HTL-20 details page body; HTL-21 cancellation mounts through CancelReservationSlot. */
export function ReservationDetails({
  booking,
  now,
}: {
  booking: HotelBookingDetails;
  now: Date;
}) {
  const status = effectiveStatus(booking, now);
  const policy = booking.cancellationPolicy;
  const money = (amount: number) => formatMoney(amount, booking.currency);

  const roomColumns: TableColumn<HotelBookingRoom>[] = [
    { key: "room", heading: "Room", render: (room) => room.roomName },
    { key: "guests", heading: "Guests", render: (room) => roomGuestsLabel(room) },
    { key: "price", heading: "Price per night", render: (room) => money(room.pricePerNight) },
    { key: "nights", heading: "Nights", render: () => booking.nights },
    { key: "subtotal", heading: "Subtotal", render: (room) => money(room.subtotal) },
  ];

  return (
    <>
      <Link className="text-link" href={RESERVATIONS_PATH}>
        Back to my hotel reservations
      </Link>

      <header className="page-heading">
        <div>
          <p className="eyebrow-small">Hotel reservation · {booking.hotelName}</p>
          <h1>{booking.bookingReference ?? "Awaiting payment"}</h1>
          <p>
            <StatusBadge status={status} />
          </p>
        </div>
      </header>

      {holdIsActive(booking, now) && booking.holdExpiresAt ? (
        <section className="panel form-stack" aria-labelledby="payment-due">
          <h2 id="payment-due">Complete your payment</h2>
          <p>
            Your rooms are held until <strong>{formatDateTimeUtc(booking.holdExpiresAt)}</strong>.
            After that the reservation expires and the rooms are released.
          </p>
          <div className="field-actions">
            <Link className="button button-primary" href={checkoutHref(booking.id)}>
              Continue to payment
            </Link>
          </div>
        </section>
      ) : null}

      {status === "Expired" ? (
        <section className="panel form-stack" aria-labelledby="hold-expired">
          <h2 id="hold-expired">This reservation expired</h2>
          <p>
            The hold ended before the payment was confirmed, so the rooms were released. You were
            not charged.
          </p>
          <div className="field-actions">
            <Link className="button button-secondary" href={HOTEL_SEARCH_PATH}>
              Search hotels
            </Link>
          </div>
        </section>
      ) : null}

      <section className="panel form-stack" aria-labelledby="stay">
        <h2 id="stay">Stay</h2>
        <dl className={styles.facts}>
          <dt>Check-in</dt>
          <dd>
            {formatDate(booking.checkIn)}
            {policy ? ` from ${policy.checkInTime}` : ""}
          </dd>
          <dt>Check-out</dt>
          <dd>{formatDate(booking.checkOut)}</dd>
          <dt>Length</dt>
          <dd>{nightsLabel(booking.nights)}</dd>
          <dt>Guests</dt>
          <dd>{guestsLabel(booking.guests)}</dd>
          <dt>Total</dt>
          <dd>{money(booking.totalPrice)}</dd>
          <dt>Booked</dt>
          <dd>{formatDateTimeUtc(booking.createdAt)}</dd>
          {booking.confirmedAt ? (
            <>
              <dt>Confirmed</dt>
              <dd>{formatDateTimeUtc(booking.confirmedAt)}</dd>
            </>
          ) : null}
          {booking.completedAt ? (
            <>
              <dt>Completed</dt>
              <dd>{formatDateTimeUtc(booking.completedAt)}</dd>
            </>
          ) : null}
        </dl>
      </section>

      <section className="panel form-stack" aria-labelledby="rooms">
        <h2 id="rooms">Rooms</h2>
        <DataTable columns={roomColumns} rows={booking.rooms} rowKey={(room) => room.roomId} />
        <p className={styles.total}>Total {money(booking.totalPrice)}</p>
      </section>

      {/* Person 7's PaymentStatus mounts here (same marker as the flight booking page). */}
      <div data-slot="payment-status" data-booking-type="hotel" data-booking-id={booking.id}>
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

      {status === "Pending Payment" || status === "Confirmed" ? (
        <section className="panel form-stack" aria-labelledby="cancellation">
          <h2 id="cancellation">Cancellation terms</h2>
          {policy?.description ? <p>{policy.description}</p> : null}
          <ul className={styles.terms}>
            {refundTerms(policy).map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
          <p>
            Refunds are a share of the full total. The whole reservation is cancelled; single rooms
            can’t be. Cancellation closes on the check-in date ({formatDate(booking.checkIn)}).
          </p>
          {status === "Confirmed" && !booking.cancellable ? (
            <p>This reservation can no longer be cancelled because the check-in date has arrived.</p>
          ) : null}
          {booking.cancellable ? (
            <div className="field-actions">
              <CancelReservationSlot bookingId={booking.id} />
            </div>
          ) : null}
        </section>
      ) : null}

      {stayEnded({ status, checkOut: booking.checkOut }, now) ? (
        <section className="panel form-stack" aria-labelledby="your-review">
          <h2 id="your-review">Your review</h2>
          <p className="field-hint">
            One rating per reservation, however many rooms it has. Other guests see your name, rating
            and comment on the hotel’s page.
          </p>
          <StayReview bookingId={booking.id} initialReview={booking.review ?? null} />
        </section>
      ) : null}

      {status === "Cancelled" ? (
        <section className="panel form-stack" aria-labelledby="refund">
          <h2 id="refund">Cancellation and refund</h2>
          <dl className={styles.facts}>
            {booking.cancelledAt ? (
              <>
                <dt>Cancelled</dt>
                <dd>{formatDateTimeUtc(booking.cancelledAt)}</dd>
              </>
            ) : null}
            <dt>Refund</dt>
            <dd>
              {booking.refundAmount
                ? `${money(booking.refundAmount)} (${booking.refundPercentage ?? 0}% of the total)`
                : "No refund under the hotel’s terms."}
            </dd>
          </dl>
          {/* Person 7's RefundStatus (Pending, Refunded, Failed) mounts here. */}
          <div data-slot="refund-status" data-booking-type="hotel" data-booking-id={booking.id}>
            <RefundStatus refundId={booking.refundId} />
          </div>
        </section>
      ) : null}
    </>
  );
}
