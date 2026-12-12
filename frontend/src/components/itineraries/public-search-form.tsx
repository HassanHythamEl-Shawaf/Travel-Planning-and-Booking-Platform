"use client";

import Form from "next/form";
import Link from "next/link";
import { useState } from "react";

import { CityPicker, CountryPicker } from "@/components/itineraries/reference-picker";
import type { PickedCity } from "@/components/itineraries/reference-picker";
import { Button } from "@/components/ui/button";
import { TextField } from "@/components/ui/text-field";
import { MAX_DAYS } from "@/lib/itineraries/form";
import { SEARCH_QUERY_MAX, validateFilters } from "@/lib/itineraries/search";
import type { SearchErrors, SearchFilters } from "@/lib/itineraries/search";
import type { CountryRef } from "@/lib/itineraries/types";

/**
 * ITN-21: keyword (title, country or city), duration from/to and a
 * country or city filter. It submits as a GET form, so every search has
 * its own URL and the results page is rendered on the server.
 */
export function PublicSearchForm({
  initial,
  initialErrors,
  initialCountry,
  initialCity,
}: {
  initial: SearchFilters;
  initialErrors: SearchErrors;
  initialCountry: CountryRef | null;
  initialCity: PickedCity | null;
}) {
  const [country, setCountry] = useState<CountryRef | null>(initialCountry);
  const [city, setCity] = useState<PickedCity | null>(initialCity);
  const [errors, setErrors] = useState<SearchErrors>(initialErrors);

  return (
    <Form
      action="/itineraries/public"
      className="panel form-stack"
      onSubmit={(event) => {
        const data = new FormData(event.currentTarget);
        const values: SearchFilters = {
          q: String(data.get("q") ?? "").trim() || undefined,
          minDays: String(data.get("minDays") ?? "") || undefined,
          maxDays: String(data.get("maxDays") ?? "") || undefined,
          country: country?.code,
          cityId: city?.id,
        };
        const next = validateFilters(values);
        setErrors(next);
        if (Object.keys(next).length > 0) event.preventDefault();
      }}
    >
      <TextField
        label="Keyword"
        name="q"
        type="search"
        defaultValue={initial.q}
        maxLength={SEARCH_QUERY_MAX}
        error={errors.q}
        hint="Matches the title, a country or a city."
      />
      <div className="form-grid">
        <CountryPicker value={country} onChange={setCountry} error={errors.country} />
        <div className="form-stack">
          <CityPicker key={city?.id ?? "any"} label="City" value={city} onChange={setCity} error={errors.cityId} />
          {city ? (
            <div>
              <Button variant="ghost" size="small" onClick={() => setCity(null)}>
                Any city
              </Button>
            </div>
          ) : null}
        </div>
        <TextField
          label="At least (days)"
          name="minDays"
          type="number"
          min={0}
          max={MAX_DAYS}
          defaultValue={initial.minDays}
          error={errors.minDays}
        />
        <TextField
          label="At most (days)"
          name="maxDays"
          type="number"
          min={0}
          max={MAX_DAYS}
          defaultValue={initial.maxDays}
          error={errors.maxDays}
        />
      </div>
      {country ? <input type="hidden" name="country" value={country.code} /> : null}
      {city ? <input type="hidden" name="cityId" value={city.id} /> : null}
      <div className="field-actions">
        <Button type="submit">Search itineraries</Button>
        <Link className="text-link" href="/itineraries/public">
          Clear filters
        </Link>
      </div>
    </Form>
  );
}
