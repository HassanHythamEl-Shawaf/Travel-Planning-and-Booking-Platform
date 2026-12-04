import { describe, expect, it } from "vitest";

import { filtersFrom, searchQuery, validateFilters } from "./search";

describe("public itinerary search filters (ITN-21)", () => {
  it("reads and trims the URL filters, ignoring empty ones", () => {
    expect(filtersFrom({ q: " nile ", country: "eg", cityId: "", minDays: "2", page: "3" })).toEqual({
      q: "nile",
      country: "EG",
      minDays: "2",
    });
  });

  it("checks days (0 to 60, min not over max) and the country code", () => {
    expect(validateFilters({ minDays: "3", maxDays: "10" })).toEqual({});
    expect(validateFilters({ minDays: "10", maxDays: "3" }).maxDays).toMatch(/less than the minimum/);
    expect(validateFilters({ minDays: "61" }).minDays).toBeDefined();
    expect(validateFilters({ maxDays: "2.5" }).maxDays).toBeDefined();
    expect(validateFilters({ country: "EGY" }).country).toBeDefined();
    expect(validateFilters({ q: "x".repeat(101) }).q).toBeDefined();
  });

  it("builds the API query with the page", () => {
    expect(searchQuery({ q: "nile", country: "EG" }, 1)).toBe("q=nile&country=EG");
    expect(searchQuery({ minDays: "2" }, 3)).toBe("minDays=2&page=3");
  });
});
