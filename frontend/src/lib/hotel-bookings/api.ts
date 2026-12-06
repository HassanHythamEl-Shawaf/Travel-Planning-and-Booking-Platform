import "server-only";

import { serverApiRequest } from "@/lib/api/server";
import type {
  AvailableRooms,
  HotelBookingDetails,
  HotelBookingGroup,
  HotelBookingList,
  HotelProfile,
  HotelReservationList,
  HotelReviewList,
  ModeratorAssignment,
} from "./types";
import { reservationQuery, type ReservationFilters } from "./moderator";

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

export function getModeratorAssignment(): Promise<ModeratorAssignment> {
  return serverApiRequest<ModeratorAssignment>("/moderator/assignment");
}

/** HTL-22: the assigned hotel's reservations, newest check-in first, 10 per page. */
export function getHotelReservations(
  hotelId: string,
  filters: ReservationFilters,
  page: number,
): Promise<HotelReservationList> {
  const query = reservationQuery(filters);
  query.set("page", String(page));
  return serverApiRequest<HotelReservationList>(`/hotels/${hotelId}/reservations?${query}`);
}

/** HTL-24: public; a missing or deactivated hotel is a 404 (notFound()). */
export function getHotelReviews(hotelId: string, page: number): Promise<HotelReviewList> {
  return serverApiRequest<HotelReviewList>(`/hotels/${hotelId}/reviews?page=${page}`);
}
