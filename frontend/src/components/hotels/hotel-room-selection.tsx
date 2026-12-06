"use client";

import Link from "next/link";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/states";
import { apiRequest, isApiError } from "@/lib/api/client";
import { formatMoney } from "@/lib/flight-bookings/money";
import type { Viewer } from "@/lib/flight-bookings/viewer";
import { navigateToHotelBookingStep } from "@/lib/hotels/booking-navigation";
import {
  hotelBookingHref,
  hotelSelectionReturnHref,
  roomCapacity,
  selectedHotelRoomTotal,
  type HotelAvailability,
  type HotelBookingSelection,
} from "@/lib/hotels/details";

const money = (value: number) => formatMoney(value, "USD");

export function HotelRoomSelection({ availability, guests, roomCount, initialRoomIds, viewer, bookingPath }: {
  availability: HotelAvailability;
  guests: number;
  roomCount: number;
  initialRoomIds: string[];
  viewer: Viewer;
  bookingPath?: string;
}) {
  const [roomIds, setRoomIds] = useState(initialRoomIds);
  const [sessionRecovery, setSessionRecovery] = useState<"idle" | "pending" | "failed">("idle");
  const { hotelId, checkIn, checkOut, nights, rooms } = availability;
  const bookableRooms = rooms.filter((room) => roomCapacity(room) > 0);
  const selected = bookableRooms.filter((room) => roomIds.includes(room._id));
  const unavailableSelection = selected.length < roomIds.length;
  const capacity = selected.reduce((count, room) => count + roomCapacity(room), 0);
  const total = selectedHotelRoomTotal(selected);
  const selectionReady = selected.length === roomCount && capacity >= guests;
  const selection: HotelBookingSelection = {
    hotelId, checkIn, checkOut, guests, rooms: roomCount, roomIds: selected.map((room) => room._id),
  };
  const bookingHref = bookingPath ? hotelBookingHref(bookingPath, selection) : undefined;
  const selectionHref = hotelSelectionReturnHref(selection);
  const loginHref = `/login?returnTo=${encodeURIComponent(selectionHref)}`;
  const recoveringSession = sessionRecovery === "pending";

  async function restoreBookingSession() {
    setSessionRecovery("pending");
    try {
      await apiRequest("/auth/refresh", { method: "POST" });
    } catch (error) {
      if (isApiError(error) && error.status === 401) {
        navigateToHotelBookingStep(loginHref);
      } else {
        setSessionRecovery("failed");
      }
      return;
    }
    navigateToHotelBookingStep(selectionHref);
  }

  function toggleRoom(id: string) {
    setRoomIds((current) => {
      const available = current.filter((roomId) => bookableRooms.some((room) => room._id === roomId));
      if (available.includes(id)) return available.filter((roomId) => roomId !== id);
      return available.length < roomCount ? [...available, id] : current;
    });
  }

  return (
    <div className="form-stack">
      {unavailableSelection && (
        <p className="form-alert" role="status">A previously selected room is no longer available for this stay. Review your room selection.</p>
      )}
      {rooms.length === 0 ? (
        <EmptyState title="No rooms available" message="Try different check-in and check-out dates." />
      ) : (
        <>
          <p className="field-hint">
            Choose {roomCount} {roomCount === 1 ? "room" : "rooms"} for {guests} {guests === 1 ? "guest" : "guests"}.
            Stay of {nights} {nights === 1 ? "night" : "nights"}.
          </p>
          {bookableRooms.length < roomCount && (
            <p className="form-alert" role="status">
              {bookableRooms.length === 0
                ? "No available rooms have bookable occupancy. Try other dates."
                : `Only ${bookableRooms.length} ${bookableRooms.length === 1 ? "room is" : "rooms are"} available for your selection. Try other dates or fewer rooms.`}
            </p>
          )}
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {rooms.map((room) => {
              const checked = selected.some((item) => item._id === room._id);
              const maxGuests = roomCapacity(room);
              const { maxAdults = 0, maxChildren = 0 } = room.occupancy ?? {};
              return (
                <li className="panel form-stack min-w-0 break-words" key={room._id}>
                  <div>
                    <h3 className="card-title">{room.name}</h3>
                    <p className="text-sm">{room.type} · {room.beds} {room.beds === 1 ? "bed" : "beds"}</p>
                    <p className="text-sm">{maxGuests > 0
                      ? `Up to ${maxGuests} ${maxGuests === 1 ? "guest" : "guests"} (${maxAdults} ${maxAdults === 1 ? "adult" : "adults"}, ${maxChildren} ${maxChildren === 1 ? "child" : "children"})`
                      : "Occupancy unavailable"}</p>
                  </div>
                  <div className="text-sm">
                    <p>{money(room.pricePerNight)} per night</p>
                    <p><strong>{money(room.totalStayPrice)}</strong> for this stay</p>
                  </div>
                  <label className="checkbox-field mt-auto">
                    <input
                      type="checkbox"
                      checked={checked}
                      disabled={recoveringSession || maxGuests < 1 || (!checked && selected.length >= roomCount)}
                      onChange={() => toggleRoom(room._id)}
                    />
                    Select {room.name}
                  </label>
                </li>
              );
            })}
          </ul>
          <section className="panel form-stack" aria-labelledby="hotel-room-selection">
            <h3 id="hotel-room-selection" className="card-title">Your selected rooms</h3>
            {selected.length > 0 && (
              <ul className="list-disc pl-5 text-sm">
                {selected.map((room) => <li key={room._id}>{room.name} · {money(room.totalStayPrice)}</li>)}
              </ul>
            )}
            <p role="status" className="text-sm">
              {selected.length} of {roomCount} rooms selected
              {selected.length > 0 && <> · Estimated stay cost <strong>{money(total)}</strong></>}
            </p>
            {selected.length > 0 && <p className="field-hint">The booking quote confirms the final price.</p>}
            {selected.length === roomCount && capacity < guests && (
              <p className="form-alert" role="status">The selected rooms fit up to {capacity} guests. Choose rooms with enough space for your party.</p>
            )}
            <div data-slot="hotel-booking" data-hotel-id={hotelId}>
              {selectionReady && viewer === "guest" && (
                <Link className="button button-primary" href={loginHref} prefetch={false}>
                  Log in to continue
                </Link>
              )}
              {selectionReady && viewer === "unknown" && (
                <div className="form-stack">
                  {sessionRecovery === "failed" && (
                    <p className="form-alert" role="alert">Couldn’t verify your session. Try again to continue with your selected rooms.</p>
                  )}
                  <Button type="button" disabled={recoveringSession} onClick={restoreBookingSession}>
                    {recoveringSession ? "Checking session…" : "Continue with selected rooms"}
                  </Button>
                </div>
              )}
              {selectionReady && viewer === "user" && (
                bookingHref ? (
                  <Link className="button button-primary" href={bookingHref}>Continue to booking</Link>
                ) : (
                  <p className="text-sm">Online booking is currently unavailable.</p>
                )
              )}
              {selectionReady && (viewer === "admin" || viewer === "moderator") && (
                <p className="text-sm">Bookings are available to traveler accounts.</p>
              )}
            </div>
          </section>
        </>
      )}
    </div>
  );
}
