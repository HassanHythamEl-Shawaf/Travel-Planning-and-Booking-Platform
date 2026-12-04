/**
 * Routes shared with other owners (Milestone 2 "Checkout hand-off" contract).
 * Person 7's checkout page lives at /checkout/[type]/[bookingId].
 */
export function checkoutHref(bookingId: string): string {
  return `/checkout/flight/${encodeURIComponent(bookingId)}`;
}
