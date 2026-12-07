"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { LoadingState } from "@/components/ui/states";
import type { BookingStatus } from "@/components/ui/status-badge";
import { apiRequest } from "@/lib/api/client";
import { formatDateTimeUtc } from "@/lib/hotel-bookings/view";

const POLL_MS = 3000;
/** About two minutes of checking before suggesting the reservations page. */
const MAX_POLLS = 40;

/**
 * HTL-17: payment is confirmed only by the Stripe webhook, so a reservation can
 * still be Pending Payment when the traveller arrives. Checks it every few
 * seconds and re-renders the page (server side) once its status has changed.
 */
export function HotelPaymentWaiter({
  bookingId,
  holdExpiresAt,
  payHref,
  reservationsHref,
}: {
  bookingId: string;
  holdExpiresAt: string | null;
  /** Checkout, while the hold is still running. */
  payHref: string | null;
  reservationsHref: string;
}) {
  const router = useRouter();
  const [gaveUp, setGaveUp] = useState(false);

  useEffect(() => {
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let polls = 0;

    async function poll() {
      polls += 1;
      // The page shows a lapsed hold as Expired.
      if (holdExpiresAt && Date.now() >= Date.parse(holdExpiresAt)) {
        router.refresh();
        return;
      }
      try {
        const booking = await apiRequest<{ status: BookingStatus }>(`/hotel-bookings/${bookingId}`);
        if (cancelled) return;
        if (booking.status !== "Pending Payment") {
          router.refresh();
          return;
        }
      } catch {
        // A failed check is retried on the next round.
        if (cancelled) return;
      }
      if (polls >= MAX_POLLS) {
        setGaveUp(true);
        return;
      }
      timer = setTimeout(poll, POLL_MS);
    }

    void poll();
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [bookingId, holdExpiresAt, router]);

  return (
    <section className="panel form-stack" aria-live="polite">
      {gaveUp ? (
        <>
          <h2>Still waiting for the payment</h2>
          <p>
            We haven’t received the payment confirmation yet. If you paid, the reservation will
            show as Confirmed in your reservations once it arrives.
          </p>
        </>
      ) : (
        <>
          <LoadingState label="Confirming your payment" />
          <p>This usually takes a few seconds. The page updates by itself.</p>
        </>
      )}
      <div className="field-actions">
        {payHref && holdExpiresAt ? (
          <Link className="button button-secondary" href={payHref}>
            Haven’t paid yet? Pay before {formatDateTimeUtc(holdExpiresAt)}
          </Link>
        ) : null}
        <Link className="text-link" href={reservationsHref}>
          My hotel reservations
        </Link>
      </div>
    </section>
  );
}
