import "server-only";

import { serverApiRequest } from "@/lib/api/server";
import type {
  AvailableRooms,
  HotelBookingDetails,
  HotelBookingGroup,
  HotelBookingList,
  HotelProfile,
} from "./types";

/** Public; a missing or deactivated hotel is a 404 (notFound()). */
export function getHotel(hotelId: string): Promise<HotelProfile> {
  return serverApiRequest<HotelProfile>(`/hotels/${hotelId}`);
}

/** Public: the rooms still free for the whole stay (HTL-15). */
export function getAvailableRooms(
  hotelId: string,
  checkIn: string,
  checkOut: string,
): Promise<AvailableRooms> {
  const query = new URLSearchParams({ checkIn, checkOut });
  return serverApiRequest<AvailableRooms>(`/hotels/${hotelId}/rooms/available?${query}`);
}

export function getHotelBookings(
  group: HotelBookingGroup,
  page: number,
): Promise<HotelBookingList> {
  const query = new URLSearchParams({ group, page: String(page) });
  return serverApiRequest<HotelBookingList>(`/hotel-bookings?${query}`);
}

export function getHotelBooking(id: string): Promise<HotelBookingDetails> {
  return serverApiRequest<HotelBookingDetails>(`/hotel-bookings/${id}`);
}
