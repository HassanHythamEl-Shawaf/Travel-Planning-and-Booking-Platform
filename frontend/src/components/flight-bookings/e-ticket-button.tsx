"use client";

import { useState } from "react";

import { Button } from "@/components/ui/button";
import { apiUrl } from "@/lib/api/config";
import { eTicketPath } from "@/lib/flight-bookings/routes";

/** Reads `filename="…"` from Content-Disposition, with a safe fallback. */
export function downloadName(disposition: string | null, reference: string): string {
  const match = disposition ? /filename="?([^";]+)"?/i.exec(disposition) : null;
  return match?.[1] ?? `e-ticket-${reference}.pdf`;
}

async function fetchTicket(bookingId: string): Promise<Response> {
  const request = () => fetch(apiUrl(eTicketPath(bookingId)), { credentials: "include", cache: "no-store" });
  let response = await request();
  if (response.status === 401) {
    // Same recovery as the shared API client: refresh the session once, then retry.
    const refreshed = await fetch(apiUrl("/auth/refresh"), { method: "POST", credentials: "include" });
    if (refreshed.ok) response = await request();
    else window.dispatchEvent(new Event("session-expired"));
  }
  return response;
}

/**
 * FLT-23: downloads the e-ticket PDF. Only rendered for Confirmed (or
 * Completed) bookings; the backend refuses any other status anyway.
 */
export function ETicketButton({
  bookingId,
  bookingReference,
  variant = "primary",
}: {
  bookingId: string;
  bookingReference: string;
  variant?: "primary" | "secondary";
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function download() {
    setBusy(true);
    setError("");
    try {
      const response = await fetchTicket(bookingId);
      if (!response.ok) {
        const body = (await response.json().catch(() => null)) as { message?: unknown } | null;
        setError(typeof body?.message === "string" ? body.message : "We couldn't prepare your e-ticket. Please try again.");
        return;
      }
      const url = URL.createObjectURL(await response.blob());
      const link = document.createElement("a");
      link.href = url;
      link.download = downloadName(response.headers.get("content-disposition"), bookingReference);
      document.body.append(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    } catch {
      setError("We couldn't reach the booking service. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="form-stack">
      <Button variant={variant} onClick={download} disabled={busy}>
        {busy ? "Preparing e-ticket…" : "Download e-ticket (PDF)"}
      </Button>
      {error ? (
        <p className="form-alert" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}
