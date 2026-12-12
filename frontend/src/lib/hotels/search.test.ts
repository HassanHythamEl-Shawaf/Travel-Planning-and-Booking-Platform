import { describe, expect, it } from "vitest";

import {
  hotelDetailsHref,
  hotelSearchApiQuery,
  hotelSearchPage,
  readHotelSearchValues,
  validateHotelSearch,
} from "./search";

const today = "2026-12-06";
const stay = { destination: "Cairo", checkIn: today, checkOut: "2026-12-09" };

describe("hotel search criteria", () => {
  it("accepts same-day check-in and defaults the guest and room counts", () => {
    expect(validateHotelSearch(stay, today)).toEqual({});
  });

  it("requires a destination and rejects past, impossible, equal and reversed stay dates", () => {
    expect(validateHotelSearch({ ...stay, destination: "", checkIn: "2026-12-05" }, today)).toMatchObject({
      destination: expect.any(String),
      checkIn: expect.stringContaining("past"),
    });
    expect(validateHotelSearch({ ...stay, checkIn: "2027-02-30", checkOut: "" }, today)).toMatchObject({
      checkIn: expect.any(String),
      checkOut: expect.any(String),
    });
    for (const checkOut of [today, "2026-12-05"]) {
      expect(validateHotelSearch({ ...stay, checkOut }, today).checkOut).toContain("after");
    }
  });

  it("rejects invalid counts, price ranges, minimum ratings and sort options", () => {
    expect(validateHotelSearch({
      ...stay, guests: "1.5", rooms: "0", minPrice: "-1", maxPrice: "NaN", minRating: "5.1", sortBy: "rating_asc",
    }, today)).toMatchObject({
      guests: expect.any(String),
      rooms: expect.any(String),
      minPrice: expect.any(String),
      maxPrice: expect.any(String),
      minRating: expect.any(String),
      sortBy: expect.any(String),
    });
    expect(validateHotelSearch({ ...stay, guests: "2", rooms: "3", minPrice: "100", maxPrice: "50" }, today))
      .toMatchObject({ rooms: expect.any(String), maxPrice: expect.any(String) });
    expect(validateHotelSearch({
      ...stay, minPrice: "0", maxPrice: "120.50", minRating: "4.25", sortBy: "price_desc",
    }, today)).toEqual({});
  });

  it("maps the URL to the backend contract and forwards only stay criteria to details", () => {
    const values = readHotelSearchValues({
      ...stay, destination: ["  United Kingdom ", "France"], guests: "2", rooms: "1",
      minPrice: "0", maxPrice: "", minRating: "4.5", sortBy: "price_asc", page: "3", extra: "ignored",
    });
    expect(Object.fromEntries(hotelSearchApiQuery(values, 3))).toEqual({
      destination: "United Kingdom", startDate: today, endDate: stay.checkOut, guests: "2", rooms: "1",
      minPrice: "0", minRating: "4.5", sortBy: "price_asc", page: "3", limit: "10",
    });
    expect(hotelDetailsHref("hotel-id", values))
      .toBe("/hotels/hotel-id?checkIn=2026-12-06&checkOut=2026-12-09&guests=2&rooms=1");
  });

  it.each(["0x4", "0o4", "0b100", "+4", "4.", "4,0", "Infinity", "4e999", "4junk"])(
    "rejects %s for price and rating filters in the URL",
    (input) => {
      const values = readHotelSearchValues({ ...stay, minPrice: input, maxPrice: input, minRating: input });
      expect(validateHotelSearch(values, today)).toEqual({
        minPrice: expect.any(String),
        maxPrice: expect.any(String),
        minRating: expect.any(String),
      });
    },
  );

  it("accepts optional blanks and finite decimal syntax supported by number inputs", () => {
    const values = readHotelSearchValues({ ...stay, minPrice: " .50 ", maxPrice: "1.2e+2", minRating: "5e0" });
    expect(validateHotelSearch(values, today)).toEqual({});
    expect(validateHotelSearch({ ...stay, minPrice: "", maxPrice: "0", minRating: "" }, today)).toEqual({});
  });

  it("keeps counts on decimal whole-number syntax", () => {
    expect(validateHotelSearch({ ...stay, guests: "2e1", rooms: "0x1" }, today)).toEqual({
      guests: expect.any(String),
      rooms: expect.any(String),
    });
  });

  it("uses the first page for absent, invalid or unsafe page numbers", () => {
    for (const page of [undefined, "0", "1.2", "-2", "abc", "0x2", "2e1", "9007199254740992"]) {
      expect(hotelSearchPage(page)).toBe(1);
    }
    expect(hotelSearchPage(["3", "4"])).toBe(3);
  });
});
