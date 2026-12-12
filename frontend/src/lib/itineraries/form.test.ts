import { describe, expect, it } from "vitest";

import {
  fieldForMessage,
  formatDay,
  isDateOnly,
  ITINERARY_FIELD_ALIASES,
  pageFrom,
  validateItinerary,
} from "./form";

describe("validateItinerary (ITN-01)", () => {
  const valid = { title: "Ten days in Egypt", countries: ["EG"], startDate: "2026-12-20" };

  it("accepts a title, a country and a real date", () => {
    expect(validateItinerary(valid)).toEqual({});
  });

  it("needs a title of at most 100 characters", () => {
    expect(validateItinerary({ ...valid, title: "   " }).title).toBe("Enter a title.");
    expect(validateItinerary({ ...valid, title: "x".repeat(101) }).title).toMatch(/100/);
    expect(validateItinerary({ ...valid, title: "x".repeat(100) }).title).toBeUndefined();
  });

  it("needs at least one country", () => {
    expect(validateItinerary({ ...valid, countries: [] }).countries).toBeDefined();
  });

  it("needs a real start date", () => {
    expect(validateItinerary({ ...valid, startDate: "" }).startDate).toBeDefined();
    expect(validateItinerary({ ...valid, startDate: "2026-02-30" }).startDate).toBeDefined();
  });
});

describe("helpers", () => {
  it("checks calendar dates", () => {
    expect(isDateOnly("2028-02-29")).toBe(true);
    expect(isDateOnly("2027-02-29")).toBe(false);
    expect(isDateOnly("20-12-2026")).toBe(false);
  });

  it("finds the field a backend message is about", () => {
    const fields = ["title", "countries", "startDate"] as const;
    expect(fieldForMessage("title must be shorter than or equal to 100 characters", fields)).toBe("title");
    expect(fieldForMessage("startDate must be YYYY-MM-DD", fields)).toBe("startDate");
    expect(fieldForMessage("Unknown country: XX", fields, ITINERARY_FIELD_ALIASES)).toBe("countries");
    expect(fieldForMessage("each country must be a 2-letter code like EG", fields, ITINERARY_FIELD_ALIASES)).toBe("countries");
    expect(fieldForMessage("Something else went wrong", fields)).toBe(undefined);
  });

  it("formats calendar dates in UTC", () => {
    expect(formatDay("2026-12-20")).toBe("Sun 20 Dec 2026");
    expect(formatDay(null)).toBe("—");
  });

  it("reads ?page= safely", () => {
    expect(pageFrom("3")).toBe(3);
    expect(pageFrom("0")).toBe(1);
    expect(pageFrom("abc")).toBe(1);
    expect(pageFrom(undefined)).toBe(1);
  });
});
