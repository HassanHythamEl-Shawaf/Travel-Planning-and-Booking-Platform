import { CancelBookingDialog } from "@/components/payments/cancel-booking-dialog";

/** Where cancellation mounts on the flight booking details page (FLT-26). */
export function CancelBookingSlot({ bookingId }: { bookingId: string }) {
  return (
    <div data-slot="cancel-booking" data-booking-type="flight" data-booking-id={bookingId}>
      <CancelBookingDialog type="flight" bookingId={bookingId} />
    </div>
  );
}
