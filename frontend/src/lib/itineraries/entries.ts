// Rules for activities (ITN-10), budget entries (ITN-14) and intercity
// transport (ITN-16), mirroring the backend DTOs for field-level messages.
// The backend stays the authority.

import type { BudgetCategory, TransportMode } from "./types";

export const ACTIVITY_NAME_MAX = 100;
export const ACTIVITY_DESCRIPTION_MAX = 1000;
export const NOTE_MAX = 200;
export const MAX_AMOUNT = 100_000_000;
export const MAX_ACTIVITIES_PER_DAY = 20;
export const MAX_BUDGET_ENTRIES_PER_DAY = 30;
export const MAX_TRANSPORT_ENTRIES = 100;
export const MAX_ACTIVITY_IMAGES = 5;

export const BUDGET_CATEGORY_OPTIONS: { value: BudgetCategory; label: string }[] = [
  { value: "food", label: "Food" },
  { value: "accommodation", label: "Accommodation" },
  { value: "in_city_transport", label: "In-city transport" },
  { value: "activities", label: "Activities" },
];

export const TRANSPORT_MODE_OPTIONS: { value: TransportMode; label: string }[] = [
  { value: "flight", label: "Flight" },
  { value: "train", label: "Train" },
  { value: "bus", label: "Bus" },
  { value: "car", label: "Car" },
  { value: "ferry", label: "Ferry" },
  { value: "other", label: "Other" },
];

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const AMOUNT = /^\d{1,9}(\.\d{1,2})?$/;

/**
 * Checks a typed amount: a number, 0 or more, at most 2 decimals, not over
 * the backend maximum. Returns the number, or an error message.
 */
export function parseAmount(raw: string): { value?: number; error?: string } {
  const text = raw.trim();
  if (!text) return { error: "Enter an amount." };
  if (!AMOUNT.test(text)) {
    return { error: "Enter 0 or more, with at most 2 decimals." };
  }
  const value = Number(text);
  if (value > MAX_AMOUNT) return { error: "That amount is too large." };
  return { value };
}

export interface ActivityInput {
  name: string;
  description: string;
  time: string;
  cost: string;
  currency: string;
}

export type ActivityErrors = Partial<Record<keyof ActivityInput, string>>;

/** ITN-10: name required; time, cost and currency optional (cost with currency). */
export function validateActivity(input: ActivityInput): {
  errors: ActivityErrors;
  body?: {
    name: string;
    description: string;
    time: string | null;
    cost: number | null;
    currency: string | null;
  };
} {
  const errors: ActivityErrors = {};
  const name = input.name.trim();
  if (!name) errors.name = "Enter the activity's name.";
  else if (name.length > ACTIVITY_NAME_MAX) errors.name = `Use at most ${ACTIVITY_NAME_MAX} characters.`;
  if (input.description.length > ACTIVITY_DESCRIPTION_MAX) {
    errors.description = `Use at most ${ACTIVITY_DESCRIPTION_MAX} characters.`;
  }
  if (input.time && !TIME.test(input.time)) errors.time = "Use a 24-hour time like 09:30.";

  let cost: number | null = null;
  if (input.cost.trim()) {
    const parsed = parseAmount(input.cost);
    if (parsed.error) errors.cost = parsed.error;
    else cost = parsed.value ?? null;
    if (!input.currency) errors.currency = "Choose the cost's currency.";
  } else if (input.currency) {
    errors.cost = "Enter the cost, or clear the currency.";
  }

  if (Object.keys(errors).length > 0) return { errors };
  return {
    errors,
    body: {
      name,
      description: input.description,
      time: input.time || null,
      cost,
      currency: cost === null ? null : input.currency,
    },
  };
}

export interface EntryInput {
  amount: string;
  currency: string;
  note: string;
}

/** ITN-14 / ITN-16: amount (0 or more), currency and an optional note. */
export function validateEntry(input: EntryInput): {
  errors: Partial<Record<keyof EntryInput, string>>;
  amount?: number;
} {
  const errors: Partial<Record<keyof EntryInput, string>> = {};
  const parsed = parseAmount(input.amount);
  if (parsed.error) errors.amount = parsed.error;
  if (!input.currency) errors.currency = "Choose a currency.";
  if (input.note.length > NOTE_MAX) errors.note = `Use at most ${NOTE_MAX} characters.`;
  return { errors, amount: parsed.value };
}
