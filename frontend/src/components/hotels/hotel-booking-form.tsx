"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";

import { RoomGuestsBlock } from "@/components/hotels/room-guests-block";
import { Button } from "@/components/ui/button";
import { DataTable, type TableColumn } from "@/components/ui/data-table";
import { apiRequest, isApiError } from "@/lib/api/client";
import {
  bookingBody,
  emptyDraft,
  hasErrors,
  messageTarget,
  roomErrors,
  selectionUnavailable,
  validateGuests,
  type RoomDraft,
  type RoomErrors,
} from "@/lib/hotel-bookings/guests";
import type { RoomSelection } from "@/lib/hotel-bookings/selection";
import type {
  AvailableRoom,
  HotelBookingHold,
  HotelBookingQuote,
  HotelBookingQuoteRoom,
} from "@/lib/hotel-bookings/types";
import { checkoutHref, formatMoney, roomGuestsLabel } from "@/lib/hotel-bookings/view";

type Step = "guests" | "summary";

const STEP_TITLE: Record<Step, string> = {
  guests: "Who is staying",
  summary: "Booking summary",
};

/**
 * HTL-16: guests per room with a live occupancy check, then the summary priced
 * by POST /hotel-bookings/quote (nothing is held or saved until the user proceeds).
 * HTL-18: "Proceed to payment" holds every room for 10 minutes as one Pending
 * Payment reservation and hands it to the shared checkout page (Person 7).
 */
export function HotelBookingForm({
  selection,
  rooms,
  roomListHref,
}: {
  selection: RoomSelection;
  /** The selected rooms, in the order of selection.roomIds. */
  rooms: AvailableRoom[];
  roomListHref: string;
}) {
  const [step, setStep] = useState<Step>("guests");
  const [drafts, setDrafts] = useState<RoomDraft[]>(() => rooms.map(() => emptyDraft()));
  // Errors from submitting or from the backend; the live check is added on top.
  const [submitted, setSubmitted] = useState<RoomErrors[]>([]);
  const [formError, setFormError] = useState("");
  const [unavailable, setUnavailable] = useState(false);
  const [quote, setQuote] = useState<HotelBookingQuote | null>(null);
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

  function update(index: number, next: RoomDraft) {
    setDrafts((current) => current.map((draft, i) => (i === index ? next : draft)));
    setSubmitted((current) => current.map((errors, i) => (i === index ? {} : errors)));
  }

  /**
   * Shows a backend rejection where it belongs: under the room and field it
   * names, or at the top with a way back to the room list when the hotel, a
   * room or the dates can no longer be booked.
   */
  function showBookingError(error: unknown) {
    if (!isApiError(error)) {
      setFormError("We couldn't reach the booking service. Please try again.");
      return;
    }
    if (selectionUnavailable(error.status, error.message)) {
      setUnavailable(true);
      setFormError(error.message);
      return;
    }
    const target = messageTarget(error.message, rooms.map((room) => room.name));
    if (target) {
      setSubmitted(rooms.map((_, i) => (i === target.roomIndex ? { [target.field]: error.message } : {})));
      setFormError("Please correct the highlighted fields.");
      if (step !== "guests") setStep("guests");
    } else {
      setFormError(error.message);
    }
  }

  async function submitGuests(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const found = validateGuests(drafts, rooms);
    setSubmitted(found.errors);
    if (hasErrors(found.errors) || found.formError) {
      setFormError(found.formError ?? "Please correct the highlighted fields.");
      return;
    }
    setBusy(true);
    setFormError("");
    setUnavailable(false);
    try {
      const priced = await apiRequest<HotelBookingQuote>("/hotel-bookings/quote", {
        method: "POST",
        body: JSON.stringify(bookingBody(selection, drafts)),
      });
      setQuote(priced);
      setStep("summary");
    } catch (error) {
      showBookingError(error);
    } finally {
      setBusy(false);
    }
  }

  /** HTL-18: hold every room, then continue to checkout with the new booking. */
  async function proceedToPayment() {
    if (busy || redirecting) return;
    setBusy(true);
    setFormError("");
    setUnavailable(false);
    try {
      const hold = await apiRequest<HotelBookingHold>("/hotel-bookings", {
        method: "POST",
        body: JSON.stringify(bookingBody(selection, drafts)),
      });
      // Stay busy while navigating so the hold can't be created twice.
      setRedirecting(true);
      router.push(checkoutHref(hold.id));
    } catch (error) {
      showBookingError(error);
      setBusy(false);
    }
  }

  function back() {
    setFormError("");
    setUnavailable(false);
    setStep("guests");
  }

  const alert = formError ? (
    <div className="form-alert" role="alert">
      <p>{formError}</p>
      {unavailable ? (
        <Link className="text-link" href={roomListHref}>
          Back to the room list
        </Link>
      ) : null}
    </div>
  ) : null;

  const summaryColumns: TableColumn<HotelBookingQuoteRoom>[] = quote
    ? [
        { key: "room", heading: "Room", render: (room) => room.roomName },
        { key: "guests", heading: "Guests", render: (room) => roomGuestsLabel(room) },
        { key: "price", heading: "Price per night", render: (room) => formatMoney(room.pricePerNight, quote.currency) },
        { key: "nights", heading: "Nights", render: (room) => room.nights },
        { key: "subtotal", heading: "Subtotal", render: (room) => formatMoney(room.subtotal, quote.currency) },
      ]
    : [];

  return (
    <section className="form-stack" aria-labelledby="booking-step-title">
      <header>
        <p className="eyebrow-small">Step {step === "guests" ? 1 : 2} of 2</p>
        <h2 className="form-title" id="booking-step-title" ref={headingRef} tabIndex={-1}>
          {STEP_TITLE[step]}
        </h2>
      </header>

      {step === "guests" ? (
        <form className="form-stack" onSubmit={submitGuests} noValidate>
          <p className="field-hint">
            Children are guests aged 0 to 17. The reservation needs at least one adult.
          </p>
          {alert}
          {rooms.map((room, index) => (
            <RoomGuestsBlock
              key={room._id}
              index={index}
              room={room}
              draft={drafts[index]}
              errors={{ ...roomErrors(drafts[index], room), ...submitted[index] }}
              onChange={(next) => update(index, next)}
            />
          ))}
          <div className="field-actions">
            <Button type="submit" disabled={busy}>
              {busy ? "Checking…" : "Review price"}
            </Button>
            <Link className="text-link" href={roomListHref}>
              Change rooms
            </Link>
          </div>
        </form>
      ) : null}

      {step === "summary" && quote ? (
        <div className="form-stack">
          {alert}
          <DataTable columns={summaryColumns} rows={quote.rooms} rowKey={(room) => room.roomId} />
          <p>
            Total for {quote.nights} {quote.nights === 1 ? "night" : "nights"}:{" "}
            <strong>{formatMoney(quote.totalPrice, quote.currency)}</strong>
          </p>
          <p className="field-hint">
            Proceeding holds these rooms for 10 minutes while you review the hotel&apos;s policies and pay.
          </p>
          <div className="field-actions">
            <Button onClick={proceedToPayment} disabled={busy || unavailable}>
              {redirecting ? "Taking you to payment…" : busy ? "Holding your rooms…" : "Proceed to payment"}
            </Button>
            <Button variant="ghost" onClick={back} disabled={busy}>
              Edit guests
            </Button>
          </div>
        </div>
      ) : null}
    </section>
  );
}
