import { CancelFlightBooking } from "@/components/flight-bookings/cancel-flight-booking";

/**
 * Where cancellation mounts on the flight booking details page (FLT-26).
 * TODO(Person 7): render the shared CancelBookingDialog here instead, e.g.
 * <CancelBookingDialog type="flight" bookingId={bookingId} />, once merged.
 */
export function CancelBookingSlot({ bookingId }: { bookingId: string }) {
  return (
    <div data-slot="cancel-booking" data-booking-type="flight" data-booking-id={bookingId}>
      <CancelFlightBooking bookingId={bookingId} />
    </div>
  );
}
