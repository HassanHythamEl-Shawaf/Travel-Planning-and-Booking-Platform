"use client";

import { useState } from "react";

import { CurrencySelect } from "@/components/itineraries/currency-select";
import { json, useItineraryEditor } from "@/components/itineraries/editor-context";
import { CityPicker } from "@/components/itineraries/reference-picker";
import type { PickedCity } from "@/components/itineraries/reference-picker";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { SelectField, TextField } from "@/components/ui/text-field";
import {
  MAX_TRANSPORT_ENTRIES,
  NOTE_MAX,
  TRANSPORT_MODE_OPTIONS,
  validateEntry,
} from "@/lib/itineraries/entries";
import { formatDay } from "@/lib/itineraries/form";
import { formatMoney } from "@/lib/itineraries/money";
import type { TransportEntry, TransportMode } from "@/lib/itineraries/types";

interface TransportBody {
  dayId: string;
  mode: TransportMode;
  fromCityId: string;
  toCityId: string;
  amount: number;
  currency: string;
  note: string;
}

function TransportForm({
  idPrefix,
  initial,
  submitLabel,
  preferredCurrency,
  onSubmit,
  onCancel,
}: {
  idPrefix: string;
  initial?: TransportEntry;
  submitLabel: string;
  preferredCurrency?: string;
  onSubmit: (body: TransportBody) => Promise<void>;
  onCancel: () => void;
}) {
  const { itinerary, busy } = useItineraryEditor();
  const [dayId, setDayId] = useState(initial?.dayId ?? itinerary.days[0]?.id ?? "");
  const [mode, setMode] = useState<TransportMode>(initial?.mode ?? "train");
  const [from, setFrom] = useState<PickedCity | null>(
    initial ? { id: initial.fromCityId, name: initial.fromCityName } : null,
  );
  const [to, setTo] = useState<PickedCity | null>(
    initial ? { id: initial.toCityId, name: initial.toCityName } : null,
  );
  const [amount, setAmount] = useState(initial ? String(initial.amount) : "");
  const [currency, setCurrency] = useState(initial?.currency ?? preferredCurrency ?? "");
  const [note, setNote] = useState(initial?.note ?? "");
  const [errors, setErrors] = useState<Record<string, string | undefined>>({});

  async function submit() {
    const result = validateEntry({ amount, currency, note });
    const next: Record<string, string | undefined> = { ...result.errors };
    if (!dayId) next.dayId = "Choose the day it belongs to.";
    if (!from) next.from = "Choose the city you leave from.";
    if (!to) next.to = "Choose the city you travel to.";
    setErrors(next);
    if (Object.values(next).some(Boolean) || !from || !to || result.amount === undefined) return;
    await onSubmit({
      dayId,
      mode,
      fromCityId: from.id,
      toCityId: to.id,
      amount: result.amount,
      currency,
      note,
    }).catch(() => undefined);
  }

  return (
    <div className="form-stack rounded border border-[var(--line)] p-4">
      <div className="form-grid">
        <SelectField
          id={`${idPrefix}-day`}
          label="Day"
          value={dayId}
          error={errors.dayId}
          onChange={(event) => setDayId(event.target.value)}
        >
          {itinerary.days.map((day) => (
            <option key={day.id} value={day.id}>
              Day {day.dayNumber} · {formatDay(day.date)}
            </option>
          ))}
        </SelectField>
        <SelectField
          id={`${idPrefix}-mode`}
          label="Mode"
          value={mode}
          onChange={(event) => setMode(event.target.value as TransportMode)}
        >
          {TRANSPORT_MODE_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>{option.label}</option>
          ))}
        </SelectField>
        <CityPicker label="From city" value={from} onChange={setFrom} error={errors.from} />
        <CityPicker label="To city" value={to} onChange={setTo} error={errors.to} />
        <TextField
          id={`${idPrefix}-amount`}
          label="Amount"
          inputMode="decimal"
          value={amount}
          error={errors.amount}
          onChange={(event) => setAmount(event.target.value)}
        />
        <CurrencySelect
          name={`${idPrefix}-currency`}
          preferred={preferredCurrency}
          value={currency}
          error={errors.currency}
          onChange={setCurrency}
        />
        <TextField
          id={`${idPrefix}-note`}
          label="Note (optional)"
          value={note}
          maxLength={NOTE_MAX}
          error={errors.note}
          onChange={(event) => setNote(event.target.value)}
        />
      </div>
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
 * ITN-16: intercity transport costs (mode, from city, to city, amount,
 * currency, day). They stay on their day when days move and are counted
 * as "Intercity transport" in the budget.
 */
export function TransportEditor({ preferredCurrency }: { preferredCurrency?: string }) {
  const { itinerary, busy, mutate } = useItineraryEditor();
  const [adding, setAdding] = useState(false);
  const [editingId, setEditingId] = useState<string>();
  const [toDelete, setToDelete] = useState<TransportEntry>();
  const entries = itinerary.transportEntries;
  const modeLabel = (mode: TransportMode) =>
    TRANSPORT_MODE_OPTIONS.find((option) => option.value === mode)?.label ?? mode;

  return (
    <section className="panel form-stack" aria-labelledby="transport-heading">
      <h2 id="transport-heading" className="card-title">Intercity transport</h2>
      {itinerary.days.length === 0 ? (
        <p className="field-hint">Add a day first: every transport cost belongs to a day.</p>
      ) : entries.length === 0 && !adding ? (
        <p className="field-hint">No transport costs yet.</p>
      ) : null}
      <ul className="grid gap-2">
        {entries.map((entry) =>
          editingId === entry.id ? (
            <li key={entry.id}>
              <TransportForm
                idPrefix={`edit-${entry.id}`}
                initial={entry}
                submitLabel="Save transport"
                preferredCurrency={preferredCurrency}
                onCancel={() => setEditingId(undefined)}
                onSubmit={async (body) => {
                  await mutate(`/transport-entries/${entry.id}`, json("PATCH", body), "Transport cost saved.");
                  setEditingId(undefined);
                }}
              />
            </li>
          ) : (
            <li key={entry.id} className="flex flex-wrap items-center justify-between gap-2 text-sm">
              <span>
                Day {entry.dayNumber ?? "—"}: {modeLabel(entry.mode)} from {entry.fromCityName ?? entry.fromCityId} to{" "}
                {entry.toCityName ?? entry.toCityId} · <strong>{formatMoney(entry.amount, entry.currency)}</strong>
                {entry.note ? ` · ${entry.note}` : ""}
              </span>
              <span className="field-actions">
                <Button variant="ghost" size="small" disabled={busy} onClick={() => setEditingId(entry.id)}>
                  Edit
                </Button>
                <Button variant="ghost" size="small" disabled={busy} onClick={() => setToDelete(entry)}>
                  Delete
                </Button>
              </span>
            </li>
          ),
        )}
      </ul>
      {itinerary.days.length === 0 ? null : adding ? (
        <TransportForm
          idPrefix="new-transport"
          submitLabel="Add transport cost"
          preferredCurrency={preferredCurrency}
          onCancel={() => setAdding(false)}
          onSubmit={async (body) => {
            await mutate("/transport-entries", json("POST", body), "Transport cost added.");
            setAdding(false);
          }}
        />
      ) : entries.length >= MAX_TRANSPORT_ENTRIES ? (
        <p className="field-hint">An itinerary can have at most {MAX_TRANSPORT_ENTRIES} transport costs.</p>
      ) : (
        <div>
          <Button variant="secondary" size="small" disabled={busy} onClick={() => setAdding(true)}>
            Add transport cost
          </Button>
        </div>
      )}
      <ConfirmDialog
        open={toDelete !== undefined}
        title="Delete this transport cost?"
        message="Budget totals are recalculated."
        confirmLabel="Delete cost"
        cancelLabel="Keep it"
        busy={busy}
        onCancel={() => setToDelete(undefined)}
        onConfirm={() => {
          const entry = toDelete;
          if (!entry) return;
          void mutate(`/transport-entries/${entry.id}`, { method: "DELETE" }, "Transport cost deleted.")
            .catch(() => undefined)
            .finally(() => setToDelete(undefined));
        }}
      />
    </section>
  );
}
