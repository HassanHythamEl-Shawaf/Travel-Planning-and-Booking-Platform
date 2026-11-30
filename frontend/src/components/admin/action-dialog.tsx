"use client";

import { createPortal } from "react-dom";
import type { FormEvent, KeyboardEvent, ReactNode } from "react";

import { Button } from "@/components/ui/button";

/**
 * Confirmation dialog that can hold form fields (reason, note, temporary password).
 * Same look as the kit's ConfirmDialog, which only takes a text message.
 * Rendered into <body> through a portal, so table-cell styles (no wrapping)
 * don't apply when it is opened from a row action.
 */
export function ActionDialog({
  open,
  title,
  message,
  confirmLabel,
  busy,
  error,
  danger = false,
  children,
  onCancel,
  onConfirm,
}: {
  open: boolean;
  title: string;
  message: ReactNode;
  confirmLabel: string;
  busy: boolean;
  error?: string;
  danger?: boolean;
  children?: ReactNode;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  if (!open) return null;

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    onConfirm();
  }

  function onKeyDown(event: KeyboardEvent<HTMLElement>) {
    if (event.key === "Escape" && !busy) onCancel();
  }

  return createPortal(
    <div className="dialog-backdrop">
      <section
        className="form-card form-stack"
        role="dialog"
        aria-modal="true"
        aria-labelledby="action-dialog-title"
        onKeyDown={onKeyDown}
      >
        <h2 id="action-dialog-title">{title}</h2>
        <div>{message}</div>
        <form className="form-stack" onSubmit={submit} noValidate>
          {children}
          {error ? (
            <p className="field-error" role="alert">
              {error}
            </p>
          ) : null}
          <div className="dialog-actions">
            <Button variant="secondary" onClick={onCancel} disabled={busy} autoFocus={!children}>
              Cancel
            </Button>
            <Button type="submit" variant={danger ? "danger" : "primary"} disabled={busy}>
              {busy ? "Please wait…" : confirmLabel}
            </Button>
          </div>
        </form>
      </section>
    </div>,
    document.body,
  );
}
