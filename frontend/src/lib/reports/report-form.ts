export const REPORT_TARGET_TYPES = ["post", "comment", "review", "itinerary"] as const;
export type ReportTargetType = (typeof REPORT_TARGET_TYPES)[number];

export const REPORT_REASONS = [
  { value: "spam", label: "Spam or advertising" },
  { value: "harassment", label: "Harassment" },
  { value: "inappropriate", label: "Inappropriate content" },
  { value: "misinformation", label: "Misinformation" },
  { value: "other", label: "Other" },
] as const;
export type ReportReason = (typeof REPORT_REASONS)[number]["value"];

export const DETAILS_MAX = 500;

export interface ReportFormErrors {
  reason?: string;
  details?: string;
}

/** Same rules as the backend DTO (GEN-09); the backend still decides. */
export function validateReport(reason: string, details: string): ReportFormErrors {
  const errors: ReportFormErrors = {};
  if (!REPORT_REASONS.some((option) => option.value === reason)) {
    errors.reason = "Choose a reason.";
  }
  const trimmed = details.trim();
  if (reason === "other" && !trimmed) {
    errors.details = "Details are required when the reason is Other.";
  } else if (trimmed.length > DETAILS_MAX) {
    errors.details = `Details can be at most ${DETAILS_MAX} characters.`;
  }
  return errors;
}

/** Friendly text for the API answers a reporter can get. */
export function reportErrorMessage(status: number, fallback: string): string {
  if (status === 409) return "You have already reported this content.";
  if (status === 403) return "You cannot report your own content.";
  if (status === 404) return "This content is no longer available.";
  return fallback;
}
