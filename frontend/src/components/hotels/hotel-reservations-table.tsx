import { DataTable, type TableColumn } from "@/components/ui/data-table";
import { StatusBadge } from "@/components/ui/status-badge";
import type { HotelReservationRow } from "@/lib/hotel-bookings/types";
import {
  effectiveStatus,
  formatMoney,
  guestsLabel,
  nightsLabel,
  roomsLabel,
  stayLabel,
} from "@/lib/hotel-bookings/view";

import styles from "./reservation-list.module.css";

/** HTL-22: the hotel's reservations with guest, dates and status. */
export function HotelReservationsTable({
  rows,
  now,
}: {
  rows: HotelReservationRow[];
  now: Date;
}) {
  const columns: TableColumn<HotelReservationRow>[] = [
    { key: "reference", heading: "Reference", render: (row) => row.bookingReference ?? "—" },
    {
      key: "guest",
      heading: "Guest",
      render: (row) => (
        <>
          {row.guestName ?? "—"}
          <br />
          <span className={styles.hint}>{guestsLabel(row.guests)}</span>
        </>
      ),
    },
    {
      key: "dates",
      heading: "Dates",
      render: (row) => (
        <>
          {stayLabel(row)}
          <br />
          <span className={styles.hint}>{nightsLabel(row.nights)}</span>
        </>
      ),
    },
    { key: "rooms", heading: "Rooms", render: (row) => roomsLabel(row.rooms) },
    { key: "total", heading: "Total", render: (row) => formatMoney(row.totalPrice, row.currency) },
    {
      key: "status",
      heading: "Status",
      render: (row) => <StatusBadge status={effectiveStatus(row, now)} />,
    },
  ];

  return <DataTable columns={columns} rows={rows} rowKey={(row) => row.id} />;
}
