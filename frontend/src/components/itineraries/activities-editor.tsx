"use client";

import { useState } from "react";

import { CurrencySelect } from "@/components/itineraries/currency-select";
import { json, useItineraryEditor } from "@/components/itineraries/editor-context";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { ImageUploader } from "@/components/ui/image-uploader";
import { TextAreaField, TextField } from "@/components/ui/text-field";
import {
  ACTIVITY_DESCRIPTION_MAX,
  ACTIVITY_NAME_MAX,
  MAX_ACTIVITIES_PER_DAY,
  MAX_ACTIVITY_IMAGES,
  validateActivity,
} from "@/lib/itineraries/entries";
import type { ActivityErrors, ActivityInput } from "@/lib/itineraries/entries";
import { formatMoney } from "@/lib/itineraries/money";
import type { Activity, Day } from "@/lib/itineraries/types";

function ActivityForm({
  idPrefix,
  initial,
  submitLabel,
  preferredCurrency,
  onSubmit,
  onCancel,
}: {
  idPrefix: string;
  initial?: Activity;
  submitLabel: string;
  preferredCurrency?: string;
  onSubmit: (body: NonNullable<ReturnType<typeof validateActivity>["body"]>) => Promise<void>;
  onCancel: () => void;
}) {
  const { busy } = useItineraryEditor();
  const [input, setInput] = useState<ActivityInput>({
    name: initial?.name ?? "",
    description: initial?.description ?? "",
    time: initial?.time ?? "",
    cost: initial?.cost != null ? String(initial.cost) : "",
    currency: initial?.currency ?? "",
  });
  const [errors, setErrors] = useState<ActivityErrors>({});
  const set = (field: keyof ActivityInput) => (value: string) =>
    setInput((current) => ({ ...current, [field]: value }));

  async function submit() {
    const { errors: next, body } = validateActivity(input);
    setErrors(next);
    if (!body) return;
    await onSubmit(body).catch(() => undefined);
  }

  return (
    <div className="form-stack rounded border border-[var(--line)] p-4">
      <div className="form-grid">
        <TextField
          id={`${idPrefix}-name`}
          label="Activity name"
          value={input.name}
          maxLength={ACTIVITY_NAME_MAX}
          required
          error={errors.name}
          onChange={(event) => set("name")(event.target.value)}
        />
        <TextField
          id={`${idPrefix}-time`}
          label="Time (optional)"
          type="time"
          value={input.time}
          error={errors.time}
          onChange={(event) => set("time")(event.target.value)}
        />
        <TextField
          id={`${idPrefix}-cost`}
          label="Cost (optional)"
          inputMode="decimal"
          value={input.cost}
          error={errors.cost}
          hint="0 or more. Counted under Activities in the budget."
          onChange={(event) => set("cost")(event.target.value)}
        />
        <CurrencySelect
          name={`${idPrefix}-currency`}
          label="Cost currency"
          optional
          preferred={preferredCurrency}
          value={input.currency}
          error={errors.currency}
          onChange={set("currency")}
        />
      </div>
      <TextAreaField
        id={`${idPrefix}-description`}
        label="Description (optional)"
        rows={2}
        maxLength={ACTIVITY_DESCRIPTION_MAX}
        value={input.description}
        error={errors.description}
        onChange={(event) => set("description")(event.target.value)}
      />
      <div className="field-actions">
        <Button size="small" disabled={busy} onClick={() => void submit()}>
          {submitLabel}
        </Button>
        <Button variant="ghost" size="small" disabled={busy} onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </div>
  );
}

/**
 * ITN-10 and ITN-12: a day's activities (name, description, optional time
 * and cost) with up to 5 images each through the shared ImageUploader.
 */
export function ActivitiesEditor({ day, preferredCurrency }: { day: Day; preferredCurrency?: string }) {
  const { busy, mutate } = useItineraryEditor();
  const [adding, setAdding] = useState(false);
  const [editingId, setEditingId] = useState<string>();
  const [toDelete, setToDelete] = useState<Activity>();
  const base = `/days/${day.id}/activities`;
  const full = day.activities.length >= MAX_ACTIVITIES_PER_DAY;

  return (
    <section className="form-stack" aria-label={`Activities of day ${day.dayNumber}`}>
      <h4 className="field-label">Activities</h4>
      {day.activities.length === 0 && !adding ? (
        <p className="field-hint">No activities yet.</p>
      ) : null}
      <ul className="grid gap-3">
        {day.activities.map((activity) => (
          <li key={activity.id} className="form-stack">
            {editingId === activity.id ? (
              <ActivityForm
                idPrefix={`edit-${activity.id}`}
                initial={activity}
                submitLabel="Save activity"
                preferredCurrency={preferredCurrency}
                onCancel={() => setEditingId(undefined)}
                onSubmit={async (body) => {
                  await mutate(`${base}/${activity.id}`, json("PATCH", body), "Activity saved.");
                  setEditingId(undefined);
                }}
              />
            ) : (
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="grid gap-1 min-w-0">
                  <p>
                    {activity.time ? <strong>{activity.time} </strong> : null}
                    {activity.name}
                    {activity.cost !== null && activity.currency
                      ? ` · ${formatMoney(activity.cost, activity.currency)}`
                      : ""}
                  </p>
                  {activity.description ? (
                    <p className="text-sm text-[var(--ink-soft)] whitespace-pre-line">
                      {activity.description}
                    </p>
                  ) : null}
                </div>
                <div className="field-actions">
                  <Button variant="ghost" size="small" disabled={busy} onClick={() => setEditingId(activity.id)}>
                    Edit
                  </Button>
                  <Button variant="ghost" size="small" disabled={busy} onClick={() => setToDelete(activity)}>
                    Delete
                  </Button>
                </div>
              </div>
            )}
            <ImageUploader
              images={activity.images.map((image) => ({
                id: image.imageId,
                url: image.url,
                name: `Photo of ${activity.name}`,
              }))}
              maxImages={MAX_ACTIVITY_IMAGES}
              disabled={busy}
              onUpload={async (file) => {
                const form = new FormData();
                form.append("file", file);
                await mutate(`${base}/${activity.id}/images`, { method: "POST", body: form }, "Image added.");
              }}
              onRemove={async (image) => {
                await mutate(`${base}/${activity.id}/images/${image.id}`, { method: "DELETE" }, "Image removed.");
              }}
            />
          </li>
        ))}
      </ul>
      {adding ? (
        <ActivityForm
          idPrefix={`new-${day.id}`}
          submitLabel="Add activity"
          preferredCurrency={preferredCurrency}
          onCancel={() => setAdding(false)}
          onSubmit={async (body) => {
            await mutate(base, json("POST", body), "Activity added.");
            setAdding(false);
          }}
        />
      ) : full ? (
        <p className="field-hint">A day can have at most {MAX_ACTIVITIES_PER_DAY} activities.</p>
      ) : (
        <div>
          <Button variant="secondary" size="small" disabled={busy} onClick={() => setAdding(true)}>
            Add activity
          </Button>
        </div>
      )}
      <ConfirmDialog
        open={toDelete !== undefined}
        title="Delete this activity?"
        message={`“${toDelete?.name ?? ""}” and its images will be deleted. Budget totals are recalculated.`}
        confirmLabel="Delete activity"
        cancelLabel="Keep it"
        busy={busy}
        onCancel={() => setToDelete(undefined)}
        onConfirm={() => {
          const activity = toDelete;
          if (!activity) return;
          void mutate(`${base}/${activity.id}`, { method: "DELETE" }, "Activity deleted.")
            .catch(() => undefined)
            .finally(() => setToDelete(undefined));
        }}
      />
    </section>
  );
}
