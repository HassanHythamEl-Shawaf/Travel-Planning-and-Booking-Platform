import { CancelBookingDialog } from "@/components/payments/cancel-booking-dialog";

/** Where cancellation mounts on the hotel reservation details page (HTL-21). */
export function CancelReservationSlot({ bookingId }: { bookingId: string }) {
  return (
    <div data-slot="cancel-booking" data-booking-type="hotel" data-booking-id={bookingId}>
      <CancelBookingDialog type="hotel" bookingId={bookingId} />
    </div>
  );
}
