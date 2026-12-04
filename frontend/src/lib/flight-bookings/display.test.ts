import { describe, expect, it } from "vitest";

import {
  displayStatus,
  formatLocalIso,
  hasDeparted,
  holdIsActive,
  parseGroup,
  routeLabel,
} from "@/lib/flight-bookings/display";

const NOW = Date.parse("2026-12-04T12:00:00Z");

describe("my bookings display rules (FLT-25)", () => {
  it("reads the group from the URL, defaulting to upcoming", () => {
    expect(parseGroup("past")).toBe("past");
    expect(parseGroup("cancelled")).toBe("cancelled");
    expect(parseGroup("everything")).toBe("upcoming");
    expect(parseGroup(undefined)).toBe("upcoming");
  });

  it("labels one-way and round trips", () => {
    const out = { departureAirportCode: "CAI", arrivalAirportCode: "LHR" };
    const back = { departureAirportCode: "LHR", arrivalAirportCode: "CAI" };
    expect(routeLabel([out])).toBe("CAI → LHR");
    expect(routeLabel([out, back])).toBe("CAI ⇄ LHR");
  });

  it("shows airport-local times exactly as the API gives them (GEN-06)", () => {
    expect(formatLocalIso("2026-12-18T10:30:00+02:00")).toBe("18 Dec 2026, 10:30");
    expect(formatLocalIso("2027-01-03T07:05:00-05:00")).toBe("3 Jan 2027, 07:05");
  });
});

describe("pending payment and expiry (FLT-22)", () => {
  const pending = (holdExpiresAt: string | null) => ({ status: "Pending Payment" as const, holdExpiresAt });

  it("can be paid only while the hold runs", () => {
    expect(holdIsActive(pending("2026-12-04T12:05:00Z"), NOW)).toBe(true);
    expect(holdIsActive(pending("2026-12-04T11:59:59Z"), NOW)).toBe(false);
    expect(holdIsActive({ status: "Confirmed", holdExpiresAt: null }, NOW)).toBe(false);
  });

  it("shows a lapsed hold as Expired before the expiry job runs", () => {
    expect(displayStatus(pending("2026-12-04T11:59:59Z"), NOW)).toBe("Expired");
    expect(displayStatus(pending("2026-12-04T12:05:00Z"), NOW)).toBe("Pending Payment");
    expect(displayStatus({ status: "Cancelled", holdExpiresAt: null }, NOW)).toBe("Cancelled");
  });

  it("knows when the outbound flight has departed (FLT-26)", () => {
    expect(hasDeparted([{ departureAt: "2026-12-04T11:00:00Z" }], NOW)).toBe(true);
    expect(hasDeparted([{ departureAt: "2026-12-05T11:00:00Z" }], NOW)).toBe(false);
    expect(hasDeparted([], NOW)).toBe(false);
  });
});
