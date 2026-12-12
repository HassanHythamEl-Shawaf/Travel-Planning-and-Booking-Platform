"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import type { KeyboardEvent } from "react";

import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast-provider";
import { apiRequest, isApiError } from "@/lib/api/client";
import { formatMoney } from "@/lib/flight-bookings/money";
import type { FlightCancellationResult, FlightRefundPreview } from "@/lib/flight-bookings/types";

type State =
  | { kind: "closed" }
  | { kind: "loading" }
  | { kind: "ready"; preview: FlightRefundPreview; notice?: string }
  | { kind: "blocked"; message: string };

function errorMessage(error: unknown): string {
  return isApiError(error) ? error.message : "We couldn't reach the booking service. Please try again.";
}

/**
 * FLT-26: cancel a Confirmed flight booking after seeing the refund.
 * The refund comes from the backend's preview (airline tiers on the full
 * total, outbound departure), and the cancel sends the amount the user saw
 * so a refund that changed meanwhile is refused instead of applied.
 *
 * Stand-in until Person 7's shared CancelBookingDialog is merged; it is
 * mounted through CancelBookingSlot, so swapping it is one line there.
 */
export function CancelFlightBooking({ bookingId }: { bookingId: string }) {
  const router = useRouter();
  const { showToast } = useToast();
  const triggerRef = useRef<HTMLSpanElement>(null);
  const [state, setState] = useState<State>({ kind: "closed" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function loadPreview(notice?: string) {
    setState({ kind: "loading" });
    try {
      const preview = await apiRequest<FlightRefundPreview>(`/flight-bookings/${bookingId}/refund-preview`);
      setState({ kind: "ready", preview, notice });
    } catch (err) {
      setState({ kind: "blocked", message: errorMessage(err) });
    }
  }

  function open() {
    setError("");
    void loadPreview();
  }

  function close() {
    if (busy) return;
    setState({ kind: "closed" });
    setError("");
    triggerRef.current?.querySelector("button")?.focus();
  }

  async function confirm() {
    if (state.kind !== "ready" || busy) return;
    setBusy(true);
    setError("");
    try {
      const result = await apiRequest<FlightCancellationResult>(`/flight-bookings/${bookingId}/cancel`, {
        method: "POST",
        body: JSON.stringify({ confirm: true, expectedRefundAmount: state.preview.refundAmount }),
      });
      const { refundAmount, currency } = result.refund;
      setBusy(false);
      setState({ kind: "closed" });
      showToast(
        refundAmount > 0
          ? `Booking cancelled. A refund of ${formatMoney(refundAmount, currency)} is on its way.`
          : "Booking cancelled. No refund applies under the airline's policy.",
      );
      router.refresh();
    } catch (err) {
      setBusy(false);
      if (isApiError(err) && err.status === 409 && /refund is now/i.test(err.message)) {
        // The refund changed since it was shown (e.g. a policy tier passed): show the new one.
        await loadPreview(`${err.message.split(";")[0]}. Please review the new amount before cancelling.`);
      } else {
        setError(errorMessage(err));
      }
    }
  }

  function onKeyDown(event: KeyboardEvent<HTMLElement>) {
    if (event.key === "Escape") close();
  }

  return (
    <>
      <span ref={triggerRef}>
        <Button variant="danger" onClick={open}>
          Cancel booking
        </Button>
      </span>
      {state.kind !== "closed" ? (
        <div className="dialog-backdrop">
          <section
            className="confirm-dialog"
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="cancel-booking-title"
            aria-describedby="cancel-booking-message"
            onKeyDown={onKeyDown}
          >
            <span className="dialog-icon" aria-hidden="true">
              !
            </span>
            <h2 id="cancel-booking-title">Cancel this booking?</h2>

            {state.kind === "loading" ? (
              <p id="cancel-booking-message" role="status">
                Checking your refund…
              </p>
            ) : null}

            {state.kind === "blocked" ? (
              <p id="cancel-booking-message" className="form-alert" role="alert">
                {state.message}
              </p>
            ) : null}

            {state.kind === "ready" ? (
              <div id="cancel-booking-message" className="form-stack">
                {state.notice ? (
                  <p className="form-alert" role="alert">
                    {state.notice}
                  </p>
                ) : null}
                <p>
                  {state.preview.refundAmount > 0 ? (
                    <>
                      You will get back <strong>{formatMoney(state.preview.refundAmount, state.preview.currency)}</strong>{" "}
                      ({state.preview.refundPercentage}% of {formatMoney(state.preview.totalPrice, state.preview.currency)}).
                    </>
                  ) : (
                    <>
                      No refund applies: the airline&apos;s policy gives 0% when cancelling{" "}
                      {state.preview.daysBeforeDeparture} day(s) before departure.
                    </>
                  )}
                </p>
                <p className="field-hint">
                  Based on the airline&apos;s cancellation policy, {state.preview.daysBeforeDeparture} day(s) before the
                  outbound departure. Every flight and passenger on this booking is cancelled, and this can&apos;t be
                  undone.
                </p>
              </div>
            ) : null}

            {error ? (
              <p className="field-error" role="alert">
                {error}
              </p>
            ) : null}

            <div className="dialog-actions">
              <Button variant="secondary" onClick={close} disabled={busy} autoFocus>
                Keep booking
              </Button>
              {state.kind === "ready" ? (
                <Button variant="danger" onClick={confirm} disabled={busy}>
                  {busy ? "Cancelling…" : "Cancel booking"}
                </Button>
              ) : null}
            </div>
          </section>
        </div>
      ) : null}
    </>
  );
}
