import type { AccountStatus } from "@/lib/admin/types";

const STATUS_CLASS: Record<AccountStatus, string> = {
  active: "status-confirmed",
  suspended: "status-pending",
  deactivated: "status-cancelled",
};

const LABEL: Record<AccountStatus, string> = {
  active: "Active",
  suspended: "Suspended",
  deactivated: "Deactivated",
};

/** Account status pill, reusing the kit's status-badge colours. */
export function AccountStatusBadge({ status }: { status: AccountStatus }) {
  return <span className={`status-badge ${STATUS_CLASS[status]}`}>{LABEL[status]}</span>;
}
