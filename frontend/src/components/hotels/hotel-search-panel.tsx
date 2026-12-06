"use client";

import Form from "next/form";
import { useId, useState, type FormEvent } from "react";

import { Button } from "@/components/ui/button";
import { SelectField, TextField } from "@/components/ui/text-field";
import {
  HOTEL_SEARCH_DEFAULTS,
  HOTEL_SORT_OPTIONS,
  readHotelSearchValues,
  validateHotelSearch,
  validateHotelSearchCounts,
  type HotelSearchErrors,
  type HotelSearchValues,
} from "@/lib/hotels/search";
import { MAX_GUESTS, MAX_ROOMS } from "@/lib/itineraries/lookups";

type PanelErrors = HotelSearchErrors & { group?: string };

export interface HotelSearchGroupOption {
  value: string;
  label: string;
}

interface HotelSearchPanelProps {
  action?: string;
  initialValues?: HotelSearchValues;
  initialErrors?: PanelErrors;
  today?: string;
  itinerary?: {
    groups: readonly HotelSearchGroupOption[];
    initialGroup?: string;
  };
}

export function HotelSearchPanel({
  action = "/hotels",
  initialValues,
  initialErrors = {},
  today,
  itinerary,
}: HotelSearchPanelProps) {
  const id = useId();
  const [errors, setErrors] = useState(initialErrors);
  const values = { ...HOTEL_SEARCH_DEFAULTS, ...initialValues };
  const field = (name: keyof PanelErrors) => ({
    id: `${id}-${name}`,
    name,
    defaultValue: name === "group" ? itinerary?.initialGroup ?? itinerary?.groups[0]?.value : values[name],
    error: errors[name],
  });

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    const form = event.currentTarget;
    const data = new FormData(form);
    const submitted = readHotelSearchValues(Object.fromEntries(data));
    const nextErrors: PanelErrors = {};
    if (itinerary) {
      if (!itinerary.groups.some((group) => group.value === data.get("group"))) {
        nextErrors.group = "Choose one of the itinerary's city groups.";
      }
      Object.assign(nextErrors, validateHotelSearchCounts(
        submitted.guests ?? "",
        submitted.rooms ?? "",
        // Match the lookup page's existing count limits and digit check.
        { guests: MAX_GUESTS, rooms: MAX_ROOMS, maxDigits: 3 },
      ));
    } else {
      Object.assign(nextErrors, validateHotelSearch(submitted, today));
    }

    for (const name of ["minPrice", "maxPrice", "minRating"] as const) {
      const input = form.elements.namedItem(name);
      if (input instanceof HTMLInputElement && input.validity.badInput) {
        nextErrors[name] = "Enter a valid number.";
      }
    }
    setErrors(nextErrors);
    const [firstInvalidField] = Object.keys(nextErrors);
    if (firstInvalidField) {
      event.preventDefault();
      const input = form.elements.namedItem(firstInvalidField);
      if (input instanceof HTMLElement) input.focus();
    }
  }

  return (
    <Form action={action} onSubmit={handleSubmit} noValidate className="panel form-stack">
      <div className="form-grid">
        {itinerary ? (
          <SelectField {...field("group")} label="City group" required>
            {itinerary.groups.map(({ value, label }) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </SelectField>
        ) : (
          <>
            <div className="col-span-full">
              <TextField {...field("destination")} label="City or country" type="search" required />
            </div>
            <TextField {...field("checkIn")} label="Check-in" type="date" min={today} required />
            <TextField {...field("checkOut")} label="Check-out" type="date" required />
          </>
        )}
        <TextField {...field("guests")} label="Guests" type="number" min={1} max={itinerary ? MAX_GUESTS : undefined} required />
        <TextField {...field("rooms")} label="Rooms" type="number" min={1} max={itinerary ? MAX_ROOMS : undefined} required />
        {!itinerary && (
          <>
            <TextField {...field("minPrice")} label="Minimum nightly price (USD)" type="number" min={0} step="any" />
            <TextField {...field("maxPrice")} label="Maximum nightly price (USD)" type="number" min={0} step="any" />
            <TextField {...field("minRating")} label="Minimum guest rating" type="number" min={0} max={5} step="any" hint="From 0 to 5." />
            <SelectField {...field("sortBy")} label="Sort by">
              {HOTEL_SORT_OPTIONS.map(({ value, label }) => (
                <option key={value} value={value}>{label}</option>
              ))}
            </SelectField>
          </>
        )}
      </div>
      <div>
        <Button type="submit">Search hotels</Button>
      </div>
    </Form>
  );
}
