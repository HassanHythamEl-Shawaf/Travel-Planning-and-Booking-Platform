import type { BookingStatus } from "@/components/ui/status-badge";
import type {
  CancellationPolicy,
  HotelBookingGroup,
  HotelBookingSummary,
} from "./types";

export const RESERVATIONS_PATH = "/dashboard/hotel-reservations";

/** Hotel search, as linked from the app shell ("Stays"). */
export const HOTEL_SEARCH_PATH = "/hotels";

export const GROUPS: HotelBookingGroup[] = ["upcoming", "past", "cancelled"];

export const GROUP_LABELS: Record<HotelBookingGroup, string> = {
  upcoming: "Upcoming",
  past: "Past",
  cancelled: "Cancelled",
};

export const EMPTY_COPY: Record<
  HotelBookingGroup,
  { title: string; message: string }
> = {
  upcoming: {
    title: "No upcoming reservations",
    message: "When you book a hotel, your reservation will appear here.",
  },
  past: {
    title: "No past reservations",
    message: "Completed stays will appear here, where you can review them.",
  },
  cancelled: {
    title: "No cancelled reservations",
    message: "Cancelled and expired reservations will appear here.",
  },
};

/** Unknown or missing groups fall back to Upcoming. */
export function parseGroup(
  value: string | string[] | undefined,
): HotelBookingGroup {
  return typeof value === "string" && (GROUPS as string[]).includes(value)
    ? (value as HotelBookingGroup)
    : "upcoming";
}

/** A positive whole page number; anything else is page 1. */
export function parsePage(value: string | string[] | undefined): number {
  if (typeof value !== "string" || !/^[1-9]\d{0,5}$/.test(value)) return 1;
  return Number(value);
}

export const isObjectId = (value: string): boolean =>
  /^[0-9a-f]{24}$/i.test(value);

export function reservationsHref(group: HotelBookingGroup, page = 1): string {
  return page > 1
    ? `${RESERVATIONS_PATH}?group=${group}&page=${page}`
    : `${RESERVATIONS_PATH}?group=${group}`;
}

export function reservationHref(bookingId: string): string {
  return `${RESERVATIONS_PATH}/${bookingId}`;
}

/** HTL-17: where checkout (Person 7) sends the traveller after paying. */
export function confirmationHref(bookingId: string): string {
  return `${reservationHref(bookingId)}/confirmation`;
}

const DATE = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});
const DATE_TIME = new Intl.DateTimeFormat("en-GB", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "UTC",
});

/** "2026-12-20" -> "20 Dec 2026" (a calendar date, never shifted by time zone). */
export function formatDate(isoDate: string): string {
  const date = new Date(`${isoDate.slice(0, 10)}T00:00:00Z`);
  return Number.isNaN(date.getTime()) ? isoDate : DATE.format(date);
}

/** An instant, shown in UTC so server and browser always agree. */
export function formatDateTimeUtc(iso: string): string {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? iso : `${DATE_TIME.format(date)} UTC`;
}

export function formatMoney(amount: number, currency: string): string {
  try {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency,
    }).format(amount);
  } catch {
    return `${amount.toFixed(2)} ${currency}`;
  }
}

const plural = (count: number, word: string): string =>
  `${count} ${word}${count === 1 ? "" : "s"}`;

export function nightsLabel(nights: number): string {
  return plural(nights, "night");
}

export function guestsLabel(guests: { adults: number; children: number }): string {
  const adults = plural(guests.adults, "adult");
  return guests.children > 0
    ? `${adults}, ${plural(guests.children, "child").replace("childs", "children")}`
    : adults;
}

export function stayLabel(booking: { checkIn: string; checkOut: string }): string {
  return `${formatDate(booking.checkIn)} – ${formatDate(booking.checkOut)}`;
}

/** The room names with a count, e.g. "2 rooms: Deluxe, Suite". */
export function roomsLabel(rooms: { roomName: string }[]): string {
  const names = rooms.map((room) => room.roomName).join(", ");
  return rooms.length === 1 ? names : `${plural(rooms.length, "room")}: ${names}`;
}

/** Children as ages, e.g. "2 adults, 2 children (ages 4, 9)". */
export function roomGuestsLabel(room: {
  adults: number;
  childrenAges: number[];
}): string {
  const base = guestsLabel({ adults: room.adults, children: room.childrenAges.length });
  return room.childrenAges.length > 0
    ? `${base} (ages ${room.childrenAges.join(", ")})`
    : base;
}

type Holdable = Pick<HotelBookingSummary, "status" | "holdExpiresAt">;

/** Pending Payment with a hold that is still running: the guest can still pay. */
export function holdIsActive(booking: Holdable, now: Date): boolean {
  return (
    booking.status === "Pending Payment" &&
    booking.holdExpiresAt !== null &&
    Date.parse(booking.holdExpiresAt) > now.getTime()
  );
}

/**
 * A Pending Payment booking whose hold has run out is shown as Expired, even
 * before the backend's expiry job has marked it.
 */
export function effectiveStatus(booking: Holdable, now: Date): BookingStatus {
  if (
    booking.status === "Pending Payment" &&
    booking.holdExpiresAt !== null &&
    Date.parse(booking.holdExpiresAt) <= now.getTime()
  ) {
    return "Expired";
  }
  return booking.status;
}

export function checkoutHref(bookingId: string): string {
  return `/checkout/hotel/${bookingId}`;
}

/**
 * The HTL-10 tiers as one line per range, highest threshold first, e.g.
 * "7–29 days before check-in: 50% refund". Below the lowest tier the refund
 * is 0% (FLT-09 selection rule).
 */
export function refundTerms(policy: CancellationPolicy | null): string[] {
  if (!policy) {
    return ["The hotel’s cancellation terms were not recorded for this reservation."];
  }
  // The backend does not send tiers yet (it still uses a free-cancellation window).
  if (!Array.isArray(policy.tiers)) {
    return ["The hotel’s refund tiers are not available for this reservation yet."];
  }
  const tiers = [...policy.tiers].sort(
    (a, b) => b.daysBeforeCheckIn - a.daysBeforeCheckIn,
  );
  if (tiers.length === 0) return ["No refund if cancelled."];

  const refund = (percentage: number) =>
    percentage === 0 ? "no refund" : `${percentage}% refund`;
  const lines = tiers.map((tier, index) => {
    const days = tier.daysBeforeCheckIn;
    if (index === 0) {
      return days === 0
        ? `Any time before check-in: ${refund(tier.refundPercentage)}`
        : `${plural(days, "day")} or more before check-in: ${refund(tier.refundPercentage)}`;
    }
    const upper = tiers[index - 1].daysBeforeCheckIn - 1;
    const range =
      days === 0
        ? `Less than ${plural(upper + 1, "day")}`
        : days === upper
          ? plural(days, "day")
          : `${days}–${upper} days`;
    return `${range} before check-in: ${refund(tier.refundPercentage)}`;
  });

  const lowest = tiers[tiers.length - 1].daysBeforeCheckIn;
  if (lowest > 0) {
    lines.push(`Less than ${plural(lowest, "day")} before check-in: no refund`);
  }
  return lines;
}
