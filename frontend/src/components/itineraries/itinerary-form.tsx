"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { FormEvent } from "react";

import { CountryMultiPicker } from "@/components/itineraries/reference-picker";
import { Button } from "@/components/ui/button";
import { TextField } from "@/components/ui/text-field";
import { useToast } from "@/components/ui/toast-provider";
import { apiRequest, isApiError } from "@/lib/api/client";
import {
  fieldForMessage,
  ITINERARY_FIELD_ALIASES,
  MAX_COUNTRIES,
  TITLE_MAX,
  validateItinerary,
} from "@/lib/itineraries/form";
import type { ItineraryFormErrors, ItineraryFormField } from "@/lib/itineraries/form";
import { revalidatePublicItinerary } from "@/lib/itineraries/revalidate";
import type { CountryRef, Itinerary } from "@/lib/itineraries/types";

const FIELDS: readonly ItineraryFormField[] = ["title", "countries", "startDate"];

/** ITN-01: create an itinerary, or edit its title, countries and start date. */
export function ItineraryForm({ itinerary }: { itinerary?: Itinerary }) {
  const router = useRouter();
  const { showToast } = useToast();
  const [title, setTitle] = useState(itinerary?.title ?? "");
  const [countries, setCountries] = useState<CountryRef[]>(itinerary?.countries ?? []);
  const [startDate, setStartDate] = useState(itinerary?.startDate ?? "");
  const [errors, setErrors] = useState<ItineraryFormErrors>({});
  const [formError, setFormError] = useState("");
  const [busy, setBusy] = useState(false);
  const editing = itinerary !== undefined;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = { title, countries: countries.map((c) => c.code), startDate };
    const nextErrors = validateItinerary(values);
    setErrors(nextErrors);
    setFormError("");
    if (Object.keys(nextErrors).length > 0) return;

    setBusy(true);
    try {
      const saved = await apiRequest<Itinerary>(
        editing ? `/itineraries/${itinerary.id}` : "/itineraries",
        {
          method: editing ? "PATCH" : "POST",
          body: JSON.stringify({ ...values, title: title.trim() }),
        },
      );
      if (editing) {
        await revalidatePublicItinerary(saved.id);
        showToast("Itinerary details saved.");
        router.refresh();
      } else {
        showToast("Itinerary created. Add your first day.");
        router.push(`/itineraries/${saved.id}/edit`);
      }
    } catch (error) {
      if (!isApiError(error)) {
        setFormError("The itinerary could not be saved. Please try again.");
        return;
      }
      const field = fieldForMessage(error.message, FIELDS, ITINERARY_FIELD_ALIASES);
      if (field) setErrors({ [field]: error.message });
      else setFormError(error.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="panel form-stack" noValidate onSubmit={(event) => void submit(event)}>
      {formError ? <p className="form-alert" role="alert">{formError}</p> : null}
      <TextField
        label="Title"
        name="title"
        value={title}
        maxLength={TITLE_MAX}
        required
        error={errors.title}
        hint={`Up to ${TITLE_MAX} characters.`}
        onChange={(event) => setTitle(event.target.value)}
      />
      <CountryMultiPicker
        value={countries}
        onChange={setCountries}
        error={errors.countries}
        max={MAX_COUNTRIES}
      />
      <TextField
        label="Start date"
        name="startDate"
        type="date"
        value={startDate}
        required
        error={errors.startDate}
        hint="Day 1's date. Every day's date follows from it."
        onChange={(event) => setStartDate(event.target.value)}
      />
      <div className="field-actions">
        <Button type="submit" disabled={busy}>
          {busy ? "Saving…" : editing ? "Save details" : "Create itinerary"}
        </Button>
        {editing ? null : (
          <Link className="button button-ghost button-default" href="/itineraries">
            Cancel
          </Link>
        )}
      </div>
    </form>
  );
}
