import type { BookingStatus } from "@/components/ui/status-badge";

import { isRealDate } from "./selection";
import type { PageQuery } from "./types";
import { parsePage } from "./view";

/** HTL-22: the hotel moderator's reservations page. Person 5's dashboard links here. */
export const MODERATOR_RESERVATIONS_PATH = "/moderator/hotel-reservations";

export const RESERVATION_STATUSES: BookingStatus[] = [
  "Pending Payment",
  "Confirmed",
  "Completed",
  "Expired",
  "Cancelled",
];

/** The backend's optional filters: status, and a check-in date range (inclusive). */
export interface ReservationFilters {
  status?: BookingStatus;
  from?: string;
  to?: string;
}

export interface ParsedReservationQuery {
  filters: ReservationFilters;
  page: number;
  /** What the user typed, to put back in the form. */
  values: { from: string; to: string };
  errors: { from?: string; to?: string };
}

export function parseReservationQuery(raw: PageQuery): ParsedReservationQuery {
  const text = (value: string | string[] | undefined) => (typeof value === "string" ? value.trim() : "");
  const status = text(raw.status);
  const values = { from: text(raw.from), to: text(raw.to) };
  const errors: ParsedReservationQuery["errors"] = {};

  if (values.from && !isRealDate(values.from)) errors.from = "Enter a real date.";
  if (values.to && !isRealDate(values.to)) errors.to = "Enter a real date.";
  // Same rule as the backend: "from" must be earlier than "to".
  if (!errors.from && !errors.to && values.from && values.to && values.from >= values.to) {
    errors.to = "Choose a date after the “from” date.";
  }

  return {
    filters: {
      status: (RESERVATION_STATUSES as string[]).includes(status) ? (status as BookingStatus) : undefined,
      from: values.from && !errors.from ? values.from : undefined,
      to: values.to && !errors.to ? values.to : undefined,
    },
    page: parsePage(raw.page),
    values,
    errors,
  };
}

export function hasActiveFilters(filters: ReservationFilters): boolean {
  return Boolean(filters.status || filters.from || filters.to);
}

/** The query string the backend and this page share, e.g. "status=Confirmed&page=2". */
export function reservationQuery(filters: ReservationFilters, page = 1): URLSearchParams {
  const query = new URLSearchParams();
  if (filters.status) query.set("status", filters.status);
  if (filters.from) query.set("from", filters.from);
  if (filters.to) query.set("to", filters.to);
  if (page > 1) query.set("page", String(page));
  return query;
}

export function moderatorReservationsHref(filters: ReservationFilters, page = 1): string {
  const query = reservationQuery(filters, page).toString();
  return query ? `${MODERATOR_RESERVATIONS_PATH}?${query}` : MODERATOR_RESERVATIONS_PATH;
}
