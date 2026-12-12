import type { Metadata } from "next";

import { FilterForm } from "@/components/admin/filter-form";
import { UrlPagination } from "@/components/admin/url-pagination";
import { DataTable } from "@/components/ui/data-table";
import type { TableColumn } from "@/components/ui/data-table";
import { EmptyState } from "@/components/ui/states";
import { serverApiRequest } from "@/lib/api/server";
import { AUDIT_ACTIONS, AUDIT_TARGETS, actionLabel, detailLines } from "@/lib/admin/audit";
import type { AuditLogItem } from "@/lib/admin/audit";
import { apiQuery, formatDateTime, pageParam, param } from "@/lib/admin/query";
import type { SearchParams } from "@/lib/admin/query";
import type { Paginated } from "@/lib/admin/types";

export const metadata: Metadata = { title: "Audit log" };

const columns: TableColumn<AuditLogItem>[] = [
  { key: "when", heading: "When", render: (l) => formatDateTime(l.createdAt) },
  { key: "admin", heading: "Admin", render: (l) => l.actorName ?? "Deleted user" },
  { key: "action", heading: "Action", render: (l) => <span className="status-badge status-completed">{actionLabel(l.action)}</span> },
  { key: "target", heading: "Target", render: (l) => `${l.targetType} · ${l.targetId}` },
  {
    key: "details",
    heading: "Details",
    render: (l) => {
      const lines = detailLines(l.details);
      return lines.length === 0 ? (
        "—"
      ) : (
        <dl className="m-0 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 whitespace-normal">
          {lines.map(([label, value]) => (
            <div className="contents" key={label}>
              <dt className="font-bold">{label}</dt>
              <dd className="m-0">{value}</dd>
            </div>
          ))}
        </dl>
      );
    },
  },
];

/** Dynamic SSR (GEN-07): every admin action, newest first, filters in the URL. */
export default async function AuditLogPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const sp = await searchParams;
  const filters = { action: param(sp, "action"), targetType: param(sp, "targetType"), from: param(sp, "from"), to: param(sp, "to") };
  const badRange = Boolean(filters.from && filters.to && filters.from > filters.to);
  const result = badRange
    ? null
    : await serverApiRequest<Paginated<AuditLogItem>>(`/admin/audit-logs${apiQuery(filters, pageParam(sp))}`);
  const filtered = Object.values(filters).some(Boolean);

  return (
    <div className="form-stack">
      <div className="page-heading">
        <div>
          <p className="eyebrow-small">Administration</p>
          <h1>Audit log</h1>
          <p>Every administrator action, newest first. Entries can’t be changed.</p>
        </div>
      </div>
      <FilterForm
        values={filters}
        dateRange={["from", "to"]}
        fields={[
          {
            name: "action",
            label: "Action",
            type: "select",
            options: [{ value: "", label: "All actions" }, ...Object.entries(AUDIT_ACTIONS).map(([value, label]) => ({ value, label }))],
          },
          {
            name: "targetType",
            label: "Target type",
            type: "select",
            options: [{ value: "", label: "All targets" }, ...AUDIT_TARGETS.map((t) => ({ value: t, label: t.charAt(0).toUpperCase() + t.slice(1) }))],
          },
          { name: "from", label: "From", type: "date" },
          { name: "to", label: "To", type: "date" },
        ]}
      />
      {!result ? (
        <EmptyState title="Check the dates" message="The end date must be on or after the start date." />
      ) : result.items.length === 0 ? (
        <EmptyState
          title={filtered ? "No entries match these filters" : "No admin actions yet"}
          message={filtered ? "Try other filters or clear them." : "Suspensions, resets and moderation actions appear here."}
        />
      ) : (
        <>
          <DataTable columns={columns} rows={result.items} rowKey={(l) => l.id} />
          <UrlPagination page={result.page} totalPages={result.totalPages} query={filters} />
        </>
      )}
    </div>
  );
}
