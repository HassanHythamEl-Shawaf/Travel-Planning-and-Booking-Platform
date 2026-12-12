import { describe, expect, it } from "vitest";

import { hasActiveFilters, moderatorReservationsHref, parseReservationQuery } from "./moderator";

describe("parseReservationQuery", () => {
  it("reads a status, a check-in range and a page", () => {
    expect(
      parseReservationQuery({ status: "Confirmed", from: "2026-12-01", to: "2026-12-31", page: "2" }),
    ).toEqual({
      filters: { status: "Confirmed", from: "2026-12-01", to: "2026-12-31" },
      page: 2,
      values: { from: "2026-12-01", to: "2026-12-31" },
      errors: {},
    });
  });

  it("ignores empty or unknown values", () => {
    const parsed = parseReservationQuery({ status: "Everything", from: "", to: "", page: "x" });
    expect(parsed.filters).toEqual({ status: undefined, from: undefined, to: undefined });
    expect(parsed.page).toBe(1);
    expect(hasActiveFilters(parsed.filters)).toBe(false);
  });

  it("explains bad dates and a range that ends too early", () => {
    expect(parseReservationQuery({ from: "2026-02-30" }).errors).toEqual({ from: "Enter a real date." });
    const backwards = parseReservationQuery({ from: "2026-12-10", to: "2026-12-10" });
    expect(backwards.errors.to).toMatch(/after the “from” date/);
    expect(backwards.filters.to).toBeUndefined();
    expect(backwards.values.to).toBe("2026-12-10");
  });
});

describe("moderatorReservationsHref", () => {
  it("keeps the filters and drops page 1", () => {
    expect(moderatorReservationsHref({})).toBe("/moderator/hotel-reservations");
    expect(moderatorReservationsHref({ status: "Pending Payment", from: "2026-12-01" }, 3)).toBe(
      "/moderator/hotel-reservations?status=Pending+Payment&from=2026-12-01&page=3",
    );
  });
});
