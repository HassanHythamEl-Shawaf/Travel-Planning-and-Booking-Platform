import { describe, expect, it } from "vitest";

import {
  checkoutHref,
  confirmationHref,
  effectiveStatus,
  formatDate,
  formatDateTimeUtc,
  formatMoney,
  guestsLabel,
  holdIsActive,
  isObjectId,
  parseGroup,
  parsePage,
  refundTerms,
  reservationHref,
  reservationsHref,
  roomGuestsLabel,
  roomsLabel,
  stayLabel,
} from "./view";

const NOW = new Date("2026-11-18T10:00:00Z");

describe("query parsing", () => {
  it("falls back to Upcoming for unknown groups", () => {
    expect(parseGroup("past")).toBe("past");
    expect(parseGroup("cancelled")).toBe("cancelled");
    expect(parseGroup("everything")).toBe("upcoming");
    expect(parseGroup(undefined)).toBe("upcoming");
    expect(parseGroup(["past"])).toBe("upcoming");
  });

  it("accepts only positive whole pages", () => {
    expect(parsePage("3")).toBe(3);
    for (const bad of ["0", "-1", "1.5", "abc", "", undefined, "9999999"]) {
      expect(parsePage(bad)).toBe(1);
    }
  });

  it("recognises Mongo ids", () => {
    expect(isObjectId("6650f1c2a1b2c3d4e5f60740")).toBe(true);
    expect(isObjectId("not-an-id")).toBe(false);
    expect(isObjectId("6650f1c2a1b2c3d4e5f6074")).toBe(false);
  });

  it("builds links that keep the group and page", () => {
    expect(reservationsHref("past")).toBe("/dashboard/hotel-reservations?group=past");
    expect(reservationsHref("past", 3)).toBe(
      "/dashboard/hotel-reservations?group=past&page=3",
    );
    expect(checkoutHref("abc")).toBe("/checkout/hotel/abc");
    expect(reservationHref("abc")).toBe("/dashboard/hotel-reservations/abc");
    expect(confirmationHref("abc")).toBe("/dashboard/hotel-reservations/abc/confirmation");
  });
});

describe("formatting", () => {
  it("shows calendar dates without time zone drift", () => {
    expect(formatDate("2026-12-20")).toBe("20 Dec 2026");
    expect(formatDate("2026-12-20T00:00:00.000Z")).toBe("20 Dec 2026");
    expect(formatDate("garbage")).toBe("garbage");
    expect(stayLabel({ checkIn: "2026-12-20", checkOut: "2026-12-23" })).toBe(
      "20 Dec 2026 – 23 Dec 2026",
    );
  });

  it("shows an instant in UTC", () => {
    expect(formatDateTimeUtc("2026-11-18T10:10:00Z")).toMatch(
      /18 Nov 2026.*10:10 UTC/,
    );
  });

  it("formats money and survives a bad currency code", () => {
    expect(formatMoney(751.5, "USD")).toBe("$751.50");
    expect(formatMoney(751.5, "??")).toBe("751.50 ??");
  });

  it("describes guests and rooms", () => {
    expect(guestsLabel({ adults: 1, children: 0 })).toBe("1 adult");
    expect(guestsLabel({ adults: 2, children: 1 })).toBe("2 adults, 1 child");
    expect(guestsLabel({ adults: 2, children: 2 })).toBe("2 adults, 2 children");
    expect(roomsLabel([{ roomName: "Deluxe" }])).toBe("Deluxe");
    expect(roomsLabel([{ roomName: "Deluxe" }, { roomName: "Suite" }])).toBe(
      "2 rooms: Deluxe, Suite",
    );
    expect(roomGuestsLabel({ adults: 2, childrenAges: [4, 9] })).toBe(
      "2 adults, 2 children (ages 4, 9)",
    );
    expect(roomGuestsLabel({ adults: 1, childrenAges: [] })).toBe("1 adult");
  });
});

describe("holds and status", () => {
  const pending = (holdExpiresAt: string | null) => ({
    status: "Pending Payment" as const,
    holdExpiresAt,
  });

  it("treats a running hold as payable and a lapsed one as Expired", () => {
    const running = pending("2026-11-18T10:05:00Z");
    const lapsed = pending("2026-11-18T09:55:00Z");
    expect(holdIsActive(running, NOW)).toBe(true);
    expect(effectiveStatus(running, NOW)).toBe("Pending Payment");
    expect(holdIsActive(lapsed, NOW)).toBe(false);
    expect(effectiveStatus(lapsed, NOW)).toBe("Expired");
  });

  it("leaves every other status alone", () => {
    for (const status of ["Confirmed", "Completed", "Cancelled", "Expired"] as const) {
      expect(effectiveStatus({ status, holdExpiresAt: null }, NOW)).toBe(status);
      expect(holdIsActive({ status, holdExpiresAt: null }, NOW)).toBe(false);
    }
  });
});

describe("cancellation terms", () => {
  const policy = (tiers: { daysBeforeCheckIn: number; refundPercentage: number }[]) => ({
    tiers,
    checkInTime: "14:00",
    description: "",
  });

  it("lists the tiers as day ranges, highest first, with 0% below the lowest", () => {
    expect(
      refundTerms(
        policy([
          { daysBeforeCheckIn: 7, refundPercentage: 50 },
          { daysBeforeCheckIn: 30, refundPercentage: 100 },
        ]),
      ),
    ).toEqual([
      "30 days or more before check-in: 100% refund",
      "7–29 days before check-in: 50% refund",
      "Less than 7 days before check-in: no refund",
    ]);
    expect(
      refundTerms(
        policy([
          { daysBeforeCheckIn: 2, refundPercentage: 100 },
          { daysBeforeCheckIn: 1, refundPercentage: 50 },
          { daysBeforeCheckIn: 0, refundPercentage: 0 },
        ]),
      ),
    ).toEqual([
      "2 days or more before check-in: 100% refund",
      "1 day before check-in: 50% refund",
      "Less than 1 day before check-in: no refund",
    ]);
  });

  it("handles a single zero-day tier, no tiers and missing terms", () => {
    expect(refundTerms(policy([{ daysBeforeCheckIn: 0, refundPercentage: 80 }]))).toEqual([
      "Any time before check-in: 80% refund",
    ]);
    expect(refundTerms(policy([]))).toEqual(["No refund if cancelled."]);
    expect(refundTerms(null)[0]).toMatch(/not recorded/);
  });

  it("does not crash on a policy without tiers (today's backend)", () => {
    const legacy = {
      freeCancellationHours: 24,
      refundPercentageAfterDeadline: 50,
      checkInTime: "14:00",
      description: "",
    } as unknown as Parameters<typeof refundTerms>[0];
    expect(refundTerms(legacy)).toEqual([
      "The hotel’s refund tiers are not available for this reservation yet.",
    ]);
  });
});
