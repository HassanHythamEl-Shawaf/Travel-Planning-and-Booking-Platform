"use client";

import { useRouter } from "next/navigation";

import { Pagination } from "@/components/ui/pagination";
import { moderatorReservationsHref, type ReservationFilters } from "@/lib/hotel-bookings/moderator";

/** Moves between pages by URL, keeping the filters, so the server renders each page. */
export function HotelReservationsPagination({
  filters,
  page,
  totalPages,
}: {
  filters: ReservationFilters;
  page: number;
  totalPages: number;
}) {
  const router = useRouter();
  return (
    <Pagination
      page={page}
      totalPages={totalPages}
      onPageChange={(next) => router.push(moderatorReservationsHref(filters, next))}
    />
  );
}
