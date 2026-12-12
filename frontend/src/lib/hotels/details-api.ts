import "server-only";

import { notFound } from "next/navigation";
import { cache } from "react";

import { ApiError } from "@/lib/api/errors";
import { serverApiRequest } from "@/lib/api/server";
import { HOTEL_ID_PATTERN, type HotelAvailability, type HotelProfile, type HotelStayValues } from "./details";

export const getHotelProfile = cache(async (id: string) => {
  if (!HOTEL_ID_PATTERN.test(id)) notFound();
  return serverApiRequest<HotelProfile>(`/hotels/${id}`);
});

export async function getHotelAvailability(id: string, { checkIn, checkOut }: HotelStayValues) {
  const query = new URLSearchParams({ checkIn, checkOut });
  try {
    const availability = await serverApiRequest<HotelAvailability>(`/hotels/${id}/rooms/available?${query}`);
    return { availability };
  } catch (error) {
    if (error instanceof ApiError && error.status === 400) return { message: error.message };
    if ((error instanceof ApiError && error.status >= 500) || error instanceof TypeError) {
      return { message: "Please try checking availability again in a moment." };
    }
    throw error;
  }
}
