import { apiUrl } from "@/lib/api/config";
import {
  HOTEL_SEARCH_DEFAULTS,
  hotelDetailsHref,
  readHotelSearchValues,
  validateHotelSearchCounts,
  validateHotelStayDates,
} from "@/lib/hotels/search";

export type HotelDetailsQuery = Record<string, string | string[] | undefined>;

export interface HotelProfile {
  _id: string;
  name: string;
  description: string;
  address: string;
  city: string;
  country: string;
  photos?: string[];
  amenities?: string[];
  starClass?: number;
  averageRating?: number;
  checkInTime?: string;
  checkOutTime?: string;
  houseRules?: string[];
  cancellationPolicy?: {
    description?: string;
    freeCancellationHours?: number;
    refundPercentageAfterDeadline?: number;
    cancellationTiers?: {
      daysBeforeCheckIn: number;
      refundPercentage: number;
    }[];
  };
}

export function hotelCityLabel(city: string | undefined): string {
  return (city ?? "")
    .split(/[-_\s]+/)
    .filter(Boolean)
    .map((part) => `${part[0].toLocaleUpperCase()}${part.slice(1)}`)
    .join(" ");
}

const generatedCutoff = /^Free cancellation up to \d+(?:\.\d+)?(?:e[+-]?\d+)? hours before check-in\.$/i;
const generatedRefund = /^\d+(?:\.\d+)?(?:e[+-]?\d+)?% refund after the free cancellation deadline\.$/i;

export function hotelCancellationNotes(policy: HotelProfile["cancellationPolicy"]): string {
  // Structured values replace the known generated lines. Keep custom notes verbatim.
  return (policy?.description ?? "").split(/\r?\n/).filter((line) => {
    const text = line.trim();
    return !(policy?.freeCancellationHours != null && generatedCutoff.test(text))
      && !(policy?.refundPercentageAfterDeadline != null && generatedRefund.test(text));
  }).join("\n").trim();
}

export interface AvailableHotelRoom {
  _id: string;
  name: string;
  type: string;
  beds: number;
  occupancy?: { maxAdults?: number; maxChildren?: number };
  pricePerNight: number;
  totalStayPrice: number;
}

export interface HotelAvailability {
  hotelId: string;
  checkIn: string;
  checkOut: string;
  nights: number;
  rooms: AvailableHotelRoom[];
}

export interface HotelStayValues {
  checkIn: string;
  checkOut: string;
  guests: string;
  rooms: string;
}

export type HotelStayErrors = Partial<Record<keyof HotelStayValues, string>>;

export interface HotelBookingSelection {
  hotelId: string;
  checkIn: string;
  checkOut: string;
  guests: number;
  rooms: number;
  roomIds: string[];
}

// QuoteHotelBookingDto caps the number of rooms in one reservation.
export const MAX_ROOMS_PER_BOOKING = 10;
export const HOTEL_ID_PATTERN = /^[a-f\d]{24}$/i;

export function readHotelStay(raw: Record<string, unknown>): HotelStayValues {
  const { checkIn = "", checkOut = "", guests = HOTEL_SEARCH_DEFAULTS.guests, rooms = HOTEL_SEARCH_DEFAULTS.rooms } =
    readHotelSearchValues(raw);
  return { checkIn, checkOut, guests, rooms };
}

export function validateHotelStay(values: HotelStayValues, today: string): HotelStayErrors {
  const errors = {
    ...validateHotelStayDates(values, today),
    ...validateHotelSearchCounts(values.guests, values.rooms),
  };
  if (!errors.rooms && Number(values.rooms) > MAX_ROOMS_PER_BOOKING) {
    errors.rooms = `Choose up to ${MAX_ROOMS_PER_BOOKING} rooms per booking.`;
  }
  return errors;
}

export function readSelectedHotelRoomIds(raw: HotelDetailsQuery["roomId"]): string[] {
  const ids = typeof raw === "string" ? [raw] : raw ?? [];
  return [...new Set(ids.filter((id) => HOTEL_ID_PATTERN.test(id)).map((id) => id.toLowerCase()))]
    .slice(0, MAX_ROOMS_PER_BOOKING);
}

export function roomCapacity({ occupancy }: AvailableHotelRoom) {
  return (occupancy?.maxAdults ?? 0) + (occupancy?.maxChildren ?? 0);
}

export function selectedHotelRoomTotal(rooms: AvailableHotelRoom[]) {
  return rooms.reduce((cents, room) => cents + Math.round(room.totalStayPrice * 100), 0) / 100;
}

function selectionQuery({ hotelId, checkIn, checkOut, guests, rooms, roomIds }: HotelBookingSelection) {
  const query = new URLSearchParams({ hotelId, checkIn, checkOut, guests: String(guests), rooms: String(rooms) });
  for (const id of roomIds) query.append("roomId", id);
  return query;
}

export function hotelSelectionReturnHref(selection: HotelBookingSelection) {
  const query = selectionQuery(selection);
  query.delete("hotelId");
  return `${hotelDetailsHref(selection.hotelId, {})}?${query}#available-rooms`;
}

export function hotelBookingHref(bookingPath: string, selection: HotelBookingSelection) {
  if (!bookingPath.startsWith("/")) return undefined;
  const base = "https://wayfarer.invalid";
  try {
    const url = new URL(bookingPath, base);
    if (url.origin !== base) return undefined;
    url.search = selectionQuery(selection).toString();
    return `${url.pathname}${url.search}${url.hash}`;
  } catch {
    return undefined;
  }
}

export function hotelManagedPhotoFileName(photo: string): string | undefined {
  return /^\/api\/uploads\/([a-z\d][a-z\d_.-]*)$/i.exec(photo)?.[1];
}

export function hotelPhotoSrc(photo: string): string | undefined {
  const fileName = hotelManagedPhotoFileName(photo);
  if (fileName) return apiUrl(`/uploads/${fileName}`);
  try {
    const url = new URL(photo);
    if ((url.protocol === "http:" || url.protocol === "https:") && !url.username && !url.password) {
      return url.toString();
    }
  } catch {
    return undefined;
  }
}
