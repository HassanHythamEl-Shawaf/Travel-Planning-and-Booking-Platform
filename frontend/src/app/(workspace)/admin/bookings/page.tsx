import type { Metadata } from "next";

import { FilterForm } from "@/components/admin/filter-form";
import { UrlPagination } from "@/components/admin/url-pagination";
import { DataTable } from "@/components/ui/data-table";
import type { TableColumn } from "@/components/ui/data-table";
import { EmptyState } from "@/components/ui/states";
import { StatusBadge } from "@/components/ui/status-badge";
import type { BookingStatus } from "@/components/ui/status-badge";
import { serverApiRequest } from "@/lib/api/server";
import { apiQuery, formatDate, formatDateRange, formatMoney, pageParam, param } from "@/lib/admin/query";
import type { SearchParams } from "@/lib/admin/query";
import type { AdminBookingItem } from "@/lib/admin/bookings";
import type { Paginated } from "@/lib/admin/types";

export const metadata: Metadata = { title: "Bookings" };

const STATUSES: BookingStatus[] = ["Pending Payment", "Confirmed", "Cancelled", "Expired", "Completed"];

const columns: TableColumn<AdminBookingItem>[] = [
  { key: "ref", heading: "Reference", render: (b) => b.bookingReference ?? "—" },
  { key: "type", heading: "Type", render: (b) => (b.type === "flight" ? "Flight" : "Hotel") },
  {
    key: "user",
    heading: "User",
    render: (b) => (
      <>
        {b.userName ?? "Deleted user"}
        <br />
        <span className="field-hint">{b.userEmail ?? "—"}</span>
      </>
    ),
  },
  { key: "provider", heading: "Provider", render: (b) => b.providerName ?? "—" },
  { key: "dates", heading: "Travel dates", render: (b) => formatDateRange(b.startDate, b.endDate) },
  { key: "amount", heading: "Amount", render: (b) => formatMoney(b.totalPrice, b.currency) },
  {
    key: "status",
    heading: "Status",
    render: (b) =>
      STATUSES.includes(b.status as BookingStatus) ? <StatusBadge status={b.status as BookingStatus} /> : b.status,
  },
  { key: "created", heading: "Booked on", render: (b) => formatDate(b.createdAt) },
];

/** Dynamic SSR, read-only (ACC-17): all flight and hotel bookings with URL filters. */
export default async function BookingsPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const sp = await searchParams;
  const filters = { type: param(sp, "type"), status: param(sp, "status"), from: param(sp, "from"), to: param(sp, "to") };
  // A hand-edited URL can carry from > to; say so instead of letting the API answer 400.
  const badRange = Boolean(filters.from && filters.to && filters.from > filters.to);
  const result = badRange
    ? null
    : await serverApiRequest<Paginated<AdminBookingItem>>(`/admin/bookings${apiQuery(filters, pageParam(sp))}`);
  const filtered = Object.values(filters).some(Boolean);

  return (
    <div className="form-stack">
      <div className="page-heading">
        <div>
          <p className="eyebrow-small">Administration</p>
          <h1>Bookings</h1>
          <p>Read-only list of every flight and hotel booking, newest first.</p>
        </div>
      </div>
      <FilterForm
        values={filters}
        dateRange={["from", "to"]}
        fields={[
          {
            name: "type",
            label: "Type",
            type: "select",
            options: [
              { value: "", label: "Flights and hotels" },
              { value: "flight", label: "Flights" },
              { value: "hotel", label: "Hotels" },
            ],
          },
          {
            name: "status",
            label: "Status",
            type: "select",
            options: [{ value: "", label: "All statuses" }, ...STATUSES.map((s) => ({ value: s, label: s }))],
          },
          { name: "from", label: "Booked from", type: "date" },
          { name: "to", label: "Booked to", type: "date" },
        ]}
      />
      {!result ? (
        <EmptyState title="Check the dates" message="The end date must be on or after the start date." />
      ) : result.items.length === 0 ? (
        <EmptyState
          title={filtered ? "No bookings match these filters" : "No bookings yet"}
          message={filtered ? "Try other dates or clear the filters." : "Bookings appear here once travellers book."}
        />
      ) : (
        <>
          <DataTable columns={columns} rows={result.items} rowKey={(b) => `${b.type}-${b.id}`} />
          <UrlPagination page={result.page} totalPages={result.totalPages} query={filters} />
        </>
      )}
    </div>
  );
}
