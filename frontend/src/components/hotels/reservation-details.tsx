import Link from "next/link";
import type { ReactNode } from "react";

import { DataTable, type TableColumn } from "@/components/ui/data-table";
import { StatusBadge } from "@/components/ui/status-badge";
import type { HotelBookingDetails, HotelBookingRoom } from "@/lib/hotel-bookings/types";
import {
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

import styles from "./reservation-details.module.css";

interface ReservationDetailsProps {
  booking: HotelBookingDetails;
  now: Date;
  /** Abozaid's PaymentStatus, once it exists. */
  paymentStatus?: ReactNode;
  /** Abozaid's RefundStatus, once it exists. */
  refundStatus?: ReactNode;
  /** The cancel button and dialog (item 2). Shown only when the booking is cancellable. */
  cancelAction?: ReactNode;
}

/** HTL-20 details page body. */
export function ReservationDetails({
  booking,
  now,
  paymentStatus,
  refundStatus,
  cancelAction,
}: ReservationDetailsProps) {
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
          <div className={styles.headline}>
            <h1>{booking.hotelName}</h1>
            <StatusBadge status={status} />
          </div>
          <p>
            {booking.bookingReference ? (
              <>
                Reference <strong>{booking.bookingReference}</strong>
              </>
            ) : (
              "You’ll get a booking reference once payment is confirmed."
            )}
          </p>
        </div>
      </header>

      {holdIsActive(booking, now) && booking.holdExpiresAt ? (
        <section className="panel form-stack" aria-labelledby="payment-due">
          <h2 className="card-title" id="payment-due">Payment due</h2>
          <p>
            Your rooms are held until <strong>{formatDateTimeUtc(booking.holdExpiresAt)}</strong>.
            Pay before then to confirm the reservation.
          </p>
          <div>
            <Link className="button button-primary" href={checkoutHref(booking.id)}>
              Continue to payment
            </Link>
          </div>
        </section>
      ) : null}

      {status === "Expired" ? (
        <section className="panel form-stack" aria-labelledby="hold-expired">
          <h2 className="card-title" id="hold-expired">Hold expired</h2>
          <p>
            Payment wasn’t completed within the 10-minute hold, so the rooms were released. To stay
            here, make a new booking.
          </p>
        </section>
      ) : null}

      <section className="panel form-stack" aria-labelledby="stay">
        <h2 className="card-title" id="stay">Stay</h2>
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
        <h2 className="card-title" id="rooms">Rooms</h2>
        <DataTable columns={roomColumns} rows={booking.rooms} rowKey={(room) => room.roomId} />
        <p className={styles.total}>Total {money(booking.totalPrice)}</p>
      </section>

      {paymentStatus ? (
        <section className="panel form-stack" aria-labelledby="payment">
          <h2 className="card-title" id="payment">Payment</h2>
          {paymentStatus}
        </section>
      ) : null}

      {status === "Pending Payment" || status === "Confirmed" ? (
        <section className="panel form-stack" aria-labelledby="cancellation">
          <h2 className="card-title" id="cancellation">Cancellation terms</h2>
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
          {booking.cancellable ? cancelAction : null}
        </section>
      ) : null}

      {status === "Cancelled" ? (
        <section className="panel form-stack" aria-labelledby="refund">
          <h2 className="card-title" id="refund">Cancellation and refund</h2>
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
          {refundStatus}
        </section>
      ) : null}
    </>
  );
}
