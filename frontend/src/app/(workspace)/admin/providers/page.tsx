import type { Metadata } from "next";
import Link from "next/link";

import { FilterForm } from "@/components/admin/filter-form";
import { ProviderStatusAction } from "@/components/admin/provider-status-action";
import { UrlPagination } from "@/components/admin/url-pagination";
import { DataTable } from "@/components/ui/data-table";
import type { TableColumn } from "@/components/ui/data-table";
import { EmptyState } from "@/components/ui/states";
import { serverApiRequest } from "@/lib/api/server";
import { apiQuery, pageParam, param } from "@/lib/admin/query";
import type { SearchParams } from "@/lib/admin/query";
import type { Paginated, ProviderItem, ProviderType } from "@/lib/admin/types";

export const metadata: Metadata = { title: "Providers" };

const columns: TableColumn<ProviderItem>[] = [
  { key: "name", heading: "Name", render: (p) => p.name },
  {
    key: "status",
    heading: "Status",
    render: (p) => (
      <span className={`status-badge ${p.isActive ? "status-confirmed" : "status-cancelled"}`}>
        {p.isActive ? "Active" : "Deactivated"}
      </span>
    ),
  },
  { key: "actions", heading: "Actions", render: (p) => <ProviderStatusAction provider={p} /> },
];

/** Dynamic SSR (ACC-15): airlines or hotels, including deactivated ones. */
export default async function ProvidersPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const sp = await searchParams;
  const type: ProviderType = param(sp, "type") === "hotel" ? "hotel" : "airline";
  const search = param(sp, "search");
  const result = await serverApiRequest<Paginated<ProviderItem>>(
    `/admin/providers${apiQuery({ type, search }, pageParam(sp))}`,
  );
  const plural = type === "airline" ? "airlines" : "hotels";

  return (
    <div className="form-stack">
      <div className="page-heading">
        <div>
          <p className="eyebrow-small">Administration</p>
          <h1>Providers</h1>
          <p>Deactivate or reactivate an airline or hotel. This does not suspend its moderators.</p>
        </div>
      </div>
      <nav className="field-actions" aria-label="Provider type">
        {(["airline", "hotel"] as const).map((option) => (
          <Link
            key={option}
            href={`/admin/providers?type=${option}`}
            className={`button button-small ${option === type ? "button-primary" : "button-secondary"}`}
            aria-current={option === type ? "page" : undefined}
          >
            {option === "airline" ? "Airlines" : "Hotels"}
          </Link>
        ))}
      </nav>
      <FilterForm
        values={{ type, search }}
        submitLabel="Search"
        fields={[
          { name: "type", label: "Type", type: "hidden" },
          { name: "search", label: "Search", type: "text", placeholder: "Provider name" },
        ]}
      />
      {result.items.length === 0 ? (
        <EmptyState
          title={search ? `No ${plural} match “${search}”` : `No ${plural} yet`}
          message={search ? "Try a different name." : "Create one from Create moderator."}
        />
      ) : (
        <>
          <DataTable columns={columns} rows={result.items} rowKey={(p) => p.id} />
          <UrlPagination page={result.page} totalPages={result.totalPages} query={{ type, search }} />
        </>
      )}
    </div>
  );
}
