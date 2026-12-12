import { describe, expect, it } from "vitest";

import {
  hotelBookingHref,
  hotelPhotoSrc,
  hotelSelectionReturnHref,
  readHotelStay,
  readSelectedHotelRoomIds,
  selectedHotelRoomTotal,
  validateHotelStay,
  type AvailableHotelRoom,
  type HotelBookingSelection,
} from "./details";

const hotelId = "65f1c2e9b1e8a0012a4b7c10";
const roomIds = ["65f1c2e9b1e8a0012a4b7c11", "65f1c2e9b1e8a0012a4b7c12"];
const today = "2026-12-06";
const dates = { checkIn: today, checkOut: "2026-12-09" };
const selection: HotelBookingSelection = { ...dates, hotelId, roomIds, guests: 3, rooms: 2 };

describe("hotel details", () => {
  it("reads stay dates and counts from search and keeps a one-room default", () => {
    expect(readHotelStay({ ...dates, guests: "3", rooms: "2" })).toEqual({ ...dates, guests: "3", rooms: "2" });
    expect(readHotelStay({})).toEqual({ checkIn: "", checkOut: "", guests: "1", rooms: "1" });
  });

  it("accepts current UTC dates and validates past dates, date order and the booking room cap", () => {
    const stay = readHotelStay(dates);
    expect(validateHotelStay(stay, today)).toEqual({});
    expect(validateHotelStay({ ...stay, checkIn: "2026-12-05", checkOut: "2026-12-05" }, today))
      .toEqual({ checkIn: "Check-in cannot be in the past.", checkOut: "Check-out must be after check-in." });
    expect(validateHotelStay({ ...stay, guests: "11", rooms: "11" }, today))
      .toEqual({ rooms: "Choose up to 10 rooms per booking." });
    expect(validateHotelStay({ ...stay, checkOut: "2027-02-30", guests: "2.5" }, today))
      .toMatchObject({ checkOut: expect.any(String), guests: expect.any(String) });
  });

  it("rounds and sums the backend stay prices in cents", () => {
    const room = (totalStayPrice: number): AvailableHotelRoom => ({
      _id: roomIds[0], name: "Room", type: "Double", beds: 1, pricePerNight: 0.1, totalStayPrice,
    });
    expect(selectedHotelRoomTotal([room(0.1 + 0.2), room(0.6)])).toBe(0.9);
  });

  it("preserves repeated room IDs, dates and counts through the handoff and sign-in return", () => {
    expect(readSelectedHotelRoomIds([roomIds[0], roomIds[0].toUpperCase(), "invalid", roomIds[1]]))
      .toEqual(roomIds);
    const href = hotelBookingHref("/confirmed-test-entry", selection);
    expect(href?.split("?")[0]).toBe("/confirmed-test-entry");
    const booking = new URL(href!, "https://example.test");
    expect(booking.searchParams.getAll("roomId")).toEqual(roomIds);
    expect(Object.fromEntries([...booking.searchParams].filter(([key]) => key !== "roomId"))).toEqual({
      hotelId, ...dates, guests: "3", rooms: "2",
    });
    const returnUrl = new URL(hotelSelectionReturnHref(selection), "https://example.test");
    expect(returnUrl.pathname).toBe(`/hotels/${hotelId}`);
    expect(returnUrl.searchParams.getAll("roomId")).toEqual(roomIds);
    expect(returnUrl.hash).toBe("#available-rooms");
    expect(hotelBookingHref("//example.test/booking", selection)).toBeUndefined();
    expect(hotelBookingHref("//[", selection)).toBeUndefined();
  });

  it("resolves hotel upload URLs against the configured API and allows HTTP(S) photos", () => {
    expect(hotelPhotoSrc("/api/uploads/hotel.png")).toMatch(/\/api\/uploads\/hotel\.png$/);
    expect(hotelPhotoSrc("https://example.test/hotel.jpg")).toBe("https://example.test/hotel.jpg");
    expect(hotelPhotoSrc("javascript:alert(1)")).toBeUndefined();
    expect(hotelPhotoSrc("https://user:pass@example.test/hotel.jpg")).toBeUndefined();
    expect(hotelPhotoSrc("/api/uploads/../private")).toBeUndefined();
  });
});
