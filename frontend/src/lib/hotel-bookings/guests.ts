import type { RoomSelection } from "./selection";
import type { AvailableRoom } from "./types";
import { guestsLabel } from "./view";

/** Same limits as the backend's RoomGuestsDto and stay rules. */
export const MAX_CHILD_AGE = 17;
export const MAX_GUESTS_PER_TYPE = 20;
export const CHILD_AGES = Array.from({ length: MAX_CHILD_AGE + 1 }, (_, age) => age);

/** What the user has typed for one room. Inputs stay strings until submitted. */
export interface RoomDraft {
  adults: string;
  children: string;
  /** One entry per child; "" until an age is chosen. */
  childrenAges: string[];
}

export interface RoomErrors {
  adults?: string;
  children?: string;
  ages?: string;
}

export const emptyDraft = (): RoomDraft => ({ adults: "1", children: "0", childrenAges: [] });

export function wholeNumber(value: string): number | null {
  return /^\d{1,3}$/.test(value.trim()) ? Number(value.trim()) : null;
}

/** Changes the number of children, keeping the ages already chosen. */
export function withChildren(draft: RoomDraft, children: string): RoomDraft {
  const count = Math.min(wholeNumber(children) ?? 0, MAX_GUESTS_PER_TYPE);
  const childrenAges = Array.from({ length: count }, (_, i) => draft.childrenAges[i] ?? "");
  return { ...draft, children, childrenAges };
}

/** "up to 2 adults, 1 child" */
export function limitsLabel(room: AvailableRoom): string {
  return `up to ${guestsLabel({
    adults: room.occupancy.maxAdults,
    children: room.occupancy.maxChildren,
  })}`;
}

/**
 * The live occupancy check for one room (HTL-16), run on every change: whole
 * numbers, within the room's limits, and at least one guest in the room.
 */
export function roomErrors(draft: RoomDraft, room: AvailableRoom): RoomErrors {
  const { maxAdults, maxChildren } = room.occupancy;
  const errors: RoomErrors = {};
  const adults = wholeNumber(draft.adults);
  const children = wholeNumber(draft.children);

  if (adults === null) errors.adults = "Enter a whole number of adults.";
  else if (adults > maxAdults) errors.adults = `This room holds ${limitsLabel(room)}.`;

  if (children === null) errors.children = "Enter a whole number of children.";
  else if (children > maxChildren) errors.children = `This room holds ${limitsLabel(room)}.`;

  if (!errors.adults && !errors.children && adults === 0 && children === 0) {
    errors.adults = "Each room needs at least one guest.";
  }
  return errors;
}

/** Shown under a room while its guests fit, e.g. "2 adults, 1 child · fits this room". */
export function occupancyStatus(draft: RoomDraft, room: AvailableRoom): string {
  const errors = roomErrors(draft, room);
  if (errors.adults || errors.children) return "";
  return `${guestsLabel({
    adults: wholeNumber(draft.adults) ?? 0,
    children: wholeNumber(draft.children) ?? 0,
  })} · fits this room`;
}

const isAge = (value: string): boolean => {
  const age = wholeNumber(value);
  return age !== null && age <= MAX_CHILD_AGE;
};

/** Everything checked before asking for a quote. */
export function validateGuests(
  drafts: RoomDraft[],
  rooms: AvailableRoom[],
): { errors: RoomErrors[]; formError: string | null } {
  const errors = drafts.map((draft, index) => {
    const found = roomErrors(draft, rooms[index]);
    if (draft.childrenAges.some((age) => !isAge(age))) found.ages = "Choose each child’s age.";
    return found;
  });
  const adults = drafts.reduce((sum, draft) => sum + (wholeNumber(draft.adults) ?? 0), 0);
  return {
    errors,
    formError: adults < 1 ? "A reservation needs at least one adult." : null,
  };
}

export function hasErrors(errors: RoomErrors[]): boolean {
  return errors.some((room) => Object.values(room).some(Boolean));
}

/** The body of POST /hotel-bookings/quote and POST /hotel-bookings. */
export function bookingBody(selection: RoomSelection, drafts: RoomDraft[]) {
  return {
    hotelId: selection.hotelId,
    checkIn: selection.checkIn,
    checkOut: selection.checkOut,
    rooms: selection.roomIds.map((roomId, index) => ({
      roomId,
      adults: Number(drafts[index].adults),
      childrenAges: drafts[index].childrenAges.map(Number),
    })),
  };
}

/**
 * Finds which room and field a backend validation message is about, since the
 * shared ApiError only maps account-form fields. Null for anything else.
 */
export function messageTarget(
  message: string,
  roomNames: string[],
): { roomIndex: number; field: keyof RoomErrors } | null {
  const byName = /^Room "(.+)" (holds at most \d+ (adults|children)|needs at least one guest)/.exec(message);
  if (byName) {
    const roomIndex = roomNames.indexOf(byName[1]);
    if (roomIndex < 0) return null;
    return { roomIndex, field: byName[3] === "children" ? "children" : "adults" };
  }
  const byPath = /^rooms\.(\d+)\.(adults|childrenAges)/.exec(message);
  if (byPath) {
    const roomIndex = Number(byPath[1]);
    if (roomIndex >= roomNames.length) return null;
    return { roomIndex, field: byPath[2] === "adults" ? "adults" : "ages" };
  }
  return null;
}

/** 404/409, or a 400 about the dates or a room that can no longer be booked. */
export function selectionUnavailable(status: number, message: string): boolean {
  return (
    status === 404 ||
    status === 409 ||
    /not available|does not belong|check-in|check-out|dates/i.test(message)
  );
}
