"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import type { KeyboardEvent } from "react";

import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast-provider";
import { apiRequest, isApiError } from "@/lib/api/client";
import type {
  HotelCancellationResult,
  HotelRefundPreview,
} from "@/lib/hotel-bookings/types";
import { formatDate, formatMoney } from "@/lib/hotel-bookings/view";

type State =
  | { kind: "closed" }
  | { kind: "loading" }
  | { kind: "ready"; preview: HotelRefundPreview; notice?: string }
  | { kind: "blocked"; message: string };

function errorMessage(error: unknown): string {
  return isApiError(error)
    ? error.message
    : "We couldn't reach the booking service. Please try again.";
}

/**
 * HTL-21: cancel a whole Confirmed reservation after seeing the refund.
 * The refund comes from the backend's preview, and the cancel sends the amount
 * the user saw, so a refund that changed meanwhile is refused instead of applied.
 *
 * Stand-in until Person 7's shared CancelBookingDialog is merged; it is mounted
 * through CancelReservationSlot, so swapping it is one line there.
 */
export function CancelHotelReservation({ bookingId }: { bookingId: string }) {
  const router = useRouter();
  const { showToast } = useToast();
  const triggerRef = useRef<HTMLSpanElement>(null);
  const [state, setState] = useState<State>({ kind: "closed" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function loadPreview(
    noticeFor?: (preview: HotelRefundPreview) => string | undefined,
  ) {
    setState({ kind: "loading" });
    try {
      const preview = await apiRequest<HotelRefundPreview>(
        `/hotel-bookings/${bookingId}/refund-preview`,
      );
      setState({ kind: "ready", preview, notice: noticeFor?.(preview) });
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
    const shown = state.preview;
    setBusy(true);
    setError("");
    try {
      const result = await apiRequest<HotelCancellationResult>(
        `/hotel-bookings/${bookingId}/cancel`,
        {
          method: "POST",
          body: JSON.stringify({ confirm: true, expectedRefundAmount: shown.refundAmount }),
        },
      );
      setBusy(false);
      setState({ kind: "closed" });
      showToast(
        result.refundAmount > 0
          ? `Reservation cancelled. A refund of ${formatMoney(result.refundAmount, result.currency)} is on its way.`
          : "Reservation cancelled. No refund applies under the hotel's terms.",
      );
      router.refresh();
    } catch (err) {
      setBusy(false);
      if (isApiError(err) && err.status === 409) {
        // The refund may have changed (a tier passed), or the reservation is no
        // longer cancellable. A fresh preview tells which; it fails in the second case.
        await loadPreview((preview) =>
          preview.refundAmount !== shown.refundAmount
            ? `The refund changed to ${formatMoney(preview.refundAmount, preview.currency)} since it was shown. Please review it before cancelling.`
            : err.message,
        );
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
          Cancel reservation
        </Button>
      </span>
      {state.kind !== "closed" ? (
        <div className="dialog-backdrop">
          <section
            className="confirm-dialog"
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="cancel-reservation-title"
            aria-describedby="cancel-reservation-message"
            onKeyDown={onKeyDown}
          >
            <span className="dialog-icon" aria-hidden="true">
              !
            </span>
            <h2 id="cancel-reservation-title">Cancel this reservation?</h2>

            {state.kind === "loading" ? (
              <p id="cancel-reservation-message" role="status">
                Checking your refund…
              </p>
            ) : null}

            {state.kind === "blocked" ? (
              <p id="cancel-reservation-message" className="form-alert" role="alert">
                {state.message}
              </p>
            ) : null}

            {state.kind === "ready" ? (
              <div id="cancel-reservation-message" className="form-stack">
                {state.notice ? (
                  <p className="form-alert" role="alert">
                    {state.notice}
                  </p>
                ) : null}
                <p>
                  {state.preview.refundAmount > 0 ? (
                    <>
                      You will get back{" "}
                      <strong>{formatMoney(state.preview.refundAmount, state.preview.currency)}</strong>{" "}
                      ({state.preview.refundPercentage}% of{" "}
                      {formatMoney(state.preview.totalPrice, state.preview.currency)}).
                    </>
                  ) : (
                    <>No refund applies under the hotel&apos;s cancellation terms.</>
                  )}
                </p>
                <p className="field-hint">
                  Based on the hotel&apos;s cancellation terms for a check-in on{" "}
                  {formatDate(state.preview.checkIn)}. Every room on this reservation is
                  cancelled, and this can&apos;t be undone.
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
                Keep reservation
              </Button>
              {state.kind === "ready" ? (
                <Button variant="danger" onClick={confirm} disabled={busy}>
                  {busy ? "Cancelling…" : "Cancel reservation"}
                </Button>
              ) : null}
            </div>
          </section>
        </div>
      ) : null}
    </>
  );
}
