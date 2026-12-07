import { describe, expect, it } from "vitest";

import { hotelBookingHref } from "@/lib/hotels/details";

import {
  BOOKING_PATH,
  bookingHref,
  isRealDate,
  parseRoomSelection,
  roomListHref,
  stayProblem,
} from "./selection";

const NOW = new Date("2026-12-06T22:30:00Z");
const HOTEL = "6650f1c2a1b2c3d4e5f60718";
const ROOM_A = "6650f1c2a1b2c3d4e5f60721";
const ROOM_B = "6650f1c2a1b2c3d4e5f60722";
const valid = {
  hotelId: HOTEL,
  checkIn: "2026-12-20",
  checkOut: "2026-12-23",
  guests: "3",
  rooms: "2",
  roomId: [ROOM_A, ROOM_B],
};

/** Reads a link's query the way Next hands it to the page. */
function pageQuery(href: string) {
  const query = new URLSearchParams(href.split("?")[1]);
  const raw: Record<string, string | string[]> = {};
  for (const key of new Set(query.keys())) {
    const values = query.getAll(key);
    raw[key] = values.length > 1 ? values : values[0];
  }
  return raw;
}

describe("stay dates", () => {
  it("accepts only real calendar dates", () => {
    expect(isRealDate("2026-12-20")).toBe(true);
    expect(isRealDate("2026-02-30")).toBe(false);
    expect(isRealDate("20-12-2026")).toBe(false);
  });

  it("needs check-out after check-in and check-in not before today in UTC", () => {
    expect(stayProblem("2026-12-20", "2026-12-20", NOW)).toMatch(/after check-in/);
    expect(stayProblem("2026-12-05", "2026-12-08", NOW)).toMatch(/past/);
    expect(stayProblem("2026-12-06", "2026-12-07", NOW)).toBeNull();
  });
});

describe("parseRoomSelection", () => {
  it("reads the hotel, dates, search counts and repeated roomId values", () => {
    expect(parseRoomSelection(valid, NOW)).toEqual({
      ok: true,
      selection: {
        hotelId: HOTEL,
        checkIn: "2026-12-20",
        checkOut: "2026-12-23",
        roomIds: [ROOM_A, ROOM_B],
        guests: 3,
        rooms: 2,
      },
    });
  });

  it("needs only the rooms; counts are optional and ids are lowercased", () => {
    expect(
      parseRoomSelection({ ...valid, guests: undefined, rooms: "x", roomId: ROOM_A.toUpperCase() }, NOW),
    ).toEqual({
      ok: true,
      selection: { hotelId: HOTEL, checkIn: "2026-12-20", checkOut: "2026-12-23", roomIds: [ROOM_A] },
    });
  });

  it("explains what is wrong with a bad selection", () => {
    const message = (raw: Record<string, string | string[] | undefined>) => {
      const result = parseRoomSelection(raw, NOW);
      return result.ok ? null : result.message;
    };
    expect(message({ ...valid, hotelId: "nope" })).toMatch(/Choose a hotel/);
    expect(message({ ...valid, checkOut: undefined })).toMatch(/dates/);
    expect(message({ ...valid, checkOut: "2026-12-19" })).toMatch(/after check-in/);
    expect(message({ ...valid, roomId: undefined })).toMatch(/at least one room/);
    expect(message({ ...valid, roomId: [ROOM_A, ROOM_A.toUpperCase()] })).toMatch(/only once/);
    expect(message({ ...valid, roomId: [ROOM_A, "bad"] })).toMatch(/isn’t valid/);
    expect(message({ ...valid, roomId: Array.from({ length: 11 }, () => ROOM_A) })).toMatch(/up to 10/);
  });
});

describe("links shared with the hotel details page", () => {
  const selection = {
    hotelId: HOTEL,
    checkIn: "2026-12-20",
    checkOut: "2026-12-23",
    roomIds: [ROOM_A, ROOM_B],
    guests: 3,
    rooms: 2,
  };

  it("builds the same booking link as Person 5's page", () => {
    expect(bookingHref(selection)).toBe(hotelBookingHref(BOOKING_PATH, selection));
  });

  it("reads back a link built by Person 5's page", () => {
    const href = hotelBookingHref(BOOKING_PATH, selection);
    expect(href).toBeDefined();
    expect(parseRoomSelection(pageQuery(href ?? ""), NOW)).toEqual({ ok: true, selection });
  });

  it("returns to the room list with the same search and rooms ticked", () => {
    expect(roomListHref(selection)).toBe(
      `/hotels/${HOTEL}?checkIn=2026-12-20&checkOut=2026-12-23&guests=3&rooms=2&roomId=${ROOM_A}&roomId=${ROOM_B}#available-rooms`,
    );
    const withoutCounts = { hotelId: HOTEL, checkIn: "2026-12-20", checkOut: "2026-12-23", roomIds: [ROOM_A, ROOM_B] };
    expect(roomListHref(withoutCounts)).toContain("guests=2&rooms=2");
  });
});
