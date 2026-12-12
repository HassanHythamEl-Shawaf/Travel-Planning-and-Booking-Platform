"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { LoadingState } from "@/components/ui/states";
import { apiRequest } from "@/lib/api/client";
import { checkoutHref, MY_FLIGHT_BOOKINGS } from "@/lib/flight-bookings/routes";
import type { FlightBookingDetails } from "@/lib/flight-bookings/types";

export const POLL_INTERVAL_MS = 3_000;
export const POLL_LIMIT_MS = 60_000;

/**
 * Shown when the user reaches the confirmation page before the backend has
 * confirmed the payment (the Stripe webhook decides, PAY-01). Checks the
 * booking every few seconds and re-renders the page once it changes.
 */
export function PaymentConfirmationWaiter({ bookingId }: { bookingId: string }) {
  const router = useRouter();
  const [slow, setSlow] = useState(false);

  useEffect(() => {
    const started = Date.now();
    let stopped = false;
    const timer = setInterval(async () => {
      if (Date.now() - started > POLL_LIMIT_MS) {
        clearInterval(timer);
        setSlow(true);
        return;
      }
      try {
        const booking = await apiRequest<FlightBookingDetails>(`/flight-bookings/${bookingId}`);
        if (!stopped && booking.status !== "Pending Payment") {
          clearInterval(timer);
          router.refresh();
        }
      } catch {
        // A failed check is retried on the next tick.
      }
    }, POLL_INTERVAL_MS);
    return () => {
      stopped = true;
      clearInterval(timer);
    };
  }, [bookingId, router]);

  if (slow) {
    return (
      <section className="state-card" role="status">
        <h2>Your payment is still being confirmed</h2>
        <p>
          This is taking longer than usual. If you completed the payment, the booking will appear as
          Confirmed in your bookings shortly. You can also return to checkout while the hold is valid.
        </p>
        <div className="field-actions">
          <Link className="button button-primary" href={MY_FLIGHT_BOOKINGS}>
            Go to my bookings
          </Link>
          <Link className="button button-secondary" href={checkoutHref(bookingId)}>
            Continue to payment
          </Link>
        </div>
      </section>
    );
  }

  return (
    <div className="form-stack">
      <LoadingState label="Confirming your payment with the airline" />
      <p className="field-hint">
        Not paid yet? <Link className="text-link" href={checkoutHref(bookingId)}>Continue to payment</Link>
      </p>
    </div>
  );
}
