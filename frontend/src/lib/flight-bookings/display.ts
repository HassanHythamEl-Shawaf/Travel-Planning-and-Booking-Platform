import type { FlightBookingGroup, FlightBookingStatus } from "@/lib/flight-bookings/types";

export const GROUPS: { value: FlightBookingGroup; label: string; empty: string }[] = [
  { value: "upcoming", label: "Upcoming", empty: "No upcoming flights. Bookings waiting for payment also appear here." },
  { value: "past", label: "Past", empty: "Trips you have taken will appear here." },
  { value: "cancelled", label: "Cancelled", empty: "Cancelled and expired bookings will appear here." },
];

export function parseGroup(value: unknown): FlightBookingGroup {
  return value === "past" || value === "cancelled" ? value : "upcoming";
}

/** "CAI → LHR" or "CAI ⇄ LHR" for a round trip. */
export function routeLabel(segments: { departureAirportCode: string; arrivalAirportCode: string }[]): string {
  const [outbound] = segments;
  if (!outbound) return "";
  return `${outbound.departureAirportCode} ${segments.length > 1 ? "⇄" : "→"} ${outbound.arrivalAirportCode}`;
}

/**
 * FLT-22: a Pending Payment booking can still be paid while its hold runs.
 * Afterwards it is effectively expired, even before the expiry job marks it.
 */
export function holdIsActive(
  booking: { status: FlightBookingStatus; holdExpiresAt: string | null },
  now = Date.now(),
): boolean {
  return (
    booking.status === "Pending Payment" &&
    booking.holdExpiresAt !== null &&
    Date.parse(booking.holdExpiresAt) > now
  );
}

/** The status to show: a lapsed hold reads as Expired straight away. */
export function displayStatus(
  booking: { status: FlightBookingStatus; holdExpiresAt: string | null },
  now = Date.now(),
): FlightBookingStatus {
  return booking.status === "Pending Payment" && !holdIsActive(booking, now) ? "Expired" : booking.status;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/**
 * GEN-06: shows an airport-local ISO time ("2026-12-18T10:30:00+02:00") as
 * "18 Dec 2026, 10:30" without converting it to the viewer's time zone.
 */
export function formatLocalIso(iso: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(iso);
  if (!match) return iso;
  const [, year, month, day, hour, minute] = match;
  return `${Number(day)} ${MONTHS[Number(month) - 1]} ${year}, ${hour}:${minute}`;
}

/** FLT-26: cancellation is only possible before the outbound departure. */
export function hasDeparted(segments: { departureAt: string }[], now = Date.now()): boolean {
  const first = segments[0];
  return first !== undefined && Date.parse(first.departureAt) <= now;
}
