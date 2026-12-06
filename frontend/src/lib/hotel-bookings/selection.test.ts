import { describe, expect, it } from "vitest";

import {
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
const valid = { hotelId: HOTEL, checkIn: "2026-12-20", checkOut: "2026-12-23", room: [ROOM_A, ROOM_B] };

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
  it("reads the hotel, dates and repeated room ids", () => {
    expect(parseRoomSelection(valid, NOW)).toEqual({
      ok: true,
      selection: { hotelId: HOTEL, checkIn: "2026-12-20", checkOut: "2026-12-23", roomIds: [ROOM_A, ROOM_B] },
    });
    expect(parseRoomSelection({ ...valid, room: ROOM_A }, NOW)).toMatchObject({
      ok: true,
      selection: { roomIds: [ROOM_A] },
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
    expect(message({ ...valid, room: undefined })).toMatch(/at least one room/);
    expect(message({ ...valid, room: [ROOM_A, ROOM_A] })).toMatch(/only once/);
    expect(message({ ...valid, room: [ROOM_A, "bad"] })).toMatch(/isn’t valid/);
    expect(message({ ...valid, room: Array.from({ length: 11 }, () => ROOM_A) })).toMatch(/up to 10/);
  });
});

describe("links", () => {
  it("builds the booking link that parseRoomSelection reads back", () => {
    const selection = { hotelId: HOTEL, checkIn: "2026-12-20", checkOut: "2026-12-23", roomIds: [ROOM_A, ROOM_B] };
    const href = bookingHref(selection);
    expect(href).toBe(
      `/hotels/book?hotelId=${HOTEL}&checkIn=2026-12-20&checkOut=2026-12-23&room=${ROOM_A}&room=${ROOM_B}`,
    );
    const query = new URLSearchParams(href.split("?")[1]);
    expect(
      parseRoomSelection(
        { hotelId: query.get("hotelId")!, checkIn: query.get("checkIn")!, checkOut: query.get("checkOut")!, room: query.getAll("room") },
        NOW,
      ),
    ).toEqual({ ok: true, selection });
    expect(roomListHref(selection)).toBe(`/hotels/${HOTEL}?checkIn=2026-12-20&checkOut=2026-12-23`);
  });
});
