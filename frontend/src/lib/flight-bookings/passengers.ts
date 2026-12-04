import type {
  BookingSegment,
  CreateFlightBookingBody,
  FlightSelection,
  PassengerType,
} from "@/lib/flight-bookings/types";

/**
 * Passenger and baggage rules for the booking form (FLT-12, FLT-19, FLT-08).
 * They mirror the backend so mistakes show up early, but the backend stays
 * the authority: it checks everything again on every request.
 */

export const NAME_MAX = 100;
const DOCUMENT_PATTERN = /^[A-Za-z0-9]{3,30}$/;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export interface PassengerDraft {
  type: PassengerType;
  fullName: string;
  dateOfBirth: string;
  documentNumber: string;
  extraBags: number;
  /** Kept as text while typing; parsed on submit. */
  extraBaggageWeightKg: string;
}

export type PassengerErrors = Partial<
  Record<"fullName" | "dateOfBirth" | "documentNumber" | "extraBags" | "extraBaggageWeightKg", string>
>;

export interface PartyCounts {
  adults: number;
  children: number;
  infants: number;
}

/** One empty block per traveller, adults first, as counted in search. */
export function emptyPassengers({ adults, children, infants }: PartyCounts): PassengerDraft[] {
  const blank = (type: PassengerType): PassengerDraft => ({
    type, fullName: "", dateOfBirth: "", documentNumber: "", extraBags: 0, extraBaggageWeightKg: "",
  });
  return [
    ...Array.from({ length: adults }, () => blank("Adult")),
    ...Array.from({ length: children }, () => blank("Child")),
    ...Array.from({ length: infants }, () => blank("Infant")),
  ];
}

/**
 * Whole years on the travel date, counted like the backend: the birthday
 * counts on the day itself, and 29 February birthdays move to 1 March.
 * Null when the date is invalid or after the travel date.
 */
export function ageOnDate(dateOfBirth: string, travelDate: string): number | null {
  if (!DATE_PATTERN.test(dateOfBirth) || !DATE_PATTERN.test(travelDate)) return null;
  const [by, bm, bd] = dateOfBirth.split("-").map(Number);
  const [ty, tm, td] = travelDate.split("-").map(Number);
  const birth = new Date(Date.UTC(by, bm - 1, bd));
  if (birth.getUTCFullYear() !== by || birth.getUTCMonth() !== bm - 1 || birth.getUTCDate() !== bd) {
    return null;
  }
  if (dateOfBirth > travelDate) return null;
  const beforeBirthday = tm < bm || (tm === bm && td < bd);
  return ty - by - (beforeBirthday ? 1 : 0);
}

/** FLT-12: adult 12+, child 2–11, infant under 2. */
export function typeForAge(age: number): PassengerType {
  if (age >= 12) return "Adult";
  if (age >= 2) return "Child";
  return "Infant";
}

export const TYPE_HINT: Record<PassengerType, string> = {
  Adult: "12 or older on the day of travel",
  Child: "2 to 11 years old on the day of travel",
  Infant: "Under 2 on the day of travel. Travels on an adult's lap and pays 10% of the fare.",
};

/** Field errors for the passengers step, by passenger index. */
export function validatePassengers(
  passengers: PassengerDraft[],
  travelDate: string,
): PassengerErrors[] {
  const documents = passengers.map((p) => p.documentNumber.trim().toUpperCase());
  return passengers.map((passenger, index) => {
    const errors: PassengerErrors = {};
    const name = passenger.fullName.trim();
    if (!name) errors.fullName = "Enter the full name as shown on the passport or ID.";
    else if (name.length > NAME_MAX) errors.fullName = `Use at most ${NAME_MAX} characters.`;

    if (!passenger.dateOfBirth) {
      errors.dateOfBirth = "Enter the date of birth.";
    } else {
      const age = ageOnDate(passenger.dateOfBirth, travelDate);
      if (age === null) {
        errors.dateOfBirth = "Enter a real date of birth on or before the travel date.";
      } else if (typeForAge(age) !== passenger.type) {
        errors.dateOfBirth = `This passenger is ${age} on the travel date, which makes them ${article(typeForAge(age))} ${typeForAge(age).toLowerCase()}, not ${article(passenger.type)} ${passenger.type.toLowerCase()}. Change the passenger counts in search if needed.`;
      }
    }

    const document = documents[index];
    if (!document) errors.documentNumber = "Enter the passport or ID number.";
    else if (!DOCUMENT_PATTERN.test(document)) errors.documentNumber = "Use 3 to 30 letters or digits, without spaces.";
    else if (documents.indexOf(document) !== index) errors.documentNumber = "Each passenger needs their own passport or ID number.";
    return errors;
  });
}

/** The tightest extra-bag rule across the trip's flights (FLT-08). */
export function baggageLimits(segments: BookingSegment[]) {
  return {
    maxBags: Math.min(...segments.map((s) => s.maxExtraBagsPerPassenger)),
    maxWeightPerBagKg: Math.min(...segments.map((s) => s.maxWeightPerBagKg)),
    /** Extra bags are charged on every flight of the trip. */
    pricePerBagForTrip: segments.reduce((sum, s) => sum + s.pricePerExtraBag, 0),
  };
}

/** Field errors for the extra baggage step. */
export function validateBaggage(
  passengers: PassengerDraft[],
  limits: ReturnType<typeof baggageLimits>,
): PassengerErrors[] {
  return passengers.map((passenger) => {
    const errors: PassengerErrors = {};
    const bags = passenger.extraBags;
    const weightText = passenger.extraBaggageWeightKg.trim();
    if (bags > limits.maxBags) errors.extraBags = `At most ${limits.maxBags} extra bag(s) per passenger.`;
    if (bags === 0) {
      if (weightText && Number(weightText) > 0) errors.extraBaggageWeightKg = "Add an extra bag first, or clear the weight.";
      return errors;
    }
    const weight = Number(weightText);
    const max = bags * limits.maxWeightPerBagKg;
    if (!weightText) errors.extraBaggageWeightKg = "Enter the total weight of the extra bags.";
    else if (!Number.isFinite(weight) || weight <= 0) errors.extraBaggageWeightKg = "Enter a weight above 0 kg.";
    else if (Math.round(weight * 10) !== weight * 10) errors.extraBaggageWeightKg = "Use at most one decimal place.";
    else if (weight > max) errors.extraBaggageWeightKg = `${bags} extra bag(s) can weigh at most ${max} kg in total.`;
    return errors;
  });
}

export function hasErrors(errors: PassengerErrors[]): boolean {
  return errors.some((e) => Object.keys(e).length > 0);
}

/** Request body for the summary and the hold. */
export function bookingBody(
  segments: FlightSelection[],
  passengers: PassengerDraft[],
): CreateFlightBookingBody {
  const [outbound, returnFlight] = segments;
  return {
    outbound,
    ...(returnFlight && { returnFlight }),
    passengers: passengers.map((p) => ({
      fullName: p.fullName.trim(),
      dateOfBirth: p.dateOfBirth,
      documentNumber: p.documentNumber.trim().toUpperCase(),
      type: p.type,
      ...(p.extraBags > 0 && {
        extraBags: p.extraBags,
        extraBaggageWeightKg: Number(p.extraBaggageWeightKg),
      }),
    })),
  };
}

/**
 * The backend names the passenger it rejects ("Passenger 2 (Omar): …").
 * Returns that passenger's index, or null for booking-wide messages.
 */
export function passengerIndexInMessage(message: string): number | null {
  const match = /^Passenger (\d+)\b/.exec(message);
  return match ? Number(match[1]) - 1 : null;
}

function article(type: PassengerType): string {
  return type === "Adult" || type === "Infant" ? "an" : "a";
}
