"use client";

import { useEffect, useState } from "react";

import { apiRequest, isApiError } from "@/lib/api/client";

export function PaymentStatus({ status }: { status: "Pending" | "Confirmed" | "Cancelled" | "Failed" | "Expired" | "Unknown" }) {
  const label = status === "Confirmed" ? "Confirmed" : status === "Failed" ? "Failed" : status === "Pending" ? "Pending" : status;
  return <p className="field-hint"><strong>Payment:</strong> {label}</p>;
}

export function RefundStatus({ refundId }: { refundId: string | null }) {
  const [status, setStatus] = useState<string>(refundId ? "Loading…" : "No refund record");

  useEffect(() => {
    if (!refundId) return;
    apiRequest<{ status: string }>(`/refunds/${refundId}`)
      .then((refund) => setStatus(refund.status))
      .catch((error) => setStatus(isApiError(error) ? error.message : "Unable to load refund status"));
  }, [refundId]);

  return <p className="field-hint"><strong>Refund:</strong> {status}</p>;
}
