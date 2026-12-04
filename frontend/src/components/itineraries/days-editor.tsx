"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { TotalText } from "@/components/itineraries/itinerary-view";
import { CityPicker } from "@/components/itineraries/reference-picker";
import type { PickedCity } from "@/components/itineraries/reference-picker";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { TextAreaField } from "@/components/ui/text-field";
import { useToast } from "@/components/ui/toast-provider";
import { apiRequest, isApiError } from "@/lib/api/client";
import { formatDay, MAX_DAYS } from "@/lib/itineraries/form";
import { revalidatePublicItinerary } from "@/lib/itineraries/revalidate";
import type { Day, Itinerary } from "@/lib/itineraries/types";

export const NOTES_MAX = 1000;

/**
 * Every change returns the whole updated itinerary (numbers, dates, city
 * groups and totals are computed by the backend), so the editor replaces
 * its state with the response and never computes them itself. One change
 * at a time: while one is saving, the controls are disabled, so a slow
 * response can't overwrite a newer one.
 */
export function useItineraryMutation(initial: Itinerary) {
  const router = useRouter();
  const { showToast } = useToast();
  const [itinerary, setItinerary] = useState(initial);
  const [busy, setBusy] = useState(false);

  async function mutate(
    path: string,
    init: RequestInit,
    success: string,
  ): Promise<Itinerary | undefined> {
    setBusy(true);
    try {
      const updated = await apiRequest<Itinerary>(`/itineraries/${itinerary.id}${path}`, init);
      setItinerary(updated);
      if (updated.isPublic) await revalidatePublicItinerary(updated.id);
      showToast(success);
      return updated;
    } catch (error) {
      if (isApiError(error) && error.status === 409) {
        showToast(
          "This itinerary was changed somewhere else at the same time. It has been reloaded; please try again.",
          "error",
        );
        router.refresh();
      } else {
        showToast(isApiError(error) ? error.message : "The change could not be saved.", "error");
      }
      throw error;
    } finally {
      setBusy(false);
    }
  }

  return { itinerary, setItinerary, busy, mutate };
}

function DayCard({
  day,
  isFirst,
  isLast,
  busy,
  onSave,
  onMove,
  onDelete,
}: {
  day: Day;
  isFirst: boolean;
  isLast: boolean;
  busy: boolean;
  onSave: (changes: { cityId?: string; notes?: string }) => Promise<void>;
  onMove: (position: number) => void;
  onDelete: () => void;
}) {
  const [city, setCity] = useState<PickedCity>({ id: day.cityId, name: day.cityName });
  const [notes, setNotes] = useState(day.notes);
  const [notesError, setNotesError] = useState<string>();
  const changed = city.id !== day.cityId || notes !== day.notes;

  async function save() {
    if (notes.length > NOTES_MAX) {
      setNotesError(`Use at most ${NOTES_MAX} characters.`);
      return;
    }
    setNotesError(undefined);
    await onSave({
      ...(city.id !== day.cityId ? { cityId: city.id } : {}),
      ...(notes !== day.notes ? { notes } : {}),
    }).catch(() => undefined);
  }

  return (
    <article className="panel form-stack" aria-labelledby={`day-${day.id}`}>
      <header className="flex flex-wrap items-center justify-between gap-2">
        <h3 id={`day-${day.id}`} className="font-semibold">
          Day {day.dayNumber} · {formatDay(day.date)}
        </h3>
        <div className="field-actions">
          <Button
            variant="ghost"
            size="small"
            disabled={busy || isFirst}
            aria-label={`Move day ${day.dayNumber} up`}
            onClick={() => onMove(day.dayNumber - 1)}
          >
            ↑ Up
          </Button>
          <Button
            variant="ghost"
            size="small"
            disabled={busy || isLast}
            aria-label={`Move day ${day.dayNumber} down`}
            onClick={() => onMove(day.dayNumber + 1)}
          >
            ↓ Down
          </Button>
          <Button variant="ghost" size="small" disabled={busy} onClick={onDelete}>
            Delete day
          </Button>
        </div>
      </header>
      <div className="form-grid">
        <CityPicker key={day.cityId} value={city} onChange={setCity} />
        <TextAreaField
          label="Notes"
          name={`notes-${day.id}`}
          value={notes}
          maxLength={NOTES_MAX}
          rows={3}
          error={notesError}
          hint={`Optional, up to ${NOTES_MAX} characters.`}
          onChange={(event) => setNotes(event.target.value)}
        />
      </div>
      {changed ? (
        <div className="field-actions">
          <Button size="small" disabled={busy} onClick={() => void save()}>
            Save day {day.dayNumber}
          </Button>
          <Button
            variant="ghost"
            size="small"
            disabled={busy}
            onClick={() => {
              setCity({ id: day.cityId, name: day.cityName });
              setNotes(day.notes);
              setNotesError(undefined);
            }}
          >
            Undo changes
          </Button>
        </div>
      ) : null}
    </article>
  );
}

function AddDayForm({
  dayCount,
  busy,
  onAdd,
}: {
  dayCount: number;
  busy: boolean;
  onAdd: (body: { cityId: string; notes?: string; position?: number }) => Promise<void>;
}) {
  const [city, setCity] = useState<PickedCity | null>(null);
  const [notes, setNotes] = useState("");
  const [position, setPosition] = useState("");
  const [errors, setErrors] = useState<{ city?: string; position?: string; notes?: string }>({});
  const full = dayCount >= MAX_DAYS;

  async function add() {
    const next: typeof errors = {};
    if (!city) next.city = "Choose the day's city.";
    const at = position ? Number(position) : undefined;
    if (at !== undefined && (!Number.isInteger(at) || at < 1 || at > dayCount + 1)) {
      next.position = `Choose a position from 1 to ${dayCount + 1}.`;
    }
    if (notes.length > NOTES_MAX) next.notes = `Use at most ${NOTES_MAX} characters.`;
    setErrors(next);
    if (Object.keys(next).length > 0 || !city) return;
    try {
      await onAdd({
        cityId: city.id,
        ...(notes.trim() ? { notes } : {}),
        ...(at !== undefined ? { position: at } : {}),
      });
      setCity(null);
      setNotes("");
      setPosition("");
    } catch {
      // The toast already explains what went wrong.
    }
  }

  if (full) {
    return (
      <p className="form-alert" role="status">
        This itinerary has {MAX_DAYS} days, the most allowed. Delete a day to add another.
      </p>
    );
  }

  return (
    <section className="panel form-stack" aria-labelledby="add-day-heading">
      <h3 id="add-day-heading" className="card-title">Add a day</h3>
      <div className="form-grid">
        <CityPicker key={dayCount} value={city} onChange={setCity} error={errors.city} />
        <div className="form-stack">
          <TextAreaField
            label="Notes"
            name="new-day-notes"
            value={notes}
            rows={3}
            maxLength={NOTES_MAX}
            error={errors.notes}
            hint="Optional."
            onChange={(event) => setNotes(event.target.value)}
          />
          {dayCount > 0 ? (
            <label className="field">
              <span className="field-label">Position</span>
              <select
                className="input select-input"
                value={position}
                onChange={(event) => setPosition(event.target.value)}
                aria-invalid={Boolean(errors.position)}
              >
                <option value="">At the end (day {dayCount + 1})</option>
                {Array.from({ length: dayCount }, (_, i) => (
                  <option key={i + 1} value={i + 1}>
                    Before day {i + 1}
                  </option>
                ))}
              </select>
              {errors.position ? <span className="field-error">{errors.position}</span> : null}
            </label>
          ) : null}
        </div>
      </div>
      <div className="field-actions">
        <Button disabled={busy} onClick={() => void add()}>
          {busy ? "Saving…" : "Add day"}
        </Button>
        <span className="field-hint">
          {dayCount} of {MAX_DAYS} days used.
        </span>
      </div>
    </section>
  );
}

/**
 * The days part of the editor (ITN-05, ITN-07, ITN-08, ITN-09): add, edit
 * the city and notes, move up or down, delete after confirmation. Days are
 * shown grouped by consecutive city, with each group's day count and
 * budget subtotal; numbers and dates always come from the backend.
 */
export function DaysEditor({ initial }: { initial: Itinerary }) {
  const { itinerary, busy, mutate } = useItineraryMutation(initial);
  const [dayToDelete, setDayToDelete] = useState<Day>();
  const { days, cityGroups, budget } = itinerary;

  async function deleteDay() {
    if (!dayToDelete) return;
    await mutate(
      `/days/${dayToDelete.id}`,
      { method: "DELETE", body: JSON.stringify({ confirm: true }) },
      `Day ${dayToDelete.dayNumber} deleted. Days were renumbered and re-dated.`,
    ).catch(() => undefined);
    setDayToDelete(undefined);
  }

  return (
    <section className="form-stack" aria-labelledby="days-heading">
      <h2 id="days-heading" className="card-title">Days</h2>
      {days.length === 0 ? (
        <p className="field-hint">No days yet. Add day 1 below; its date is the start date.</p>
      ) : null}
      {cityGroups.map((group) => (
        <section
          className="form-stack border-l-4 border-[var(--sage)] pl-4"
          key={`${group.cityId}-${group.firstDayNumber}`}
          aria-label={`${group.cityName ?? group.cityId}, days ${group.firstDayNumber} to ${group.lastDayNumber}`}
        >
          <header className="flex flex-wrap items-baseline justify-between gap-2">
            <h3 className="card-title">
              {group.cityName ?? group.cityId}
              <span className="text-sm font-normal text-[var(--ink-soft)]">
                {" "}· {group.dayCount} day{group.dayCount === 1 ? "" : "s"}
              </span>
            </h3>
            <p className="text-sm">
              Subtotal: <TotalText totals={group.subtotal} budget={budget} />
            </p>
          </header>
          {days
            .filter((d) => d.dayNumber >= group.firstDayNumber && d.dayNumber <= group.lastDayNumber)
            .map((day) => (
              <DayCard
                key={`${day.id}-${day.cityId}-${day.notes}`}
                day={day}
                isFirst={day.dayNumber === 1}
                isLast={day.dayNumber === days.length}
                busy={busy}
                onSave={async (changes) => {
                  await mutate(
                    `/days/${day.id}`,
                    { method: "PATCH", body: JSON.stringify(changes) },
                    `Day ${day.dayNumber} saved.`,
                  );
                }}
                onMove={(position) =>
                  void mutate(
                    `/days/${day.id}/position`,
                    { method: "PATCH", body: JSON.stringify({ position }) },
                    `Day moved to position ${position}. Days were renumbered and re-dated.`,
                  ).catch(() => undefined)
                }
                onDelete={() => setDayToDelete(day)}
              />
            ))}
        </section>
      ))}
      <AddDayForm
        dayCount={days.length}
        busy={busy}
        onAdd={async (body) => {
          await mutate(
            "/days",
            { method: "POST", body: JSON.stringify(body) },
            body.position ? `Day added as day ${body.position}.` : `Day ${days.length + 1} added.`,
          );
        }}
      />
      <ConfirmDialog
        open={dayToDelete !== undefined}
        title={`Delete day ${dayToDelete?.dayNumber ?? ""}?`}
        message="Its activities, images, budget entries and transport costs are deleted too. The other days are renumbered and their dates and budget totals recalculated."
        confirmLabel="Delete day"
        cancelLabel="Keep day"
        busy={busy}
        onCancel={() => setDayToDelete(undefined)}
        onConfirm={() => void deleteDay()}
      />
    </section>
  );
}
