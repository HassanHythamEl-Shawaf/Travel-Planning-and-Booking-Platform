import Link from "next/link";
import { notFound } from "next/navigation";

import { EmptyState } from "@/components/ui/states";
import { StatusBadge } from "@/components/ui/status-badge";
import { serverApiRequest } from "@/lib/api/server";
import type { HotelBookingDetails } from "@/lib/hotel-bookings/types";
import { HotelPaymentConfirmationWaiter } from "@/components/hotels/payment-confirmation-waiter";

export default async function HotelConfirmationPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[a-f\d]{24}$/i.test(id)) notFound();
  const booking = await serverApiRequest<HotelBookingDetails>(`/hotel-bookings/${id}`);
  if (booking.status === "Pending Payment") {
    return <div className="form-stack"><header className="page-heading"><div><p className="eyebrow-small">Hotel booking</p><h1>Almost there</h1></div></header><HotelPaymentConfirmationWaiter bookingId={id} /></div>;
  }
  if (booking.status === "Expired" || booking.status === "Cancelled") {
    return <EmptyState title={booking.status === "Expired" ? "This reservation expired" : "This reservation was cancelled"} message="The hold may have ended or the reservation is no longer active." action={<Link className="button button-primary" href="/hotels">Search hotels</Link>} />;
  }
  return <main className="form-stack"><header className="page-heading"><div><p className="eyebrow-small">Booking confirmed</p><h1>You’re all set.</h1></div></header><section className="panel form-stack"><p className="eyebrow-small">Booking reference</p><p className="form-title">{booking.bookingReference}</p><StatusBadge status={booking.status} /><div className="field-actions"><Link className="button button-secondary" href={`/dashboard/hotel-reservations/${id}`}>View reservation</Link></div></section></main>;
}
