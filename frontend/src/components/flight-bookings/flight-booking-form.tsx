"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";

import { BaggageBlock } from "@/components/flight-bookings/baggage-block";
import { BookingSummary } from "@/components/flight-bookings/booking-summary";
import { PassengerBlock } from "@/components/flight-bookings/passenger-block";
import { Button } from "@/components/ui/button";
import { apiRequest, isApiError } from "@/lib/api/client";
import {
  baggageLimits,
  bookingBody,
  emptyPassengers,
  hasErrors,
  passengerIndexInMessage,
  validateBaggage,
  validatePassengers,
  type PartyCounts,
  type PassengerDraft,
  type PassengerErrors,
} from "@/lib/flight-bookings/passengers";
import type { FlightBookingSummary, FlightSelection } from "@/lib/flight-bookings/types";
import { formatMoney } from "@/lib/flight-bookings/money";
import { checkoutHref } from "@/lib/flight-bookings/routes";

type Step = "passengers" | "baggage" | "summary";

const STEP_TITLE: Record<Step, string> = {
  passengers: "Passenger details",
  baggage: "Extra baggage",
  summary: "Booking summary",
};

/**
 * FLT-19 / FLT-21: passengers, optional extra bags, then the summary priced by
 * POST /flight-bookings (nothing is held or saved until the user proceeds).
 * FLT-22: "Proceed to payment" holds the seats for 10 minutes and hands the
 * Pending Payment booking to the shared checkout page (Person 7).
 */
export function FlightBookingForm({
  selections,
  party,
  travelDate,
  changeFlightHref,
}: {
  selections: FlightSelection[];
  party: PartyCounts;
  /** Outbound departure date at the departure airport (YYYY-MM-DD). */
  travelDate: string;
  changeFlightHref: string;
}) {
  const [step, setStep] = useState<Step>("passengers");
  const [passengers, setPassengers] = useState<PassengerDraft[]>(() => emptyPassengers(party));
  const [errors, setErrors] = useState<PassengerErrors[]>([]);
  const [formError, setFormError] = useState("");
  const [flightUnavailable, setFlightUnavailable] = useState(false);
  const [quote, setQuote] = useState<FlightBookingSummary | null>(null);
  const [busy, setBusy] = useState(false);
  const [redirecting, setRedirecting] = useState(false);
  const router = useRouter();
  const headingRef = useRef<HTMLHeadingElement>(null);
  const firstRender = useRef(true);

  // Move focus to the new step's heading so keyboard and screen-reader users follow along.
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    headingRef.current?.focus();
    headingRef.current?.scrollIntoView?.({ block: "start" });
  }, [step]);

  const limits = quote ? baggageLimits(quote.segments) : null;
  const stepNumber = { passengers: 1, baggage: 2, summary: 3 }[step];

  function update(index: number, patch: Partial<PassengerDraft>) {
    setPassengers((current) => current.map((p, i) => (i === index ? { ...p, ...patch } : p)));
    setErrors((current) => current.map((e, i) => (i === index ? {} : e)));
  }

  /**
   * Shows a backend rejection where it belongs: under the passenger it names,
   * or at the top with a way back to the flight when seats or the flight are
   * no longer available (404 / 409).
   */
  function showBookingError(error: unknown, withBags: boolean) {
    if (!isApiError(error)) {
      setFormError("We couldn't reach the booking service. Please try again.");
    } else if (error.status === 404 || error.status === 409) {
      setFlightUnavailable(true);
      setFormError(error.message);
    } else {
      const who = passengerIndexInMessage(error.message);
      if (who !== null && who < passengers.length) {
        const field = withBags && /bag|kg/i.test(error.message) ? "extraBaggageWeightKg" : "dateOfBirth";
        setErrors(passengers.map((_, i) => (i === who ? { [field]: error.message } : {})));
        const target: Step = field === "extraBaggageWeightKg" ? "baggage" : "passengers";
        if (target !== step) setStep(target);
      } else {
        setFormError(error.message);
      }
    }
  }

  /** Prices the booking on the backend without holding anything. */
  async function requestQuote(withBags: boolean): Promise<FlightBookingSummary | null> {
    setBusy(true);
    setFormError("");
    setFlightUnavailable(false);
    try {
      const travellers = withBags ? passengers : passengers.map((p) => ({ ...p, extraBags: 0 }));
      return await apiRequest<FlightBookingSummary>("/flight-bookings", {
        method: "POST",
        body: JSON.stringify(bookingBody(selections, travellers)),
      });
    } catch (error) {
      showBookingError(error, withBags);
      return null;
    } finally {
      setBusy(false);
    }
  }

  /** FLT-22: hold the seats, then continue to checkout with the new booking. */
  async function proceedToPayment() {
    if (busy || redirecting) return;
    setBusy(true);
    setFormError("");
    setFlightUnavailable(false);
    try {
      const booking = await apiRequest<{ id: string }>("/flight-bookings/hold", {
        method: "POST",
        body: JSON.stringify(bookingBody(selections, passengers)),
      });
      // Stay busy while navigating so the hold can't be created twice.
      setRedirecting(true);
      router.push(checkoutHref(booking.id));
    } catch (error) {
      showBookingError(error, true);
      setBusy(false);
    }
  }

  async function submitPassengers(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const found = validatePassengers(passengers, travelDate);
    setErrors(found);
    if (hasErrors(found)) {
      setFormError("Please correct the highlighted fields.");
      return;
    }
    const priced = await requestQuote(false);
    if (!priced) return;
    setQuote(priced);
    if (baggageLimits(priced.segments).maxBags > 0) {
      setStep("baggage");
    } else {
      setPassengers((current) => current.map((p) => ({ ...p, extraBags: 0, extraBaggageWeightKg: "" })));
      setStep("summary");
    }
  }

  async function submitBaggage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!limits) return;
    const found = validateBaggage(passengers, limits);
    setErrors(found);
    if (hasErrors(found)) {
      setFormError("Please correct the highlighted fields.");
      return;
    }
    const priced = await requestQuote(true);
    if (!priced) return;
    setQuote(priced);
    setStep("summary");
  }

  function back() {
    setFormError("");
    setErrors([]);
    setStep(step === "summary" && limits && limits.maxBags > 0 ? "baggage" : "passengers");
  }

  const alert = formError ? (
    <div className="form-alert" role="alert">
      <p>{formError}</p>
      {flightUnavailable ? (
        <Link className="text-link" href={changeFlightHref}>
          Back to the flight
        </Link>
      ) : null}
    </div>
  ) : null;

  return (
    <section className="form-stack" aria-labelledby="booking-step-title">
      <header>
        <p className="eyebrow-small">Step {stepNumber} of 3</p>
        <h2 className="form-title" id="booking-step-title" ref={headingRef} tabIndex={-1}>
          {STEP_TITLE[step]}
        </h2>
      </header>

      {step === "passengers" ? (
        <form className="form-stack" onSubmit={submitPassengers} noValidate>
          {alert}
          {passengers.map((passenger, index) => (
            <PassengerBlock
              key={index}
              index={index}
              passenger={passenger}
              errors={errors[index] ?? {}}
              travelDate={travelDate}
              onChange={(patch) => update(index, patch)}
            />
          ))}
          <div className="field-actions">
            <Button type="submit" disabled={busy}>
              {busy ? "Checking…" : "Continue"}
            </Button>
            <Link className="text-link" href={changeFlightHref}>
              Change flights
            </Link>
          </div>
        </form>
      ) : null}

      {step === "baggage" && quote && limits ? (
        <form className="form-stack" onSubmit={submitBaggage} noValidate>
          <p>
            Each passenger already has the included allowance. Extra bags cost{" "}
            {formatMoney(limits.pricePerBagForTrip, quote.currency)} each for the whole trip
            {quote.segments.length > 1 ? " (charged on both flights)" : ""}, up to {limits.maxBags} per
            passenger and {limits.maxWeightPerBagKg} kg per bag.
          </p>
          {alert}
          {passengers.map((passenger, index) => (
            <BaggageBlock
              key={index}
              index={index}
              passenger={passenger}
              errors={errors[index] ?? {}}
              limits={limits}
              currency={quote.currency}
              onChange={(patch) => update(index, patch)}
            />
          ))}
          <div className="field-actions">
            <Button type="submit" disabled={busy}>
              {busy ? "Pricing…" : "Review summary"}
            </Button>
            <Button variant="ghost" onClick={back} disabled={busy}>
              Back to passengers
            </Button>
          </div>
        </form>
      ) : null}

      {step === "summary" && quote ? (
        <div className="form-stack">
          {alert}
          <BookingSummary summary={quote} />
          <p className="field-hint">
            Proceeding holds these seats for 10 minutes while you review the airline&apos;s policies and pay.
          </p>
          <div className="field-actions">
            <Button onClick={proceedToPayment} disabled={busy || flightUnavailable}>
              {redirecting ? "Taking you to payment…" : busy ? "Holding your seats…" : "Proceed to payment"}
            </Button>
            <Button variant="ghost" onClick={back} disabled={busy}>
              Edit details
            </Button>
          </div>
        </div>
      ) : null}
    </section>
  );
}
