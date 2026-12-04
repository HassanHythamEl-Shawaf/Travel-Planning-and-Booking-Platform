// Hotel and flight lookups from an itinerary (ITN-25, ITN-26), on top of
// the Milestone 1 endpoints GET /itineraries/:id/hotels and
// GET /itineraries/:id/flights/airports.

import type { CityGroup, Itinerary, Paginated } from "./types";

export const MAX_GUESTS = 50;
export const MAX_ROOMS = 20;

export interface HotelStay {
  group: number;
  cityId: string;
  cityName: string;
  checkIn: string;
  checkOut: string;
  nights: number;
  guests: number;
  rooms: number;
}

export interface LookupHotel {
  id: string;
  name: string;
  address: string;
  city: string;
  country: string;
  averageRating: number;
  photos: string[];
  startingPrice: number;
  availableRoomCount: number;
  rooms: { id: string; name: string; pricePerNight: number; maxAdults: number; maxChildren: number }[];
}

export type HotelLookup = Paginated<LookupHotel> & { stay: HotelStay };

export interface ArrivalAirports {
  cityId: string;
  cityName: string;
  airports: { code: string; name: string }[];
}

export interface HotelQuery {
  group: string;
  guests: string;
  rooms: string;
}

export type HotelQueryErrors = Partial<Record<keyof HotelQuery, string>>;

const WHOLE = /^\d{1,3}$/;

/** ITN-25 / HTL-11: a city group, 1 to 50 guests, 1 to 20 rooms (default 1), not more rooms than guests. */
export function validateHotelQuery(query: HotelQuery, groups: CityGroup[]): HotelQueryErrors {
  const errors: HotelQueryErrors = {};
  const group = Number(query.group);
  if (!WHOLE.test(query.group) || group < 1 || group > groups.length) {
    errors.group = "Choose one of the itinerary's city groups.";
  }
  const guests = Number(query.guests);
  if (!WHOLE.test(query.guests) || guests < 1 || guests > MAX_GUESTS) {
    errors.guests = `Enter 1 to ${MAX_GUESTS} guests.`;
  }
  const rooms = Number(query.rooms);
  if (!WHOLE.test(query.rooms) || rooms < 1 || rooms > MAX_ROOMS) {
    errors.rooms = `Enter 1 to ${MAX_ROOMS} rooms.`;
  } else if (!errors.guests && rooms > guests) {
    errors.rooms = "You can't book more rooms than guests.";
  }
  return errors;
}

/** "1 · Cairo · 20 Dec – 22 Dec" style label for a city group (group numbers start at 1). */
export function groupLabel(group: CityGroup, index: number): string {
  const days =
    group.firstDayNumber === group.lastDayNumber
      ? `day ${group.firstDayNumber}`
      : `days ${group.firstDayNumber}–${group.lastDayNumber}`;
  return `${index + 1}. ${group.cityName ?? group.cityId} (${days})`;
}

/**
 * ITN-26: the values to prefill in the shared FlightSearchPanel: arrival at
 * an airport of day 1's city, outbound on the start date and, for a round
 * trip, return on the last day's date.
 */
export function flightPrefill(
  itinerary: Pick<Itinerary, "startDate" | "endDate">,
  arrivalAirportCode: string,
): Record<string, string> {
  const values: Record<string, string> = {
    arrivalAirportCode,
    tripType: "one-way",
    adults: "1",
  };
  if (itinerary.startDate) values.departureDate = itinerary.startDate;
  if (itinerary.endDate && itinerary.endDate !== itinerary.startDate) {
    values.returnDate = itinerary.endDate;
  }
  return values;
}

/** A link to the flight search for one arrival airport, dates prefilled. */
export function flightSearchHref(
  itinerary: Pick<Itinerary, "startDate" | "endDate">,
  arrivalAirportCode: string,
  departureAirportCode?: string,
): string {
  const params = new URLSearchParams(flightPrefill(itinerary, arrivalAirportCode));
  if (departureAirportCode) params.set("departureAirportCode", departureAirportCode);
  return `/flights?${params}`;
}
