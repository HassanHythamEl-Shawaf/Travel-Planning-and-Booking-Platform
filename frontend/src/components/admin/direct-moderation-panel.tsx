"use client";

import { useState } from "react";

import { ReportActions } from "@/components/admin/report-actions";
import { SelectField, TextField } from "@/components/ui/text-field";
import { CONTENT_TYPES } from "@/lib/admin/reports";
import type { ContentType } from "@/lib/admin/reports";

const OBJECT_ID = /^[a-f0-9]{24}$/i;

/** Hide, unhide or delete any post, comment, review or itinerary without a report (GEN-10). */
export function DirectModerationPanel() {
  const [type, setType] = useState<ContentType>("post");
  const [id, setId] = useState("");
  const trimmed = id.trim();
  const valid = OBJECT_ID.test(trimmed);

  return (
    <section className="panel form-stack" aria-labelledby="direct-moderation">
      <div>
        <h2 id="direct-moderation" className="m-0 text-[length:var(--type-title-small)]">
          Moderate content directly
        </h2>
        <p className="field-hint">
          Hide, unhide or delete any post, comment, review or itinerary, even without a report.
          Copy the content id from a report card or the content’s page.
        </p>
      </div>
      <div className="form-grid">
        <SelectField
          label="Content type"
          name="contentType"
          value={type}
          onChange={(event) => setType(event.target.value as ContentType)}
        >
          {CONTENT_TYPES.map((t) => (
            <option key={t} value={t}>
              {t.charAt(0).toUpperCase() + t.slice(1)}
            </option>
          ))}
        </SelectField>
        <TextField
          label="Content id"
          name="contentId"
          value={id}
          placeholder="24-character id"
          autoComplete="off"
          error={trimmed && !valid ? "Enter the 24-character id." : undefined}
          onChange={(event) => setId(event.target.value)}
        />
      </div>
      {valid ? (
        <ReportActions key={`${type}-${trimmed}`} actions={["hide", "unhide", "delete"]} target={{ type, id: trimmed }} />
      ) : (
        <p className="field-hint">Enter a valid id to see the actions.</p>
      )}
    </section>
  );
}
