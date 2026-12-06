import "server-only";

import { serverApiRequest } from "@/lib/api/server";
import type {
  HotelBookingDetails,
  HotelBookingGroup,
  HotelBookingList,
} from "./types";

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
