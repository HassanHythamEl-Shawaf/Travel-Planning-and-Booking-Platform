import { notFound } from "next/navigation";

import { ReservationDetails } from "@/components/hotels/reservation-details";
import { getHotelBooking } from "@/lib/hotel-bookings/api";
import { isObjectId } from "@/lib/hotel-bookings/view";

export const metadata = {
  title: "Hotel reservation | Wayfarer",
  robots: { index: false },
};

export default async function ReservationDetailsPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  if (!isObjectId(id)) notFound();

  // Someone else's booking or an unknown id is a 404, which serverApiRequest turns into notFound().
  const booking = await getHotelBooking(id);
  const now = new Date();

  return (
    <div className="form-stack">
      {/* Slots for Abozaid's PaymentStatus, RefundStatus and the cancel dialog (item 2). */}
      <ReservationDetails booking={booking} now={now} />
    </div>
  );
}
