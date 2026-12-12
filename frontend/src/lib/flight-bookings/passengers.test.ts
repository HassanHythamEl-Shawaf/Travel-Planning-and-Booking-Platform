import { describe, expect, it } from "vitest";

import {
  ageOnDate,
  baggageLimits,
  bookingBody,
  emptyPassengers,
  hasErrors,
  passengerIndexInMessage,
  typeForAge,
  validateBaggage,
  validatePassengers,
  type PassengerDraft,
} from "@/lib/flight-bookings/passengers";
import type { BookingSegment } from "@/lib/flight-bookings/types";

const TRAVEL = "2026-12-18";

function passenger(patch: Partial<PassengerDraft> = {}): PassengerDraft {
  return {
    type: "Adult",
    fullName: "Sara Hassan",
    dateOfBirth: "1990-05-05",
    documentNumber: "A1234567",
    extraBags: 0,
    extraBaggageWeightKg: "",
    ...patch,
  };
}

function segment(patch: Partial<BookingSegment> = {}): BookingSegment {
  return {
    direction: "outbound", flightId: "f1", airlineId: "a1", flightNumber: "NA101",
    departureAirportCode: "CAI", arrivalAirportCode: "LHR",
    departureAt: "2026-12-18T08:30:00.000Z", arrivalAt: "2026-12-18T14:30:00.000Z",
    departureLocalTime: "2026-12-18T10:30:00+02:00", arrivalLocalTime: "2026-12-18T14:30:00+00:00",
    departureTimeZone: "Africa/Cairo", arrivalTimeZone: "Europe/London",
    cabinCategory: "Economy", cabinFare: 180, freeBaggageAllowance: 1, maxWeightPerBagKg: 23,
    pricePerExtraBag: 45, maxExtraBagsPerPassenger: 2, seats: 1,
    ...patch,
  };
}

describe("passenger rules (FLT-12, FLT-19)", () => {
  it("creates one block per traveller, adults first", () => {
    expect(emptyPassengers({ adults: 2, children: 1, infants: 1 }).map((p) => p.type)).toEqual([
      "Adult", "Adult", "Child", "Infant",
    ]);
  });

  it("counts age like the backend, including birthdays and 29 February", () => {
    expect(ageOnDate("2014-12-18", TRAVEL)).toBe(12);
    expect(ageOnDate("2014-12-19", TRAVEL)).toBe(11);
    expect(ageOnDate("2024-02-29", "2026-02-28")).toBe(1);
    expect(ageOnDate("2024-02-29", "2026-03-01")).toBe(2);
    expect(ageOnDate("2026-02-30", TRAVEL)).toBeNull();
    expect(ageOnDate("2027-01-01", TRAVEL)).toBeNull();
  });

  it("maps ages to passenger types", () => {
    expect([0, 1, 2, 11, 12, 70].map(typeForAge)).toEqual([
      "Infant", "Infant", "Child", "Child", "Adult", "Adult",
    ]);
  });

  it("accepts a valid party", () => {
    const errors = validatePassengers(
      [passenger(), passenger({ type: "Infant", dateOfBirth: "2026-01-10", documentNumber: "I5554444" })],
      TRAVEL,
    );
    expect(hasErrors(errors)).toBe(false);
  });

  it("explains a date of birth that does not match the passenger type", () => {
    const [errors] = validatePassengers([passenger({ type: "Child", dateOfBirth: "2014-01-01" })], TRAVEL);
    expect(errors.dateOfBirth).toMatch(/is 12 on the travel date, which makes them an adult, not a child/);
  });

  it("requires every field and a valid, unique document number", () => {
    const [empty, first, duplicate, badDoc] = validatePassengers(
      [
        passenger({ fullName: " ", dateOfBirth: "", documentNumber: "" }),
        passenger({ documentNumber: "A1234567" }),
        passenger({ documentNumber: "a1234567" }),
        passenger({ documentNumber: "A1 23" }),
      ],
      TRAVEL,
    );
    expect(Object.keys(empty).sort()).toEqual(["dateOfBirth", "documentNumber", "fullName"]);
    expect(first).toEqual({});
    expect(duplicate.documentNumber).toMatch(/own passport/);
    expect(badDoc.documentNumber).toMatch(/letters or digits/);
  });
});

describe("extra baggage (FLT-08, FLT-19)", () => {
  const limits = baggageLimits([
    segment(),
    segment({ direction: "return", pricePerExtraBag: 50, maxExtraBagsPerPassenger: 1, maxWeightPerBagKg: 20 }),
  ]);

  it("uses the tightest limit across flights and charges every flight", () => {
    expect(limits).toEqual({ maxBags: 1, maxWeightPerBagKg: 20, pricePerBagForTrip: 95 });
  });

  it("checks bag count and total weight", () => {
    const [ok, tooMany, tooHeavy, noWeight, weightWithoutBag] = validateBaggage(
      [
        passenger({ extraBags: 1, extraBaggageWeightKg: "19.5" }),
        passenger({ extraBags: 2, extraBaggageWeightKg: "10" }),
        passenger({ extraBags: 1, extraBaggageWeightKg: "21" }),
        passenger({ extraBags: 1, extraBaggageWeightKg: "" }),
        passenger({ extraBags: 0, extraBaggageWeightKg: "5" }),
      ],
      limits,
    );
    expect(ok).toEqual({});
    expect(tooMany.extraBags).toMatch(/At most 1/);
    expect(tooHeavy.extraBaggageWeightKg).toMatch(/at most 20 kg/);
    expect(noWeight.extraBaggageWeightKg).toMatch(/Enter the total weight/);
    expect(weightWithoutBag.extraBaggageWeightKg).toMatch(/Add an extra bag/);
  });
});

describe("request body and backend messages", () => {
  it("builds the summary/hold body, with bags only when chosen", () => {
    const body = bookingBody(
      [{ flightId: "f1", cabinCategory: "Economy" }, { flightId: "f2", cabinCategory: "Economy" }],
      [passenger({ fullName: " Sara Hassan ", documentNumber: "a1234567", extraBags: 1, extraBaggageWeightKg: "20" }), passenger({ documentNumber: "B2" })],
    );
    expect(body).toEqual({
      outbound: { flightId: "f1", cabinCategory: "Economy" },
      returnFlight: { flightId: "f2", cabinCategory: "Economy" },
      passengers: [
        { fullName: "Sara Hassan", dateOfBirth: "1990-05-05", documentNumber: "A1234567", type: "Adult", extraBags: 1, extraBaggageWeightKg: 20 },
        { fullName: "Sara Hassan", dateOfBirth: "1990-05-05", documentNumber: "B2", type: "Adult" },
      ],
    });
  });

  it("finds the passenger the backend names", () => {
    expect(passengerIndexInMessage("Passenger 2 (Omar): at most 2 extra bag(s)")).toBe(1);
    expect(passengerIndexInMessage("Not enough Economy seats left on flight NA101")).toBeNull();
  });
});
