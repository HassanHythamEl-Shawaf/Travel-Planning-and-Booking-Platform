import { describe, expect, it } from "vitest";

import { flightPrefill, flightSearchHref, groupLabel, validateHotelQuery } from "./lookups";
import type { CityGroup } from "./types";

const groups: CityGroup[] = [
  { cityId: "cairo", cityName: "Cairo", firstDayNumber: 1, lastDayNumber: 2, dayCount: 2, startDate: "2027-03-10", endDate: "2027-03-11", subtotal: { amounts: [] } },
  { cityId: "luxor", cityName: "Luxor", firstDayNumber: 3, lastDayNumber: 3, dayCount: 1, startDate: "2027-03-12", endDate: "2027-03-12", subtotal: { amounts: [] } },
];

describe("hotel lookup (ITN-25)", () => {
  it("accepts a group, guests and rooms", () => {
    expect(validateHotelQuery({ group: "2", guests: "4", rooms: "1" }, groups)).toEqual({});
  });

  it("rejects an unknown group, bad counts and more rooms than guests", () => {
    expect(validateHotelQuery({ group: "3", guests: "2", rooms: "1" }, groups).group).toBeDefined();
    expect(validateHotelQuery({ group: "1", guests: "0", rooms: "1" }, groups).guests).toBeDefined();
    expect(validateHotelQuery({ group: "1", guests: "51", rooms: "1" }, groups).guests).toBeDefined();
    expect(validateHotelQuery({ group: "1", guests: "2", rooms: "3" }, groups).rooms).toMatch(/more rooms than guests/);
    expect(validateHotelQuery({ group: "1", guests: "30", rooms: "21" }, groups).rooms).toBeDefined();
  });

  it("labels groups by number, city and days", () => {
    expect(groupLabel(groups[0], 0)).toBe("1. Cairo (days 1–2)");
    expect(groupLabel(groups[1], 1)).toBe("2. Luxor (day 3)");
  });
});

describe("flight lookup (ITN-26)", () => {
  it("prefills the arrival airport and the itinerary's first and last dates", () => {
    expect(flightPrefill({ startDate: "2027-03-10", endDate: "2027-03-12" }, "LHR")).toEqual({
      arrivalAirportCode: "LHR",
      tripType: "one-way",
      adults: "1",
      departureDate: "2027-03-10",
      returnDate: "2027-03-12",
    });
    expect(flightPrefill({ startDate: "2027-03-10", endDate: "2027-03-10" }, "CAI").returnDate).toBeUndefined();
  });

  it("links to the shared flight search", () => {
    expect(flightSearchHref({ startDate: "2027-03-10", endDate: null }, "LGW", "CAI")).toBe(
      "/flights?arrivalAirportCode=LGW&tripType=one-way&adults=1&departureDate=2027-03-10&departureAirportCode=CAI",
    );
  });
});
