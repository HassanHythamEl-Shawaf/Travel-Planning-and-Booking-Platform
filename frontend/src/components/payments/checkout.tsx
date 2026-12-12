"use client";

import { Elements, PaymentElement, useElements, useStripe } from "@stripe/react-stripe-js";
import { loadStripe } from "@stripe/stripe-js";
import { useRouter } from "next/navigation";
import { FormEvent, useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { EmptyState, LoadingState } from "@/components/ui/states";
import { apiRequest, isApiError } from "@/lib/api/client";
import { formatPlatformCurrency } from "@/lib/currency";
import { HoldCountdown } from "./hold-countdown";

interface PolicySummary {
  bookingType: "flight" | "hotel";
  bookingId: string;
  amount: number;
  currency: string;
  holdExpiresAt: string | null;
  policyVersion: string;
  policies: Record<string, unknown>;
  accepted: boolean;
  acceptedAt: string | null;
}

interface Intent {
  id: string;
  bookingId: string;
  bookingType: "flight" | "hotel";
  clientSecret: string;
  amount: number;
  currency: string;
  status: string;
  expiresAt: string | null;
}

function policyRows(type: "flight" | "hotel", policies: Record<string, unknown>) {
  if (type === "flight") {
    const cancellation = Array.isArray(policies.cancellationPolicy) ? policies.cancellationPolicy : [];
    const baggage = Array.isArray(policies.baggagePolicy) ? policies.baggagePolicy : [];
    return [
      ...cancellation.map((tier: unknown, index) => {
        const value = tier as { daysBeforeDeparture?: number; refundPercentage?: number };
        return [`Cancellation tier ${index + 1}`, `${value.daysBeforeDeparture ?? 0} days before departure: ${value.refundPercentage ?? 0}% refund`];
      }),
      ...baggage.map((item: unknown, index) => {
        const value = item as { flightNumber?: string; freeBaggageAllowance?: number; maxWeightPerBagKg?: number; pricePerExtraBag?: number };
        return [`Baggage ${value.flightNumber ?? index + 1}`, `${value.freeBaggageAllowance ?? 0} included bag(s), up to ${value.maxWeightPerBagKg ?? 0} kg; extra bag ${formatPlatformCurrency(value.pricePerExtraBag ?? 0)}`];
      }),
    ] as [string, string][];
  }
  const policy = (policies.cancellationPolicy ?? {}) as {
    description?: string;
    freeCancellationHours?: number;
    refundPercentageAfterDeadline?: number;
    cancellationTiers?: { daysBeforeCheckIn?: number; refundPercentage?: number }[];
  };
  const tiers = policy.cancellationTiers ?? [];
  return [
    ...(tiers.length
      ? tiers.map((tier, index) => [
          `Cancellation tier ${index + 1}`,
          `${tier.daysBeforeCheckIn ?? 0} days before check-in: ${tier.refundPercentage ?? 0}% refund`,
        ] as [string, string])
      : [["Cancellation", policy.description ?? `${policy.freeCancellationHours ?? 0} hours free cancellation; ${policy.refundPercentageAfterDeadline ?? 0}% after the deadline`] as [string, string]]),
    ["Check-in", String(policies.checkInTime ?? "14:00")],
    ["Check-out", String(policies.checkOutTime ?? "12:00")],
  ] as [string, string][];
}

function PaymentForm({ bookingType, bookingId, expired }: { bookingType: "flight" | "hotel"; bookingId: string; expired: boolean }) {
  const stripe = useStripe();
  const elements = useElements();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!stripe || !elements || expired) return;
    setBusy(true);
    setError("");
    const result = await stripe.confirmPayment({ elements, confirmParams: { return_url: `${window.location.origin}/checkout/${bookingType}/${bookingId}` }, redirect: "if_required" });
    if (result.error) {
      setError(result.error.message ?? "The payment failed. You can retry while the hold is active.");
      setBusy(false);
      return;
    }
    const confirmation = bookingType === "flight"
      ? `/dashboard/flight-bookings/${bookingId}/confirmation`
      : `/dashboard/hotel-reservations/${bookingId}/confirmation`;
    router.push(confirmation);
  }

  return (
    <form className="form-stack" onSubmit={submit}>
      <PaymentElement />
      {error ? <p className="field-error" role="alert">{error}</p> : null}
      <Button type="submit" disabled={!stripe || !elements || busy || expired}>{busy ? "Processing…" : "Pay now"}</Button>
    </form>
  );
}

export function Checkout({ type, bookingId }: { type: "flight" | "hotel"; bookingId: string }) {
  const [summary, setSummary] = useState<PolicySummary>();
  const [intent, setIntent] = useState<Intent>();
  const [accepted, setAccepted] = useState(false);
  const [acceptChecked, setAcceptChecked] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [expired, setExpired] = useState(false);

  useEffect(() => {
    let active = true;
    apiRequest<PolicySummary>(`/bookings/${type}/${bookingId}/policies`)
      .then((result) => {
        if (!active) return;
        setSummary(result);
        setAccepted(result.accepted);
        setAcceptChecked(result.accepted);
        setExpired(Boolean(result.holdExpiresAt && Date.parse(result.holdExpiresAt) <= Date.now()));
        setLoading(false);
      })
      .catch((err) => {
        if (!active) return;
        setError(isApiError(err) ? err.message : "We couldn't load this booking.");
        setLoading(false);
      });
    return () => { active = false; };
  }, [type, bookingId]);

  async function accept() {
    if (!accepted) {
      setError("");
      try {
        await apiRequest(`/bookings/${type}/${bookingId}/accept-policies`, { method: "POST", body: JSON.stringify({ accepted: true, policyVersion: summary?.policyVersion ?? "v1" }) });
        setAccepted(true);
      } catch (err) { setError(isApiError(err) ? err.message : "We couldn't accept the policies."); return; }
    }
    try {
      const result = await apiRequest<Intent>("/payments", { method: "POST", body: JSON.stringify({ bookingType: type, bookingId }) });
      setIntent(result);
    } catch (err) { setError(isApiError(err) ? err.message : "We couldn't start payment."); }
  }

  if (loading) return <LoadingState label="Loading checkout…" />;
  if (error && !summary) return <EmptyState title="Checkout unavailable" message={error} />;
  if (expired) return <EmptyState title="This booking expired" message="The 10-minute hold ended before payment was confirmed. The inventory was released and you have not been charged." action={<a className="button button-primary" href={type === "flight" ? "/flights" : "/hotels"}>Search again</a>} />;
  if (!summary) return null;

  const publishableKey = process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY;
  const rows = policyRows(type, summary.policies);

  return (
    <div className="form-stack">
      <header className="page-heading"><div><p className="eyebrow-small">Secure checkout</p><h1>Review and pay</h1></div></header>
      <section className="panel form-stack" aria-label="Booking summary">
        <h2>Booking summary</h2>
        <dl className="form-stack"><div className="field-actions"><dt>Total</dt><dd><strong>{formatPlatformCurrency(summary.amount, summary.currency)}</strong></dd></div></dl>
        <HoldCountdown expiresAt={summary.holdExpiresAt} onExpire={() => setExpired(true)} />
      </section>
      <section className="panel form-stack" aria-label="Provider policies">
        <h2>Provider policies</h2>
        <dl className="form-stack">{rows.map(([label, value]) => <div key={label}><dt className="font-semibold">{label}</dt><dd>{value}</dd></div>)}</dl>
      </section>
      {error ? <p className="field-error" role="alert">{error}</p> : null}
      {!intent ? (
        <section className="panel form-stack">
          <label className="field-actions"><input type="checkbox" checked={acceptChecked} disabled={accepted} onChange={(event) => setAcceptChecked(event.target.checked)} /> <span>I have read and accept the provider policies.</span></label>
          <Button onClick={() => void accept()} disabled={!acceptChecked}>Continue to card entry</Button>
        </section>
      ) : publishableKey ? (
        <section className="panel form-stack">
          <h2>Card details</h2>
          <Elements stripe={loadStripe(publishableKey)} options={{ clientSecret: intent.clientSecret }}><PaymentForm bookingType={type} bookingId={bookingId} expired={expired} /></Elements>
        </section>
      ) : (
        <EmptyState title="Stripe is not configured" message="Set NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY in frontend/.env.local." />
      )}
    </div>
  );
}
