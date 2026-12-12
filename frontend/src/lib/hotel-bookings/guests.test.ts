import { describe, expect, it } from "vitest";

import {
  bookingBody,
  emptyDraft,
  hasErrors,
  messageTarget,
  occupancyStatus,
  roomErrors,
  selectionUnavailable,
  validateGuests,
  withChildren,
  type RoomDraft,
} from "./guests";
import type { AvailableRoom } from "./types";

const room = (name: string, maxAdults: number, maxChildren: number): AvailableRoom => ({
  _id: `id-${name}`,
  name,
  pricePerNight: 100,
  occupancy: { maxAdults, maxChildren },
  totalStayPrice: 300,
});
const DELUXE = room("Deluxe", 2, 1);
const SUITE = room("Suite", 4, 2);
const draft = (adults: string, children = "0", childrenAges: string[] = []): RoomDraft => ({
  adults,
  children,
  childrenAges,
});

describe("live occupancy check", () => {
  it("accepts guests within the room's limits and says so", () => {
    expect(roomErrors(draft("2", "1", ["4"]), DELUXE)).toEqual({});
    expect(occupancyStatus(draft("2", "1", ["4"]), DELUXE)).toBe("2 adults, 1 child · fits this room");
  });

  it("flags too many adults or children, non-numbers and an empty room", () => {
    expect(roomErrors(draft("3"), DELUXE).adults).toBe("This room holds up to 2 adults, 1 child.");
    expect(roomErrors(draft("1", "2"), DELUXE).children).toMatch(/up to 2 adults, 1 child/);
    expect(roomErrors(draft("two"), DELUXE).adults).toMatch(/whole number/);
    expect(roomErrors(draft("1.5"), DELUXE).adults).toMatch(/whole number/);
    expect(roomErrors(draft("0"), DELUXE).adults).toBe("Each room needs at least one guest.");
    expect(occupancyStatus(draft("3"), DELUXE)).toBe("");
  });

  it("keeps chosen ages when the number of children changes", () => {
    const twoKids = withChildren(draft("1"), "2");
    expect(twoKids.childrenAges).toEqual(["", ""]);
    const aged = { ...twoKids, childrenAges: ["4", "9"] };
    expect(withChildren(aged, "1").childrenAges).toEqual(["4"]);
    expect(withChildren(aged, "3").childrenAges).toEqual(["4", "9", ""]);
    expect(withChildren(aged, "").childrenAges).toEqual([]);
  });
});

describe("validateGuests", () => {
  it("passes a valid multi-room reservation", () => {
    const result = validateGuests([draft("2"), draft("0", "1", ["7"])], [DELUXE, SUITE]);
    expect(hasErrors(result.errors)).toBe(false);
    expect(result.formError).toBeNull();
  });

  it("needs every child's age and one adult across the reservation", () => {
    const missingAge = validateGuests([draft("1", "1", [""])], [DELUXE]);
    expect(missingAge.errors[0].ages).toMatch(/each child/);
    const noAdult = validateGuests([draft("0", "1", ["7"])], [DELUXE]);
    expect(hasErrors(noAdult.errors)).toBe(false);
    expect(noAdult.formError).toBe("A reservation needs at least one adult.");
  });
});

describe("talking to the backend", () => {
  it("builds the quote and hold body with numbers", () => {
    const selection = { hotelId: "h", checkIn: "2026-12-20", checkOut: "2026-12-23", roomIds: ["a", "b"] };
    expect(bookingBody(selection, [draft("2"), draft("0", "2", ["4", "17"])])).toEqual({
      hotelId: "h",
      checkIn: "2026-12-20",
      checkOut: "2026-12-23",
      rooms: [
        { roomId: "a", adults: 2, childrenAges: [] },
        { roomId: "b", adults: 0, childrenAges: [4, 17] },
      ],
    });
    expect(emptyDraft()).toEqual(draft("1"));
  });

  it("finds the room and field a backend message is about", () => {
    const names = ["Deluxe", "Suite"];
    expect(messageTarget('Room "Suite" holds at most 4 adults', names)).toEqual({ roomIndex: 1, field: "adults" });
    expect(messageTarget('Room "Deluxe" holds at most 1 children', names)).toEqual({ roomIndex: 0, field: "children" });
    expect(messageTarget('Room "Deluxe" needs at least one guest', names)).toEqual({ roomIndex: 0, field: "adults" });
    expect(messageTarget("rooms.1.childrenAges must not be greater than 17", names)).toEqual({ roomIndex: 1, field: "ages" });
    expect(messageTarget('Room "Penthouse" holds at most 2 adults', names)).toBeNull();
    expect(messageTarget("A reservation needs at least one adult", names)).toBeNull();
  });

  it("treats a gone room, hotel or stale dates as an unavailable selection", () => {
    expect(selectionUnavailable(409, 'Room "Deluxe" is not available for the selected dates')).toBe(true);
    expect(selectionUnavailable(404, "Hotel not found")).toBe(true);
    expect(selectionUnavailable(400, 'Room "Deluxe" is not available')).toBe(true);
    expect(selectionUnavailable(400, "Check-in cannot be in the past")).toBe(true);
    expect(selectionUnavailable(400, 'Room "Deluxe" holds at most 2 adults')).toBe(false);
  });
});
