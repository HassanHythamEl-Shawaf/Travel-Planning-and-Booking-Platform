import type { PageQuery } from "./types";
import { isObjectId } from "./view";

/**
 * The hand-off from the room list on the hotel details page (Person 5) to the
 * booking page (HTL-16), following the flights pattern: the selection travels
 * in the query string and the booking page re-checks it on the server.
 *
 *   /hotels/book?hotelId=<id>&checkIn=YYYY-MM-DD&checkOut=YYYY-MM-DD&room=<id>&room=<id>
 */
export const BOOKING_PATH = "/hotels/book";

/** Same bound as the backend's MAX_ROOMS_PER_BOOKING. */
export const MAX_ROOMS_PER_BOOKING = 10;

export interface RoomSelection {
  hotelId: string;
  checkIn: string;
  checkOut: string;
  roomIds: string[];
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

  const roomIds = raw.room === undefined ? [] : Array.isArray(raw.room) ? raw.room : [raw.room];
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
  return { ok: true, selection: { hotelId, checkIn, checkOut, roomIds } };
}

/** The booking page for a selection; Person 5's "Book" button links here. */
export function bookingHref(selection: RoomSelection): string {
  const query = new URLSearchParams({
    hotelId: selection.hotelId,
    checkIn: selection.checkIn,
    checkOut: selection.checkOut,
  });
  for (const roomId of selection.roomIds) query.append("room", roomId);
  return `${BOOKING_PATH}?${query}`;
}

/**
 * Back to the room list for the same dates (HTL-18: where the user returns
 * when a room is gone). Person 5's route and query names are a guess.
 */
export function roomListHref(selection: Pick<RoomSelection, "hotelId" | "checkIn" | "checkOut">): string {
  const query = new URLSearchParams({ checkIn: selection.checkIn, checkOut: selection.checkOut });
  return `/hotels/${selection.hotelId}?${query}`;
}
