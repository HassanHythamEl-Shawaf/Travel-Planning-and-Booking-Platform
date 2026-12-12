export interface AuditLogItem {
  id: string;
  actorId: string;
  actorName: string | null;
  action: string;
  targetType: string;
  targetId: string;
  details: Record<string, unknown>;
  createdAt: string;
}

export const AUDIT_ACTIONS: Record<string, string> = {
  MODERATOR_CREATED: "Moderator created",
  ACCOUNT_SUSPENDED: "Account suspended",
  ACCOUNT_REACTIVATED: "Account reactivated",
  PASSWORD_RESET_BY_ADMIN: "Password reset",
  PROVIDER_DEACTIVATED: "Provider deactivated",
  PROVIDER_REACTIVATED: "Provider reactivated",
  REPORT_DISMISSED: "Report dismissed",
  CONTENT_HIDDEN: "Content hidden",
  CONTENT_UNHIDDEN: "Content unhidden",
  CONTENT_DELETED: "Content deleted",
};

export const AUDIT_TARGETS = ["user", "airline", "hotel", "post", "comment", "review", "itinerary", "report"];

/** "PROVIDER_DEACTIVATED" → "Provider deactivated"; unknown actions get the same treatment. */
export function actionLabel(action: string): string {
  return AUDIT_ACTIONS[action] ?? capitalise(action.toLowerCase().replace(/_/g, " "));
}

const KEY_LABELS: Record<string, string> = {
  reportIds: "Reports",
  notifiedUsers: "People notified",
  providerName: "Provider",
  providerType: "Provider type",
  providerId: "Provider id",
  alreadyHidden: "Was already hidden",
};

/**
 * Audit details as readable label/value pairs instead of raw JSON.
 * Nested objects (e.g. the content snapshot) are flattened one level; lists show their size.
 */
export function detailLines(details: Record<string, unknown> | null | undefined): [string, string][] {
  const lines: [string, string][] = [];
  for (const [key, value] of Object.entries(details ?? {})) {
    if (value === null || value === undefined || value === "") continue;
    if (Array.isArray(value)) {
      lines.push([keyLabel(key), String(value.length)]);
    } else if (typeof value === "object") {
      for (const [inner, innerValue] of Object.entries(value as Record<string, unknown>)) {
        if (innerValue === null || innerValue === undefined || innerValue === "" || typeof innerValue === "object") continue;
        lines.push([keyLabel(inner), shorten(String(innerValue))]);
      }
    } else {
      lines.push([keyLabel(key), shorten(typeof value === "boolean" ? (value ? "Yes" : "No") : String(value))]);
    }
  }
  return lines;
}

function keyLabel(key: string): string {
  return KEY_LABELS[key] ?? capitalise(key.replace(/([a-z])([A-Z])/g, "$1 $2").toLowerCase());
}

function capitalise(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function shorten(text: string): string {
  return text.length > 120 ? `${text.slice(0, 117)}…` : text;
}
