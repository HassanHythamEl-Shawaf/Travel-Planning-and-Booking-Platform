"use client";

import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { hotelValidationField, type HotelEditorErrors } from "@/lib/hotels/moderator";

export function HotelEditorForm<Field extends string, Payload>({
  children,
  label,
  savedMessage,
  pendingLabel = "Saving…",
  parse,
  save,
}: {
  children: (errors: HotelEditorErrors<Field>) => ReactNode;
  label: string;
  savedMessage?: string;
  pendingLabel?: string;
  parse: (form: FormData) => { value: Payload; errors: HotelEditorErrors<Field> };
  save: (value: Payload) => Promise<void>;
}) {
  const formRef = useRef<HTMLFormElement>(null);
  const inFlight = useRef(false);
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<HotelEditorErrors<Field>>({});
  const [feedback, setFeedback] = useState<{ message: string; error?: boolean }>();

  useEffect(() => {
    const [first] = Object.keys(errors);
    const field = first && formRef.current?.elements.namedItem(first);
    if (field instanceof HTMLElement) field.focus();
  }, [errors]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (inFlight.current) return;
    const form = new FormData(event.currentTarget);
    const { value, errors } = parse(form);
    for (const input of event.currentTarget.elements) {
      if (input instanceof HTMLInputElement && input.name && input.validity.badInput) {
        errors[input.name as Field] = "Enter a valid value.";
      }
    }
    setErrors(errors);
    setFeedback(undefined);
    if (Object.keys(errors).length > 0) return;

    inFlight.current = true;
    setBusy(true);
    try {
      await save(value);
      if (savedMessage) setFeedback({ message: savedMessage });
    } catch (reason) {
      const field = hotelValidationField(reason, form) as Field | undefined;
      const message = reason instanceof Error ? reason.message : "The changes could not be saved. Try again.";
      if (field) setErrors({ [field]: message } as HotelEditorErrors<Field>);
      else setFeedback({ message, error: true });
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  return (
    <form
      ref={formRef}
      noValidate
      className="form-stack"
      onSubmit={submit}
      onChange={() => {
        setErrors({});
        setFeedback(undefined);
      }}
    >
      <fieldset disabled={busy} className="form-grid min-w-0">
        {children(errors)}
      </fieldset>
      {feedback?.error ? <p className="form-alert" role="alert">{feedback.message}</p> : null}
      {feedback && !feedback.error ? <p className="form-success" role="status">{feedback.message}</p> : null}
      <div>
        <Button type="submit" disabled={busy}>{busy ? pendingLabel : label}</Button>
      </div>
    </form>
  );
}
