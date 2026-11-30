import type { Metadata } from "next";

import { AccountActions } from "@/components/admin/account-actions";
import { AccountStatusBadge } from "@/components/admin/account-status";
import { ResetPasswordAction } from "@/components/admin/reset-password-action";
import { FilterForm } from "@/components/admin/filter-form";
import { UrlPagination } from "@/components/admin/url-pagination";
import { DataTable } from "@/components/ui/data-table";
import type { TableColumn } from "@/components/ui/data-table";
import { EmptyState } from "@/components/ui/states";
import { serverApiRequest } from "@/lib/api/server";
import { apiQuery, formatDate, pageParam, param } from "@/lib/admin/query";
import type { SearchParams } from "@/lib/admin/query";
import type { AccountItem, Paginated } from "@/lib/admin/types";

export const metadata: Metadata = { title: "Accounts" };

const ROLE_LABEL = { user: "User", moderator: "Moderator", admin: "Administrator" } as const;

const columns: TableColumn<AccountItem>[] = [
  { key: "name", heading: "Name", render: (a) => a.name },
  { key: "email", heading: "Email", render: (a) => a.email },
  {
    key: "role",
    heading: "Role",
    render: (a) =>
      a.assignment ? `${ROLE_LABEL[a.role]} · ${a.assignment.providerType}` : ROLE_LABEL[a.role],
  },
  { key: "status", heading: "Status", render: (a) => <AccountStatusBadge status={a.status} /> },
  { key: "created", heading: "Registered", render: (a) => formatDate(a.createdAt) },
  {
    key: "actions",
    heading: "Actions",
    render: (a) => (
      <div className="field-actions">
        <AccountActions account={a} />
        <ResetPasswordAction account={a} />
      </div>
    ),
  },
];

/** Dynamic SSR (ACC-14): filters come from the URL, data is fetched on the server per request. */
export default async function AccountsPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const sp = await searchParams;
  const filters = { search: param(sp, "search"), role: param(sp, "role"), status: param(sp, "status") };
  const page = pageParam(sp);
  const result = await serverApiRequest<Paginated<AccountItem>>(`/admin/accounts${apiQuery(filters, page)}`);
  const filtered = Object.values(filters).some(Boolean);

  return (
    <div className="form-stack">
      <div className="page-heading">
        <div>
          <p className="eyebrow-small">Administration</p>
          <h1>Accounts</h1>
          <p>Search, filter, suspend or reactivate users and moderators, and reset passwords.</p>
        </div>
      </div>
      <FilterForm
        values={filters}
        fields={[
          { name: "search", label: "Search", type: "text", placeholder: "Name or email" },
          {
            name: "role",
            label: "Role",
            type: "select",
            options: [
              { value: "", label: "All roles" },
              { value: "user", label: "Users" },
              { value: "moderator", label: "Moderators" },
              { value: "admin", label: "Administrators" },
            ],
          },
          {
            name: "status",
            label: "Status",
            type: "select",
            options: [
              { value: "", label: "All statuses" },
              { value: "active", label: "Active" },
              { value: "suspended", label: "Suspended" },
              { value: "deactivated", label: "Deactivated" },
            ],
          },
        ]}
      />
      {result.items.length === 0 ? (
        <EmptyState
          title={filtered ? "No accounts match these filters" : "No accounts yet"}
          message={filtered ? "Try a different search or clear the filters." : "New accounts appear here."}
        />
      ) : (
        <>
          <DataTable columns={columns} rows={result.items} rowKey={(a) => a.id} />
          <UrlPagination page={result.page} totalPages={result.totalPages} query={filters} />
        </>
      )}
    </div>
  );
}
