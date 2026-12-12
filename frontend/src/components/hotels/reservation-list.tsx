import Link from "next/link";

import { DataTable, type TableColumn } from "@/components/ui/data-table";
import { StatusBadge } from "@/components/ui/status-badge";
import type { HotelBookingSummary } from "@/lib/hotel-bookings/types";
import {
  checkoutHref,
  effectiveStatus,
  formatDateTimeUtc,
  formatMoney,
  guestsLabel,
  holdIsActive,
  nightsLabel,
  reservationHref,
  roomsLabel,
  stayLabel,
} from "@/lib/hotel-bookings/view";

import styles from "./reservation-list.module.css";

/** HTL-20 list: reference, hotel, rooms, dates, guests, total and status. */
export function ReservationList({
  bookings,
  now,
}: {
  bookings: HotelBookingSummary[];
  now: Date;
}) {
  const columns: TableColumn<HotelBookingSummary>[] = [
    {
      key: "reference",
      heading: "Reference",
      render: (booking) => (
        <Link className="text-link" href={reservationHref(booking.id)}>
          {booking.bookingReference ?? "View details"}
        </Link>
      ),
    },
    { key: "hotel", heading: "Hotel", render: (booking) => booking.hotelName },
    { key: "rooms", heading: "Rooms", render: (booking) => roomsLabel(booking.rooms) },
    {
      key: "dates",
      heading: "Dates",
      render: (booking) => (
        <>
          {stayLabel(booking)}
          <br />
          <span className={styles.hint}>{nightsLabel(booking.nights)}</span>
        </>
      ),
    },
    { key: "guests", heading: "Guests", render: (booking) => guestsLabel(booking.guests) },
    {
      key: "total",
      heading: "Total",
      render: (booking) => formatMoney(booking.totalPrice, booking.currency),
    },
    {
      key: "status",
      heading: "Status",
      render: (booking) => (
        <div className={styles.statusCell}>
          <StatusBadge status={effectiveStatus(booking, now)} />
          {holdIsActive(booking, now) && booking.holdExpiresAt ? (
            <>
              <Link className="text-link" href={checkoutHref(booking.id)}>
                Continue to payment
              </Link>
              <span className={styles.hint}>
                Pay by {formatDateTimeUtc(booking.holdExpiresAt)}
              </span>
            </>
          ) : null}
        </div>
      ),
    },
  ];

  return <DataTable columns={columns} rows={bookings} rowKey={(booking) => booking.id} />;
}
