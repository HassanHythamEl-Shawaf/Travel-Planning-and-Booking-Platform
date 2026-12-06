import { describe, expect, it } from "vitest";

import {
  initialModeratorRoomDates,
  moderatorRoomRows,
  readModeratorRoomDates,
  readModeratorRoomForm,
  readModeratorRoomRange,
  type HotelRoomStatus,
} from "./rooms";

function fields(values: Record<string, string>) {
  const form = new FormData();
  for (const [key, value] of Object.entries(values)) form.set(key, value);
  return form;
}

describe("moderator room contracts", () => {
  it("builds the supported payload and rejects invalid counts and pricing", () => {
    const base = { name: " Garden room ", type: " Double ", beds: "2", pricePerNight: "85.50", maxAdults: "2", maxChildren: "0", amenities: "Wi-Fi\n\n Balcony " };
    const { value, errors } = readModeratorRoomForm(fields({ ...base, isActive: "false", hotelId: "ignored" }));
    expect(errors).toEqual({});
    expect(value).toEqual({
      name: "Garden room", type: "Double", beds: 2, pricePerNight: 85.5,
      occupancy: { maxAdults: 2, maxChildren: 0 }, amenities: ["Wi-Fi", "Balcony"],
    });
    expect(readModeratorRoomForm(fields({ ...base, beds: "1.5", pricePerNight: "0", maxAdults: "0", maxChildren: "" })).errors)
      .toMatchObject({ beds: expect.any(String), pricePerNight: expect.any(String), maxAdults: expect.any(String), maxChildren: expect.any(String) });
  });

  it("uses UTC calendar dates and sends only supported availability statuses", () => {
    const today = "2099-12-31";
    const dates = initialModeratorRoomDates(today);
    expect(dates).toEqual({ checkIn: today, checkOut: "2100-01-01" });
    expect(readModeratorRoomRange(fields({ ...dates, status: "maintenance" }), today)).toEqual({
      value: { ...dates, status: "maintenance" }, errors: {},
    });
    expect(readModeratorRoomRange(fields({ ...dates, status: "blocked" }), today).errors.status).toBeDefined();
    expect(readModeratorRoomDates(fields({ checkIn: "2099-12-30", checkOut: "2099-12-30" }), today).errors).toEqual({
      checkIn: "Check-in cannot be in the past.", checkOut: "Check-out must be after check-in.",
    });
  });

  it("uses active inventory membership rather than the range status to identify inactive rooms", () => {
    const active = { _id: "active", hotelId: "hotel", name: "Active room", type: "Double", beds: 1, pricePerNight: 80 };
    const statuses: HotelRoomStatus[] = [
      { roomId: "active", name: "Active room", status: "Blocked", reservationReference: null },
      { roomId: "inactive", name: "Inactive room", status: "Booked", reservationReference: "HTL-123" },
    ];
    expect(moderatorRoomRows([active], statuses)).toEqual([
      { id: "active", name: "Active room", activity: "Active", room: active },
      { id: "inactive", name: "Inactive room", activity: "Inactive" },
    ]);
    expect(moderatorRoomRows(undefined, statuses).map((row) => row.activity)).toEqual(["Unknown", "Unknown"]);
  });
});
