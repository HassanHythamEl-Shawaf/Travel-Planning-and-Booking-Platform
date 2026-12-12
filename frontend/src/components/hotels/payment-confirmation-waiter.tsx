"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { LoadingState } from "@/components/ui/states";
import { apiRequest } from "@/lib/api/client";
import type { HotelBookingDetails } from "@/lib/hotel-bookings/types";

export const HOTEL_POLL_INTERVAL_MS = 3_000;
export const HOTEL_POLL_LIMIT_MS = 60_000;

export function HotelPaymentConfirmationWaiter({ bookingId }: { bookingId: string }) {
  const router = useRouter();
  const [slow, setSlow] = useState(false);

  useEffect(() => {
    const started = Date.now();
    let stopped = false;
    const timer = window.setInterval(async () => {
      if (Date.now() - started > HOTEL_POLL_LIMIT_MS) {
        window.clearInterval(timer);
        setSlow(true);
        return;
      }
      try {
        const booking = await apiRequest<HotelBookingDetails>(`/hotel-bookings/${bookingId}`);
        if (!stopped && booking.status !== "Pending Payment") {
          window.clearInterval(timer);
          router.refresh();
        }
      } catch {
        // Retry on the next interval.
      }
    }, HOTEL_POLL_INTERVAL_MS);
    return () => { stopped = true; window.clearInterval(timer); };
  }, [bookingId, router]);

  if (slow) return <section className="state-card" role="status"><h2>Your payment is still being confirmed</h2><p>This is taking longer than usual. If you completed payment, refresh shortly.</p><div className="field-actions"><Link className="button button-primary" href={`/dashboard/hotel-reservations/${bookingId}`}>View reservation</Link><Link className="button button-secondary" href={`/checkout/hotel/${bookingId}`}>Continue to payment</Link></div></section>;
  return <LoadingState label="Confirming your reservation" />;
}
