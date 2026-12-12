import Link from "next/link";

import type { HotelBookingGroup } from "@/lib/hotel-bookings/types";
import { GROUP_LABELS, GROUPS, reservationsHref } from "@/lib/hotel-bookings/view";

import styles from "./reservation-tabs.module.css";

/** Upcoming / Past / Cancelled as links, so each tab is a server-rendered URL. */
export function ReservationTabs({
  active,
  counts,
}: {
  active: HotelBookingGroup;
  counts: Record<HotelBookingGroup, number>;
}) {
  return (
    <nav className={styles.tabs} aria-label="Reservation groups">
      {GROUPS.map((group) => {
        const current = group === active;
        return (
          <Link
            key={group}
            href={reservationsHref(group)}
            className={current ? `${styles.tab} ${styles.active}` : styles.tab}
            aria-current={current ? "page" : undefined}
          >
            {GROUP_LABELS[group]}{" "}
            <span className={styles.count}>{counts[group]}</span>
          </Link>
        );
      })}
    </nav>
  );
}
