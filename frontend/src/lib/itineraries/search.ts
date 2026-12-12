// Public itinerary search (ITN-21): filters read from the URL, checked, and
// turned into the API query for GET /api/itineraries.

import { MAX_DAYS } from "./form";

export const SEARCH_QUERY_MAX = 100;

export interface SearchFilters {
  q?: string;
  country?: string;
  cityId?: string;
  minDays?: string;
  maxDays?: string;
}

export type SearchErrors = Partial<Record<keyof SearchFilters, string>>;

type Raw = Record<string, string | string[] | undefined>;

const first = (value: string | string[] | undefined) =>
  (Array.isArray(value) ? value[0] : value)?.trim() || undefined;

/** Reads the filters from ?q=&country=&cityId=&minDays=&maxDays=. */
export function filtersFrom(raw: Raw): SearchFilters {
  const filters: SearchFilters = {
    q: first(raw.q),
    country: first(raw.country)?.toUpperCase(),
    cityId: first(raw.cityId),
    minDays: first(raw.minDays),
    maxDays: first(raw.maxDays),
  };
  return Object.fromEntries(
    Object.entries(filters).filter(([, value]) => value !== undefined),
  ) as SearchFilters;
}

const DAYS = /^\d{1,2}$/;

/** Field-level checks before the search runs (GEN-02); the API checks again. */
export function validateFilters(filters: SearchFilters): SearchErrors {
  const errors: SearchErrors = {};
  if (filters.q && filters.q.length > SEARCH_QUERY_MAX) {
    errors.q = `Use at most ${SEARCH_QUERY_MAX} characters.`;
  }
  if (filters.country && !/^[A-Z]{2}$/.test(filters.country)) {
    errors.country = "Choose a country from the list.";
  }
  for (const key of ["minDays", "maxDays"] as const) {
    const value = filters[key];
    if (value !== undefined && (!DAYS.test(value) || Number(value) > MAX_DAYS)) {
      errors[key] = `Enter a whole number from 0 to ${MAX_DAYS}.`;
    }
  }
  if (
    !errors.minDays &&
    !errors.maxDays &&
    filters.minDays !== undefined &&
    filters.maxDays !== undefined &&
    Number(filters.minDays) > Number(filters.maxDays)
  ) {
    errors.maxDays = "The maximum can't be less than the minimum.";
  }
  return errors;
}

/** The API query string for valid filters and a page. */
export function searchQuery(filters: SearchFilters, page: number): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(filters)) {
    if (value) params.set(key, value);
  }
  if (page > 1) params.set("page", String(page));
  return params.toString();
}
