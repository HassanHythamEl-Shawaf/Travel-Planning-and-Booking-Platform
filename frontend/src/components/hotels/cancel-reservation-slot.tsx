import { CancelHotelReservation } from "@/components/hotels/cancel-hotel-reservation";

/**
 * Where cancellation mounts on the hotel reservation details page (HTL-21).
 * TODO(Person 7): render the shared CancelBookingDialog here instead, e.g.
 * <CancelBookingDialog type="hotel" bookingId={bookingId} />, once merged.
 */
export function CancelReservationSlot({ bookingId }: { bookingId: string }) {
  return (
    <div data-slot="cancel-booking" data-booking-type="hotel" data-booking-id={bookingId}>
      <CancelHotelReservation bookingId={bookingId} />
    </div>
  );
}
