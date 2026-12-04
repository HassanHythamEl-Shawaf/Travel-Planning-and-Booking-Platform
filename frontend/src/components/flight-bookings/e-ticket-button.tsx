"use client";

import { DownloadButton } from "@/components/flight-bookings/download-button";
import { eTicketPath } from "@/lib/flight-bookings/routes";

/**
 * FLT-23: downloads the e-ticket PDF. Only rendered for Confirmed (or
 * Completed) bookings; the backend refuses any other status anyway.
 */
export function ETicketButton({
  bookingId,
  bookingReference,
  variant = "primary",
}: {
  bookingId: string;
  bookingReference: string;
  variant?: "primary" | "secondary";
}) {
  return (
    <DownloadButton
      path={eTicketPath(bookingId)}
      fileName={`e-ticket-${bookingReference}.pdf`}
      label="Download e-ticket (PDF)"
      busyLabel="Preparing e-ticket…"
      variant={variant}
    />
  );
}
