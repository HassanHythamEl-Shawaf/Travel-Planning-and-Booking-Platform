"use client";

import Form from "next/form";
import { useId, useState, type FormEvent } from "react";

import { Button } from "@/components/ui/button";
import { TextField } from "@/components/ui/text-field";
import { MAX_ROOMS_PER_BOOKING, readHotelStay, validateHotelStay, type HotelStayErrors, type HotelStayValues } from "@/lib/hotels/details";

export function HotelStayForm({ action, values, initialErrors, today }: {
  action: string;
  values: HotelStayValues;
  initialErrors: HotelStayErrors;
  today: string;
}) {
  const id = useId();
  const [errors, setErrors] = useState(initialErrors);
  const field = (name: keyof HotelStayValues) => ({
    id: `${id}-${name}`, name, defaultValue: values[name], error: errors[name], required: true,
  });

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    const form = event.currentTarget;
    const nextErrors = validateHotelStay(readHotelStay(Object.fromEntries(new FormData(form))), today);
    setErrors(nextErrors);
    const [firstError] = Object.keys(nextErrors);
    if (firstError) {
      event.preventDefault();
      const input = form.elements.namedItem(firstError);
      if (input instanceof HTMLElement) input.focus();
    }
  }

  return (
    <Form action={action} onSubmit={handleSubmit} noValidate className="panel form-stack">
      <div className="form-grid">
        <TextField {...field("checkIn")} label="Check-in" type="date" min={today} />
        <TextField {...field("checkOut")} label="Check-out" type="date" />
        <TextField {...field("guests")} label="Guests" type="number" min={1} />
        <TextField {...field("rooms")} label="Rooms" type="number" min={1} max={MAX_ROOMS_PER_BOOKING} />
      </div>
      <div><Button type="submit">Check availability</Button></div>
    </Form>
  );
}
