"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";

import { Pagination } from "@/components/ui/pagination";
import { REVIEWS_PAGE_PARAM } from "@/lib/hotel-bookings/reviews";

/**
 * Changes only the reviews page in the URL (?reviewsPage=), keeping the rest of
 * the hotel page's query (dates, guests), so the server renders the next page.
 */
export function ReviewsPagination({ page, totalPages }: { page: number; totalPages: number }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();

  return (
    <Pagination
      page={page}
      totalPages={totalPages}
      onPageChange={(next) => {
        const query = new URLSearchParams(params.toString());
        if (next > 1) query.set(REVIEWS_PAGE_PARAM, String(next));
        else query.delete(REVIEWS_PAGE_PARAM);
        const search = query.toString();
        router.push(search ? `${pathname}?${search}` : pathname, { scroll: false });
      }}
    />
  );
}
