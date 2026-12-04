"use client";

import { useEffect, useId, useState } from "react";

import { Button } from "@/components/ui/button";
import { apiRequest } from "@/lib/api/client";
import type {
  CityOption,
  CountryOption,
  CountryRef,
  Paginated,
} from "@/lib/itineraries/types";

/**
 * Searches the seeded reference lists (GET /countries, /cities: paginated,
 * 10 per page) as the user types, so the picker never loads thousands of
 * rows. The backend still rejects unknown codes (GEN-13).
 */
function useReferenceSearch<T>(
  path: string,
  search: string,
  extra = "",
  enabled = true,
) {
  const [results, setResults] = useState<T[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string>();

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    const handle = window.setTimeout(async () => {
      setLoading(true);
      setError(undefined);
      try {
        const params = new URLSearchParams(extra);
        if (search.trim()) params.set("search", search.trim());
        const page = await apiRequest<Paginated<T>>(`${path}?${params}`);
        if (!cancelled) setResults(page.items);
      } catch {
        if (!cancelled) setError("The list could not be loaded. Try again.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, 250);
    return () => {
      cancelled = true;
      window.clearTimeout(handle);
    };
  }, [path, search, extra, enabled]);

  return { results, loading, error };
}

function SearchList<T extends { id: string }>({
  listId,
  results,
  loading,
  error,
  isSelected,
  label,
  onPick,
}: {
  listId: string;
  results: T[];
  loading: boolean;
  error?: string;
  isSelected: (item: T) => boolean;
  label: (item: T) => string;
  onPick: (item: T) => void;
}) {
  if (error) return <p className="field-error" role="alert">{error}</p>;
  if (loading && results.length === 0) {
    return <p className="field-hint" role="status">Searching…</p>;
  }
  if (results.length === 0) return <p className="field-hint">No matches.</p>;
  return (
    <ul
      className="mt-2 grid max-h-56 gap-1 overflow-y-auto rounded border border-[var(--line)] bg-white p-1"
      id={listId}
      role="listbox"
    >
      {results.map((item) => (
        <li key={item.id} role="option" aria-selected={isSelected(item)}>
          <button
            type="button"
            className="w-full rounded px-3 py-2 text-left text-sm hover:bg-[var(--mint)] disabled:text-[var(--ink-soft)]"
            disabled={isSelected(item)}
            onClick={() => onPick(item)}
          >
            {label(item)}
            {isSelected(item) ? " · added" : ""}
          </button>
        </li>
      ))}
    </ul>
  );
}

/** ITN-01: one or more countries from the predefined list. */
export function CountryMultiPicker({
  value,
  onChange,
  error,
  max,
}: {
  value: CountryRef[];
  onChange: (next: CountryRef[]) => void;
  error?: string;
  max: number;
}) {
  const id = useId();
  const [search, setSearch] = useState("");
  const searching = search.trim().length > 0;
  const { results, loading, error: loadError } = useReferenceSearch<CountryOption>(
    "/countries",
    search,
    "",
    searching,
  );
  const chosen = new Set(value.map((c) => c.code));

  return (
    <fieldset className="field min-w-0" aria-describedby={error ? `${id}-error` : undefined}>
      <legend className="field-label">Countries</legend>
      {value.length > 0 ? (
        <ul className="flex flex-wrap gap-2" aria-label="Chosen countries">
          {value.map((country) => (
            <li
              className="flex items-center gap-1 rounded-full bg-[var(--sage)] px-3 py-1 text-sm"
              key={country.code}
            >
              {country.name ?? country.code}
              <button
                type="button"
                className="px-1 text-base leading-none"
                aria-label={`Remove ${country.name ?? country.code}`}
                onClick={() => onChange(value.filter((c) => c.code !== country.code))}
              >
                ×
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="field-hint">No countries chosen yet.</p>
      )}
      <input
        className={`input ${error ? "input-invalid" : ""}`}
        type="search"
        aria-label="Search countries"
        aria-controls={`${id}-list`}
        aria-invalid={Boolean(error)}
        placeholder="Search countries by name or code"
        value={search}
        onChange={(event) => setSearch(event.target.value)}
      />
      {value.length >= max ? (
        <p className="field-hint">You can choose up to {max} countries.</p>
      ) : !searching ? (
        <p className="field-hint">Type a country name or code, then choose it from the list.</p>
      ) : (
        <SearchList
          listId={`${id}-list`}
          results={results}
          loading={loading}
          error={loadError}
          isSelected={(c) => chosen.has(c.id)}
          label={(c) => `${c.name} (${c.id})`}
          onPick={(c) => {
            onChange([...value, { code: c.id, name: c.name }]);
            setSearch("");
          }}
        />
      )}
      {error ? <p className="field-error" id={`${id}-error`}>{error}</p> : null}
    </fieldset>
  );
}

export interface PickedCity {
  id: string;
  name: string | null;
}

/** ITN-05: a city from the seeded list shared with hotels and airports. */
export function CityPicker({
  label = "City",
  value,
  onChange,
  error,
  countryCode = "",
}: {
  label?: string;
  value: PickedCity | null;
  onChange: (next: PickedCity) => void;
  error?: string;
  countryCode?: string;
}) {
  const id = useId();
  const [search, setSearch] = useState("");
  const [open, setOpen] = useState(value === null);
  const extra = countryCode ? `countryCode=${encodeURIComponent(countryCode)}` : "";
  const { results, loading, error: loadError } = useReferenceSearch<CityOption>(
    "/cities",
    search,
    extra,
    open && search.trim().length > 0,
  );

  return (
    <fieldset className="field min-w-0" aria-describedby={error ? `${id}-error` : undefined}>
      <legend className="field-label">{label}</legend>
      {value && !open ? (
        <div className="flex items-center justify-between gap-3">
          <strong>{value.name ?? value.id}</strong>
          <Button variant="ghost" size="small" onClick={() => setOpen(true)}>
            Change
          </Button>
        </div>
      ) : (
        <>
          <input
            className={`input ${error ? "input-invalid" : ""}`}
            type="search"
            aria-label={`Search ${label.toLowerCase()}`}
            aria-controls={`${id}-list`}
            aria-invalid={Boolean(error)}
            placeholder="Search cities by name"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
          {search.trim().length === 0 ? (
            <p className="field-hint">Type a city name, then choose it from the list.</p>
          ) : (
            <SearchList
              listId={`${id}-list`}
              results={results}
              loading={loading}
              error={loadError}
              isSelected={(c) => c.id === value?.id}
              label={(c) => `${c.name}, ${c.countryCode}`}
              onPick={(c) => {
                onChange({ id: c.id, name: c.name });
                setOpen(false);
                setSearch("");
              }}
            />
          )}
          {value ? (
            <Button variant="ghost" size="small" onClick={() => setOpen(false)}>
              Keep {value.name ?? value.id}
            </Button>
          ) : null}
        </>
      )}
      {error ? <p className="field-error" id={`${id}-error`}>{error}</p> : null}
    </fieldset>
  );
}

/** A single country (public search filter, ITN-21). */
export function CountryPicker({
  value,
  onChange,
  error,
}: {
  value: CountryRef | null;
  onChange: (next: CountryRef | null) => void;
  error?: string;
}) {
  const id = useId();
  const [search, setSearch] = useState("");
  const searching = search.trim().length > 0;
  const { results, loading, error: loadError } = useReferenceSearch<CountryOption>(
    "/countries",
    search,
    "",
    searching,
  );

  return (
    <fieldset className="field min-w-0" aria-describedby={error ? `${id}-error` : undefined}>
      <legend className="field-label">Country</legend>
      {value ? (
        <div className="flex items-center justify-between gap-3">
          <strong>{value.name ?? value.code}</strong>
          <Button variant="ghost" size="small" onClick={() => onChange(null)}>
            Any country
          </Button>
        </div>
      ) : (
        <>
          <input
            className={`input ${error ? "input-invalid" : ""}`}
            type="search"
            aria-label="Search country filter"
            aria-controls={`${id}-list`}
            aria-invalid={Boolean(error)}
            placeholder="Any country"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
          {searching ? (
            <SearchList
              listId={`${id}-list`}
              results={results}
              loading={loading}
              error={loadError}
              isSelected={() => false}
              label={(c) => `${c.name} (${c.id})`}
              onPick={(c) => {
                onChange({ code: c.id, name: c.name });
                setSearch("");
              }}
            />
          ) : null}
        </>
      )}
      {error ? <p className="field-error" id={`${id}-error`}>{error}</p> : null}
    </fieldset>
  );
}
