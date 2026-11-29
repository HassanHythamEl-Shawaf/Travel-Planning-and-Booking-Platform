"use client";

import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import type { FormEvent } from "react";

import { Button } from "@/components/ui/button";
import { SelectField, TextField } from "@/components/ui/text-field";

export interface FilterField {
  name: string;
  label: string;
  type: "text" | "select" | "date" | "hidden";
  options?: { value: string; label: string }[];
  placeholder?: string;
}

/**
 * Filters live in the URL (search params), so the server page re-renders with
 * them and the result can be bookmarked. Submitting always resets to page 1.
 */
export function FilterForm({
  fields,
  values,
  dateRange,
  submitLabel = "Apply filters",
}: {
  fields: FilterField[];
  values: Record<string, string>;
  /** [from, to] field names checked for from ≤ to before submitting. */
  dateRange?: [string, string];
  submitLabel?: string;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [rangeError, setRangeError] = useState("");

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const query = new URLSearchParams();
    for (const field of fields) {
      const value = String(data.get(field.name) ?? "").trim();
      if (value) query.set(field.name, value);
    }
    if (dateRange) {
      const [from, to] = dateRange.map((name) => query.get(name));
      // ISO dates (yyyy-mm-dd) compare correctly as strings.
      if (from && to && from > to) {
        setRangeError("The end date must be on or after the start date.");
        return;
      }
    }
    setRangeError("");
    const text = query.toString();
    router.push(text ? `${pathname}?${text}` : pathname);
  }

  const hidden = fields.filter((field) => field.type === "hidden");
  const visible = fields.filter((field) => field.type !== "hidden");
  const clearQuery = new URLSearchParams(
    hidden.flatMap((field) => (values[field.name] ? [[field.name, values[field.name]]] : [])),
  ).toString();

  return (
    <form className="panel form-stack" onSubmit={submit} role="search">
      {hidden.map((field) => (
        <input key={field.name} type="hidden" name={field.name} defaultValue={values[field.name] ?? ""} />
      ))}
      <div className="form-grid">
        {visible.map((field) =>
          field.type === "select" ? (
            <SelectField
              key={field.name}
              id={`filter-${field.name}`}
              name={field.name}
              label={field.label}
              defaultValue={values[field.name] ?? ""}
            >
              {field.options?.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </SelectField>
          ) : (
            <TextField
              key={field.name}
              id={`filter-${field.name}`}
              name={field.name}
              label={field.label}
              type={field.type}
              placeholder={field.placeholder}
              defaultValue={values[field.name] ?? ""}
              error={dateRange?.[1] === field.name ? rangeError || undefined : undefined}
            />
          ),
        )}
      </div>
      <div className="field-actions">
        <Button type="submit">{submitLabel}</Button>
        <Button
          variant="secondary"
          onClick={() => router.push(clearQuery ? `${pathname}?${clearQuery}` : pathname)}
        >
          Clear
        </Button>
      </div>
    </form>
  );
}
