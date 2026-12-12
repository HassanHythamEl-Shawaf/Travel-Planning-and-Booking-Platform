"use client";

import { useState } from "react";

import { CurrencySelect } from "@/components/itineraries/currency-select";
import { json, useItineraryEditor } from "@/components/itineraries/editor-context";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { SelectField, TextField } from "@/components/ui/text-field";
import {
  BUDGET_CATEGORY_OPTIONS,
  MAX_BUDGET_ENTRIES_PER_DAY,
  NOTE_MAX,
  validateEntry,
} from "@/lib/itineraries/entries";
import { CATEGORY_LABELS, formatMoney } from "@/lib/itineraries/money";
import type { BudgetCategory, BudgetEntry, Day } from "@/lib/itineraries/types";

function EntryForm({
  idPrefix,
  initial,
  submitLabel,
  preferredCurrency,
  onSubmit,
  onCancel,
}: {
  idPrefix: string;
  initial?: BudgetEntry;
  submitLabel: string;
  preferredCurrency?: string;
  onSubmit: (body: { category: BudgetCategory; amount: number; currency: string; note: string }) => Promise<void>;
  onCancel: () => void;
}) {
  const { busy } = useItineraryEditor();
  const [category, setCategory] = useState<BudgetCategory>(initial?.category ?? "food");
  const [amount, setAmount] = useState(initial ? String(initial.amount) : "");
  const [currency, setCurrency] = useState(initial?.currency ?? preferredCurrency ?? "");
  const [note, setNote] = useState(initial?.note ?? "");
  const [errors, setErrors] = useState<Partial<Record<"amount" | "currency" | "note", string>>>({});

  async function submit() {
    const result = validateEntry({ amount, currency, note });
    setErrors(result.errors);
    if (Object.keys(result.errors).length > 0 || result.amount === undefined) return;
    await onSubmit({ category, amount: result.amount, currency, note }).catch(() => undefined);
  }

  return (
    <div className="form-stack rounded border border-[var(--line)] p-4">
      <div className="form-grid">
        <SelectField
          id={`${idPrefix}-category`}
          label="Category"
          value={category}
          onChange={(event) => setCategory(event.target.value as BudgetCategory)}
        >
          {BUDGET_CATEGORY_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>{option.label}</option>
          ))}
        </SelectField>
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

/** ITN-14: a day's budget entries for food, accommodation, in-city transport and activities. */
export function BudgetEntriesEditor({ day, preferredCurrency }: { day: Day; preferredCurrency?: string }) {
  const { busy, mutate } = useItineraryEditor();
  const [adding, setAdding] = useState(false);
  const [editingId, setEditingId] = useState<string>();
  const [toDelete, setToDelete] = useState<BudgetEntry>();
  const base = `/days/${day.id}/budget-entries`;
  const full = day.budgetEntries.length >= MAX_BUDGET_ENTRIES_PER_DAY;

  return (
    <section className="form-stack" aria-label={`Budget entries of day ${day.dayNumber}`}>
      <h4 className="field-label">Budget entries</h4>
      {day.budgetEntries.length === 0 && !adding ? (
        <p className="field-hint">No budget entries yet.</p>
      ) : null}
      <ul className="grid gap-2">
        {day.budgetEntries.map((entry) =>
          editingId === entry.id ? (
            <li key={entry.id}>
              <EntryForm
                idPrefix={`edit-${entry.id}`}
                initial={entry}
                submitLabel="Save entry"
                preferredCurrency={preferredCurrency}
                onCancel={() => setEditingId(undefined)}
                onSubmit={async (body) => {
                  await mutate(`${base}/${entry.id}`, json("PATCH", body), "Budget entry saved.");
                  setEditingId(undefined);
                }}
              />
            </li>
          ) : (
            <li key={entry.id} className="flex flex-wrap items-center justify-between gap-2 text-sm">
              <span>
                {CATEGORY_LABELS[entry.category]}: <strong>{formatMoney(entry.amount, entry.currency)}</strong>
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
      {adding ? (
        <EntryForm
          idPrefix={`new-entry-${day.id}`}
          submitLabel="Add entry"
          preferredCurrency={preferredCurrency}
          onCancel={() => setAdding(false)}
          onSubmit={async (body) => {
            await mutate(base, json("POST", body), "Budget entry added.");
            setAdding(false);
          }}
        />
      ) : full ? (
        <p className="field-hint">A day can have at most {MAX_BUDGET_ENTRIES_PER_DAY} budget entries.</p>
      ) : (
        <div>
          <Button variant="secondary" size="small" disabled={busy} onClick={() => setAdding(true)}>
            Add budget entry
          </Button>
        </div>
      )}
      <ConfirmDialog
        open={toDelete !== undefined}
        title="Delete this budget entry?"
        message="Budget totals are recalculated."
        confirmLabel="Delete entry"
        cancelLabel="Keep it"
        busy={busy}
        onCancel={() => setToDelete(undefined)}
        onConfirm={() => {
          const entry = toDelete;
          if (!entry) return;
          void mutate(`${base}/${entry.id}`, { method: "DELETE" }, "Budget entry deleted.")
            .catch(() => undefined)
            .finally(() => setToDelete(undefined));
        }}
      />
    </section>
  );
}
