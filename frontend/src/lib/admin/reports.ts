export type ContentType = "post" | "comment" | "review" | "itinerary";

export interface AdminReportItem {
  id: string;
  targetType: ContentType;
  targetId: string;
  reason: string;
  details: string | null;
  status: "open" | "dismissed" | "content_hidden" | "content_deleted";
  reporter: { id: string; name: string; email: string | null };
  snapshot: { title: string | null; excerpt: string; authorId: string; authorName: string };
  openReportsOnTarget: number;
  createdAt: string;
  resolvedBy: string | null;
  resolvedAt: string | null;
  resolutionNote: string | null;
}

export const CONTENT_TYPES: ContentType[] = ["post", "comment", "review", "itinerary"];

export const REASON_LABELS: Record<string, string> = {
  spam: "Spam or advertising",
  harassment: "Harassment",
  inappropriate: "Inappropriate content",
  misinformation: "Misinformation",
  other: "Other",
};

export const STATUS_LABELS: Record<AdminReportItem["status"], string> = {
  open: "Open",
  dismissed: "Dismissed",
  content_hidden: "Content hidden",
  content_deleted: "Content deleted",
};

export const NOTE_MAX = 500;

export type ModerationAction = "dismiss" | "hide" | "unhide" | "delete";

/**
 * Method, path and body for each moderation call (GEN-10).
 * DELETE takes the note as a query parameter, because the backend reads it there.
 */
export function moderationRequest(
  action: ModerationAction,
  target: { reportId?: string; type: ContentType; id: string },
  note: string,
): { path: string; init: RequestInit } {
  const trimmed = note.trim();
  if (action === "dismiss" || (action === "hide" && target.reportId)) {
    return {
      path: `/admin/reports/${target.reportId}`,
      init: { method: "PATCH", body: JSON.stringify({ action, ...(trimmed && { note: trimmed }) }) },
    };
  }
  const base = `/admin/content/${target.type}/${target.id}`;
  if (action === "delete") {
    const query = trimmed ? `?${new URLSearchParams({ note: trimmed })}` : "";
    return { path: `${base}${query}`, init: { method: "DELETE" } };
  }
  return {
    path: `${base}/${action}`,
    init: { method: "PATCH", body: JSON.stringify(trimmed ? { note: trimmed } : {}) },
  };
}
