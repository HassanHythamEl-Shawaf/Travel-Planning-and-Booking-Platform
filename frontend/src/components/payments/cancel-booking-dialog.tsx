"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";

import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast-provider";
import { apiRequest, isApiError } from "@/lib/api/client";
import { formatPlatformCurrency } from "@/lib/currency";

export function CancelBookingDialog({ type, bookingId }: { type: "flight" | "hotel"; bookingId: string }) {
  const router = useRouter();
  const { showToast } = useToast();
  const triggerRef = useRef<HTMLSpanElement>(null);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState<{ refundAmount: number; refundPercentage: number; currency: string; totalPrice: number }>();
  const [error, setError] = useState("");

  async function showPreview() {
    setOpen(true); setError(""); setBusy(true);
    try {
      const path = type === "flight" ? `/flight-bookings/${bookingId}/refund-preview` : `/hotel-bookings/${bookingId}/refund-preview`;
      const value = await apiRequest<{ refundAmount: number; refundPercentage: number; currency: string; totalPrice: number }>(path);
      setPreview(value);
    } catch (err) { setError(isApiError(err) ? err.message : "We couldn't load the refund amount."); }
    finally { setBusy(false); }
  }

  async function confirm() {
    if (!preview) return;
    setBusy(true); setError("");
    try {
      const path = type === "flight" ? `/flight-bookings/${bookingId}/cancel` : `/hotel-bookings/${bookingId}/cancel`;
      const body = type === "flight" ? { confirm: true, expectedRefundAmount: preview.refundAmount } : { confirm: true, expectedRefundAmount: preview.refundAmount };
      await apiRequest(path, { method: "POST", body: JSON.stringify(body) });
      setOpen(false);
      showToast(preview.refundAmount > 0 ? `Booking cancelled. Refund: ${formatPlatformCurrency(preview.refundAmount, preview.currency)}.` : "Booking cancelled. No refund applies.");
      router.refresh();
    } catch (err) {
      setError(isApiError(err) ? err.message : "We couldn't cancel the booking.");
      if (isApiError(err) && err.status === 409) await showPreview();
    } finally { setBusy(false); }
  }

  return (
    <>
      <span ref={triggerRef}><Button variant="danger" onClick={() => void showPreview()}>Cancel booking</Button></span>
      {open ? <div className="dialog-backdrop"><section className="confirm-dialog" role="alertdialog" aria-modal="true">
        <span className="dialog-icon" aria-hidden="true">!</span>
        <h2>Cancel this {type} booking?</h2>
        {busy ? <p role="status">Checking the refund…</p> : preview ? <div className="form-stack"><p>{preview.refundAmount > 0 ? <>You will receive <strong>{formatPlatformCurrency(preview.refundAmount, preview.currency)}</strong> ({preview.refundPercentage}% of {formatPlatformCurrency(preview.totalPrice, preview.currency)}).</> : "No refund applies under the provider's policy."}</p><p className="field-hint">This action cancels the whole booking and cannot be undone.</p></div> : null}
        {error ? <p className="field-error" role="alert">{error}</p> : null}
        <div className="dialog-actions"><Button variant="secondary" disabled={busy} onClick={() => { setOpen(false); triggerRef.current?.querySelector("button")?.focus(); }}>Keep booking</Button>{preview ? <Button variant="danger" disabled={busy} onClick={() => void confirm()}>{busy ? "Cancelling…" : "Confirm cancellation"}</Button> : null}</div>
      </section></div> : null}
    </>
  );
}
