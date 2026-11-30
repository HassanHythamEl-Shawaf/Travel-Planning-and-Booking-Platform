"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useRef, useState } from "react";
import type { FormEvent, KeyboardEvent } from "react";

import { Button } from "@/components/ui/button";
import { SelectField, TextAreaField } from "@/components/ui/text-field";
import { useToast } from "@/components/ui/toast-provider";
import { apiRequest, isApiError } from "@/lib/api/client";
import {
  DETAILS_MAX,
  REPORT_REASONS,
  reportErrorMessage,
  validateReport,
} from "@/lib/reports/report-form";
import type { ReportFormErrors, ReportTargetType } from "@/lib/reports/report-form";

const TYPE_LABEL: Record<ReportTargetType, string> = {
  post: "post",
  comment: "comment",
  review: "review",
  itinerary: "itinerary",
};

/**
 * Report button + dialog for posts, comments, reviews and itineraries (GEN-09).
 * Don't render it on the viewer's own content: the API answers 403, and the
 * shared client turns every 403 into a redirect to /forbidden.
 */
export function ReportDialog({
  targetType,
  targetId,
  isLoggedIn,
}: {
  targetType: ReportTargetType;
  targetId: string;
  isLoggedIn: boolean;
}) {
  const pathname = usePathname();
  const { showToast } = useToast();
  // The kit's Button doesn't take a ref, so focus is returned through a wrapper.
  const triggerRef = useRef<HTMLSpanElement>(null);
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [details, setDetails] = useState("");
  const [errors, setErrors] = useState<ReportFormErrors>({});
  const [formError, setFormError] = useState("");
  const [busy, setBusy] = useState(false);

  // Guests go to login first and come back here (no API call, so no "session expired").
  if (!isLoggedIn) {
    return (
      <Link
        className="button button-secondary button-small"
        href={`/login?returnTo=${encodeURIComponent(pathname)}`}
      >
        Report
      </Link>
    );
  }

  function close() {
    if (busy) return;
    setOpen(false);
    setReason("");
    setDetails("");
    setErrors({});
    setFormError("");
    triggerRef.current?.querySelector("button")?.focus();
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const found = validateReport(reason, details);
    setErrors(found);
    setFormError("");
    if (found.reason || found.details) return;

    setBusy(true);
    try {
      await apiRequest("/reports", {
        method: "POST",
        body: JSON.stringify({
          targetType,
          targetId,
          reason,
          ...(details.trim() && { details: details.trim() }),
        }),
      });
      setBusy(false);
      showToast("Thanks. Your report was sent to the administrators.");
      setOpen(false);
      setReason("");
      setDetails("");
      triggerRef.current?.querySelector("button")?.focus();
    } catch (error) {
      setBusy(false);
      setFormError(
        isApiError(error)
          ? reportErrorMessage(error.status, error.message)
          : "We couldn't send your report. Please try again.",
      );
    }
  }

  function onKeyDown(event: KeyboardEvent<HTMLElement>) {
    if (event.key === "Escape") close();
  }

  return (
    <>
      <span ref={triggerRef}>
        <Button variant="secondary" size="small" onClick={() => setOpen(true)}>
          Report
        </Button>
      </span>
      {open ? (
        <div className="dialog-backdrop">
          <section
            className="form-card form-stack"
            role="dialog"
            aria-modal="true"
            aria-labelledby="report-title"
            onKeyDown={onKeyDown}
          >
            <h2 id="report-title">Report this {TYPE_LABEL[targetType]}</h2>
            <p>Tell us what is wrong. You can report an item once.</p>
            <form className="form-stack" onSubmit={submit} noValidate>
              <SelectField
                label="Reason"
                name="reason"
                value={reason}
                error={errors.reason}
                autoFocus
                onChange={(event) => {
                  setReason(event.target.value);
                  setErrors({});
                }}
              >
                <option value="">Choose a reason</option>
                {REPORT_REASONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </SelectField>
              <TextAreaField
                label={reason === "other" ? "Details" : "Details (optional)"}
                name="details"
                value={details}
                maxLength={DETAILS_MAX}
                rows={4}
                error={errors.details}
                hint={`${details.length} / ${DETAILS_MAX}`}
                onChange={(event) => {
                  setDetails(event.target.value);
                  setErrors((current) => ({ ...current, details: undefined }));
                }}
              />
              {formError ? (
                <p className="field-error" role="alert">
                  {formError}
                </p>
              ) : null}
              <div className="dialog-actions">
                <Button variant="secondary" onClick={close} disabled={busy}>
                  Cancel
                </Button>
                <Button type="submit" disabled={busy}>
                  {busy ? "Sending…" : "Send report"}
                </Button>
              </div>
            </form>
          </section>
        </div>
      ) : null}
    </>
  );
}
