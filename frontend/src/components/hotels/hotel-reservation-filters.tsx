import Link from "next/link";

import { Button } from "@/components/ui/button";
import { SelectField, TextField } from "@/components/ui/text-field";
import {
  MODERATOR_RESERVATIONS_PATH,
  RESERVATION_STATUSES,
  type ParsedReservationQuery,
} from "@/lib/hotel-bookings/moderator";

/**
 * A plain GET form: applying the filters loads the page again with them in the
 * URL, so the server renders the filtered list (no client code needed).
 */
export function HotelReservationFilters({ query }: { query: ParsedReservationQuery }) {
  return (
    <form
      className="panel form-stack"
      method="get"
      action={MODERATOR_RESERVATIONS_PATH}
      aria-label="Filter reservations"
    >
      <div className="form-grid">
        <SelectField label="Status" name="status" id="filter-status" defaultValue={query.filters.status ?? ""}>
          <option value="">All statuses</option>
          {RESERVATION_STATUSES.map((status) => (
            <option key={status} value={status}>
              {status}
            </option>
          ))}
        </SelectField>
        <TextField
          label="Check-in from"
          name="from"
          id="filter-from"
          type="date"
          defaultValue={query.values.from}
          error={query.errors.from}
        />
        <TextField
          label="Check-in to"
          name="to"
          id="filter-to"
          type="date"
          defaultValue={query.values.to}
          error={query.errors.to}
        />
      </div>
      <div className="field-actions">
        <Button type="submit">Apply filters</Button>
        <Link className="text-link" href={MODERATOR_RESERVATIONS_PATH}>
          Clear filters
        </Link>
      </div>
    </form>
  );
}
