// Form rules and helpers for the itinerary pages. The backend stays the
// authority (GEN-13); these only give quick, field-level feedback (GEN-02).

export const TITLE_MAX = 100;
export const MAX_COUNTRIES = 30;
export const MAX_DAYS = 60;

export interface ItineraryFormValues {
  title: string;
  countries: string[];
  startDate: string;
}

export type ItineraryFormField = keyof ItineraryFormValues;
export type ItineraryFormErrors = Partial<Record<ItineraryFormField, string>>;

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

/** True for a real calendar date written as YYYY-MM-DD. */
export function isDateOnly(value: string): boolean {
  if (!DATE_ONLY.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value);
}

/** ITN-01: required title (max 100), one or more countries, a start date. */
export function validateItinerary(
  values: ItineraryFormValues,
): ItineraryFormErrors {
  const errors: ItineraryFormErrors = {};
  const title = values.title.trim();
  if (!title) errors.title = "Enter a title.";
  else if (title.length > TITLE_MAX) {
    errors.title = `Use at most ${TITLE_MAX} characters.`;
  }
  if (values.countries.length === 0) {
    errors.countries = "Choose at least one country.";
  } else if (values.countries.length > MAX_COUNTRIES) {
    errors.countries = `Choose at most ${MAX_COUNTRIES} countries.`;
  }
  if (!values.startDate) errors.startDate = "Choose a start date.";
  else if (!isDateOnly(values.startDate)) {
    errors.startDate = "Enter a valid date.";
  }
  return errors;
}

/**
 * Puts a backend validation message under the field it is about, e.g.
 * "title must be shorter than or equal to 100 characters" → title. Anything
 * else stays a form-level message.
 */
export function fieldForMessage<F extends string>(
  message: string,
  fields: readonly F[],
  aliases: Partial<Record<F, string[]>> = {},
): F | undefined {
  const text = ` ${message.toLowerCase()} `;
  return [...fields]
    .sort((a, b) => b.length - a.length)
    .find((field) => {
      const words = field.replace(/([a-z])([A-Z])/g, "$1 $2").toLowerCase();
      const terms = [field.toLowerCase(), words, ...(aliases[field] ?? [])];
      return terms.some((term) => text.includes(` ${term} `) || text.includes(` ${term}:`));
    });
}

/** Aliases for the itinerary form: "Unknown country: XX" is about countries. */
export const ITINERARY_FIELD_ALIASES = {
  countries: ["country"],
  startDate: ["start date"],
};

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/**
 * "2026-12-20" → "Sun 20 Dec 2026". Built by hand, not with Intl, so the
 * server and the browser always render the same text (no hydration mismatch).
 */
export function formatDay(date: string | null): string {
  if (!date || !isDateOnly(date)) return "—";
  const d = new Date(`${date}T00:00:00Z`);
  return `${WEEKDAYS[d.getUTCDay()]} ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

/** "2026-12-20T10:00:00Z" → "20 Dec 2026" (UTC). */
export function formatTimestamp(value: string | null): string {
  if (!value) return "—";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "—";
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

export function countryNames(countries: { code: string; name: string | null }[]): string {
  return countries.map((c) => c.name ?? c.code).join(", ") || "—";
}

/** Reads ?page= as a positive integer (GEN-05), default 1. */
export function pageFrom(value: string | string[] | undefined): number {
  const raw = Array.isArray(value) ? value[0] : value;
  return raw && /^[1-9]\d{0,5}$/.test(raw) ? Number(raw) : 1;
}
