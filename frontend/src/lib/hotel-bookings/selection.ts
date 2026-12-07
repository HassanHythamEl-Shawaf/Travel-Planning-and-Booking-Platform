import { hotelSelectionReturnHref } from "@/lib/hotels/details";

import type { PageQuery } from "./types";
import { isObjectId } from "./view";

/**
 * The hand-off from the room list on the hotel details page (Person 5) to the
 * booking page (HTL-16). It uses Person 5's link format (hotelBookingHref in
 * lib/hotels/details.ts), and the booking page re-checks it on the server:
 *
 *   /hotels/book?hotelId=<id>&checkIn=YYYY-MM-DD&checkOut=YYYY-MM-DD&guests=3&rooms=2&roomId=<id>&roomId=<id>
 */
export const BOOKING_PATH = "/hotels/book";

/** Same bound as the backend's MAX_ROOMS_PER_BOOKING. */
export const MAX_ROOMS_PER_BOOKING = 10;

export interface RoomSelection {
  hotelId: string;
  checkIn: string;
  checkOut: string;
  roomIds: string[];
  /**
   * The search's guest and room counts, kept only to send the user back to
   * the same search; the booking form asks for guests room by room.
   */
  guests?: number;
  rooms?: number;
}

export type SelectionResult =
  | { ok: true; selection: RoomSelection }
  | { ok: false; message: string };

/** A real calendar date written as YYYY-MM-DD (rejects 2026-02-30). */
export function isRealDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

/** HTL-18 date rules, in UTC like the backend. Null when the dates are fine. */
export function stayProblem(checkIn: string, checkOut: string, now: Date): string | null {
  if (!isRealDate(checkIn) || !isRealDate(checkOut)) {
    return "Choose real check-in and check-out dates.";
  }
  if (checkOut <= checkIn) return "Check-out must be after check-in.";
  if (checkIn < now.toISOString().slice(0, 10)) return "Check-in cannot be in the past.";
  return null;
}

/** A positive whole number from the query, or undefined. */
function count(value: string | string[] | undefined): number | undefined {
  return typeof value === "string" && /^[1-9]\d{0,2}$/.test(value) ? Number(value) : undefined;
}

export function parseRoomSelection(raw: PageQuery, now: Date): SelectionResult {
  const fail = (message: string): SelectionResult => ({ ok: false, message });
  const { hotelId, checkIn, checkOut } = raw;

  if (typeof hotelId !== "string" || !isObjectId(hotelId)) {
    return fail("Choose a hotel and its rooms to continue.");
  }
  if (typeof checkIn !== "string" || typeof checkOut !== "string") {
    return fail("Choose your check-in and check-out dates to continue.");
  }
  const dates = stayProblem(checkIn, checkOut, now);
  if (dates) return fail(dates);

  // Lowercase like Person 5's page and the backend's ids, so the rooms match the free-room list.
  const roomIds = (raw.roomId === undefined ? [] : Array.isArray(raw.roomId) ? raw.roomId : [raw.roomId]).map(
    (id) => id.toLowerCase(),
  );
  if (roomIds.length === 0) return fail("Choose at least one room to continue.");
  if (roomIds.length > MAX_ROOMS_PER_BOOKING) {
    return fail(`You can book up to ${MAX_ROOMS_PER_BOOKING} rooms in one reservation.`);
  }
  if (!roomIds.every(isObjectId)) {
    return fail("One of the chosen rooms isn’t valid. Please choose your rooms again.");
  }
  if (new Set(roomIds).size !== roomIds.length) {
    return fail("Each room can be chosen only once.");
  }

  const selection: RoomSelection = { hotelId, checkIn, checkOut, roomIds };
  const guests = count(raw.guests);
  const rooms = count(raw.rooms);
  if (guests !== undefined) selection.guests = guests;
  if (rooms !== undefined) selection.rooms = rooms;
  return { ok: true, selection };
}

/** The booking page for a selection, in the same format Person 5's page builds. */
export function bookingHref(selection: RoomSelection): string {
  const query = new URLSearchParams({
    hotelId: selection.hotelId,
    checkIn: selection.checkIn,
    checkOut: selection.checkOut,
  });
  if (selection.guests !== undefined) query.set("guests", String(selection.guests));
  if (selection.rooms !== undefined) query.set("rooms", String(selection.rooms));
  for (const roomId of selection.roomIds) query.append("roomId", roomId);
  return `${BOOKING_PATH}?${query}`;
}

/**
 * Back to the room list on the hotel page with the same dates, guests and
 * rooms ticked (HTL-18: where the user returns when a room is gone). Uses
 * Person 5's own helper; missing counts fall back to one guest per room.
 */
export function roomListHref(selection: RoomSelection): string {
  const rooms = selection.rooms ?? selection.roomIds.length;
  return hotelSelectionReturnHref({
    hotelId: selection.hotelId,
    checkIn: selection.checkIn,
    checkOut: selection.checkOut,
    guests: selection.guests ?? rooms,
    rooms,
    roomIds: selection.roomIds,
  });
}
