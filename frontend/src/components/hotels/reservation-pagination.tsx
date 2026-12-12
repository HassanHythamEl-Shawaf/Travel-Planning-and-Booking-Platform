"use client";

import { useRouter } from "next/navigation";

import { Pagination } from "@/components/ui/pagination";
import type { HotelBookingGroup } from "@/lib/hotel-bookings/types";
import { reservationsHref } from "@/lib/hotel-bookings/view";

/** Moves between pages by URL, so the server renders each page. */
export function ReservationPagination({
  group,
  page,
  totalPages,
}: {
  group: HotelBookingGroup;
  page: number;
  totalPages: number;
}) {
  const router = useRouter();
  return (
    <Pagination
      page={page}
      totalPages={totalPages}
      onPageChange={(next) => router.push(reservationsHref(group, next))}
    />
  );
}
