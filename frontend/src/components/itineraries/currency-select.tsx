"use client";

import { useEffect, useState } from "react";

import { SelectField } from "@/components/ui/text-field";
import { apiRequest } from "@/lib/api/client";
import type { Paginated } from "@/lib/itineraries/types";

interface CurrencyOption {
  id: string;
}

let cached: Promise<string[]> | undefined;

/**
 * The supported currencies seeded from Countries.csv (GET /api/currencies,
 * 10 per page). The list is short, so it is read once, all pages, and kept
 * for the rest of the visit.
 */
export function loadCurrencies(): Promise<string[]> {
  cached ??= (async () => {
    const codes: string[] = [];
    for (let page = 1; page <= 30; page += 1) {
      const result = await apiRequest<Paginated<CurrencyOption>>(`/currencies?page=${page}`);
      codes.push(...result.items.map((c) => c.id));
      if (page >= result.totalPages) break;
    }
    return codes.sort();
  })().catch((error: unknown) => {
    cached = undefined;
    throw error;
  });
  return cached;
}

/** Test helper: forget the cached list. */
export function resetCurrencyCache(): void {
  cached = undefined;
}

export function CurrencySelect({
  name,
  label = "Currency",
  value,
  onChange,
  error,
  optional = false,
  preferred,
}: {
  name: string;
  label?: string;
  value: string;
  onChange: (code: string) => void;
  error?: string;
  optional?: boolean;
  preferred?: string;
}) {
  const [codes, setCodes] = useState<string[]>([]);
  const [loadError, setLoadError] = useState<string>();

  useEffect(() => {
    let cancelled = false;
    loadCurrencies()
      .then((list) => {
        if (!cancelled) setCodes(list);
      })
      .catch(() => {
        if (!cancelled) setLoadError("The currency list could not be loaded.");
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const options = preferred && codes.includes(preferred)
    ? [preferred, ...codes.filter((c) => c !== preferred)]
    : codes;

  return (
    <SelectField
      name={name}
      label={label}
      value={value}
      error={error ?? loadError}
      onChange={(event) => onChange(event.target.value)}
    >
      <option value="">{optional ? "No cost" : "Choose…"}</option>
      {options.map((code) => (
        <option key={code} value={code}>
          {code}
        </option>
      ))}
    </SelectField>
  );
}
