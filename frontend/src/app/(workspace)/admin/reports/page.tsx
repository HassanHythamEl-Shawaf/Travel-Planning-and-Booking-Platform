import type { Metadata } from "next";

import { DirectModerationPanel } from "@/components/admin/direct-moderation-panel";
import { FilterForm } from "@/components/admin/filter-form";
import { ReportActions } from "@/components/admin/report-actions";
import { UrlPagination } from "@/components/admin/url-pagination";
import { EmptyState } from "@/components/ui/states";
import { serverApiRequest } from "@/lib/api/server";
import { apiQuery, formatDate, formatDateTime, pageParam, param } from "@/lib/admin/query";
import type { SearchParams } from "@/lib/admin/query";
import { CONTENT_TYPES, REASON_LABELS, STATUS_LABELS } from "@/lib/admin/reports";
import type { AdminReportItem } from "@/lib/admin/reports";
import type { Paginated } from "@/lib/admin/types";

export const metadata: Metadata = { title: "Reports" };

const STATUS_CLASS: Record<AdminReportItem["status"], string> = {
  open: "status-pending",
  dismissed: "status-cancelled",
  content_hidden: "status-completed",
  content_deleted: "status-cancelled",
};

function ReportCard({ report }: { report: AdminReportItem }) {
  const open = report.status === "open";
  return (
    <article className="panel form-stack" aria-label={`Report on ${report.targetType}`}>
      <div className="field-actions">
        <span className="status-badge status-completed">{report.targetType}</span>
        <span className={`status-badge ${STATUS_CLASS[report.status]}`}>{STATUS_LABELS[report.status]}</span>
        {open && report.openReportsOnTarget > 1 ? (
          <strong className="field-hint">{report.openReportsOnTarget} open reports on this item</strong>
        ) : null}
      </div>
      <div>
        <h2 className="m-0 text-[length:var(--type-title-small)] [overflow-wrap:anywhere]">
          {report.snapshot.title ?? `Untitled ${report.targetType}`}
        </h2>
        <p className="[overflow-wrap:anywhere]">“{report.snapshot.excerpt}”</p>
      </div>
      <dl className="m-0 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-[length:var(--type-small)] [overflow-wrap:anywhere]">
        <dt className="font-bold">Author</dt>
        <dd className="m-0">{report.snapshot.authorName}</dd>
        <dt className="font-bold">Reporter</dt>
        <dd className="m-0">
          {report.reporter.name}
          {report.reporter.email ? ` (${report.reporter.email})` : ""}
        </dd>
        <dt className="font-bold">Reason</dt>
        <dd className="m-0">{REASON_LABELS[report.reason] ?? report.reason}</dd>
        {report.details ? (
          <>
            <dt className="font-bold">Details</dt>
            <dd className="m-0">{report.details}</dd>
          </>
        ) : null}
        <dt className="font-bold">Reported</dt>
        <dd className="m-0">{formatDate(report.createdAt)}</dd>
        <dt className="font-bold">Content id</dt>
        <dd className="m-0">{report.targetId}</dd>
      </dl>
      {open ? (
        <ReportActions
          actions={["dismiss", "hide", "delete"]}
          target={{ reportId: report.id, type: report.targetType, id: report.targetId }}
        />
      ) : (
        <p className="field-hint">
          Resolved {formatDateTime(report.resolvedAt)} by an administrator
          {report.resolutionNote ? ` · Note: ${report.resolutionNote}` : ""}
        </p>
      )}
    </article>
  );
}

/** Dynamic SSR (GEN-09, GEN-10): open reports first; filters in the URL. */
export default async function ReportsPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const sp = await searchParams;
  const filters = {
    status: param(sp, "status") || "open",
    targetType: param(sp, "targetType"),
    reason: param(sp, "reason"),
  };
  const result = await serverApiRequest<Paginated<AdminReportItem>>(`/admin/reports${apiQuery(filters, pageParam(sp))}`);

  return (
    <div className="form-stack">
      <div className="page-heading">
        <div>
          <p className="eyebrow-small">Administration</p>
          <h1>Reports</h1>
          <p>Review reported posts, comments, reviews and itineraries. Dismiss, hide or delete.</p>
        </div>
      </div>
      <FilterForm
        values={filters}
        fields={[
          {
            name: "status",
            label: "Status",
            type: "select",
            options: [
              { value: "open", label: "Open" },
              { value: "all", label: "All" },
              ...(["dismissed", "content_hidden", "content_deleted"] as const).map((s) => ({ value: s, label: STATUS_LABELS[s] })),
            ],
          },
          {
            name: "targetType",
            label: "Content type",
            type: "select",
            options: [{ value: "", label: "All types" }, ...CONTENT_TYPES.map((t) => ({ value: t, label: t.charAt(0).toUpperCase() + t.slice(1) }))],
          },
          {
            name: "reason",
            label: "Reason",
            type: "select",
            options: [{ value: "", label: "All reasons" }, ...Object.entries(REASON_LABELS).map(([value, label]) => ({ value, label }))],
          },
        ]}
      />
      {result.items.length === 0 ? (
        <EmptyState
          title={filters.status === "open" ? "No open reports" : "No reports match these filters"}
          message={filters.status === "open" ? "Nothing is waiting for review." : "Try other filters."}
        />
      ) : (
        <>
          {result.items.map((report) => (
            <ReportCard key={report.id} report={report} />
          ))}
          <UrlPagination page={result.page} totalPages={result.totalPages} query={filters} />
        </>
      )}
      <DirectModerationPanel />
    </div>
  );
}
