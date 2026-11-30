"use client";

import { usePathname, useRouter } from "next/navigation";

import { Pagination } from "@/components/ui/pagination";

/** The kit's Pagination, driving ?page= while keeping the current filters. */
export function UrlPagination({
  page,
  totalPages,
  query,
}: {
  page: number;
  totalPages: number;
  query: Record<string, string>;
}) {
  const router = useRouter();
  const pathname = usePathname();

  return (
    <Pagination
      page={page}
      totalPages={totalPages}
      onPageChange={(next) => {
        const params = new URLSearchParams(
          Object.entries(query).filter(([key, value]) => key !== "page" && value),
        );
        if (next > 1) params.set("page", String(next));
        const text = params.toString();
        router.push(text ? `${pathname}?${text}` : pathname);
      }}
    />
  );
}
