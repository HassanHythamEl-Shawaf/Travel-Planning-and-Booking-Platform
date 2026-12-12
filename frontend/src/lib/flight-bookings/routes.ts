/**
 * Routes shared with other owners (Milestone 2 hand-off contracts).
 * - Checkout (Person 7): /checkout/[type]/[bookingId]
 * - After payment, checkout sends the user to confirmationHref (Person 4).
 */
export const MY_FLIGHT_BOOKINGS = "/dashboard/flight-bookings";

export function checkoutHref(bookingId: string): string {
  return `/checkout/flight/${encodeURIComponent(bookingId)}`;
}

export function bookingDetailsHref(bookingId: string): string {
  return `${MY_FLIGHT_BOOKINGS}/${encodeURIComponent(bookingId)}`;
}

export function confirmationHref(bookingId: string): string {
  return `${bookingDetailsHref(bookingId)}/confirmation`;
}

/** Backend e-ticket download (FLT-23), relative to the API base URL. */
export function eTicketPath(bookingId: string): string {
  return `/flight-bookings/${encodeURIComponent(bookingId)}/e-ticket`;
}

/** FLT-29: airline moderator pages (inside Person 3's dashboard). */
export const MODERATOR_FLIGHTS = "/moderator#flights";

export function moderatorFlightBookingsHref(flightId: string): string {
  return `/moderator/flights/${encodeURIComponent(flightId)}/bookings`;
}

export function passengerExportPath(flightId: string): string {
  return `/flights/${encodeURIComponent(flightId)}/passengers/export`;
}
