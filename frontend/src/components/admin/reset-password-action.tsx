"use client";

import { useState } from "react";

import { ActionDialog } from "@/components/admin/action-dialog";
import { Button } from "@/components/ui/button";
import { TextField } from "@/components/ui/text-field";
import { useToast } from "@/components/ui/toast-provider";
import { apiRequest, isApiError } from "@/lib/api/client";
import type { AccountItem } from "@/lib/admin/types";
import { useHydrated } from "@/lib/use-hydrated";

const PASSWORD_MAX = 128;

/**
 * Admin-assisted password reset (ACC-07a). The temporary password is never
 * stored here after the request and is not shown again; the account must
 * choose a new password at its next login.
 */
export function ResetPasswordAction({ account }: { account: AccountItem }) {
  const { showToast } = useToast();
  const hydrated = useHydrated();
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState("");
  const [fieldError, setFieldError] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  if (account.role === "admin" || account.status === "deactivated") return null;

  function close() {
    setOpen(false);
    setPassword("");
    setFieldError("");
    setError("");
  }

  async function confirm() {
    if (!password) {
      setFieldError("Enter a temporary password.");
      return;
    }
    if (password.length > PASSWORD_MAX) {
      setFieldError(`Use at most ${PASSWORD_MAX} characters.`);
      return;
    }
    setBusy(true);
    setError("");
    try {
      await apiRequest(`/admin/users/${account.id}/reset-password`, {
        method: "POST",
        body: JSON.stringify({ temporaryPassword: password }),
      });
      showToast(`Password reset. ${account.name} must choose a new one at next login.`);
      close();
    } catch (caught) {
      setError(isApiError(caught) ? caught.message : "Something went wrong. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <Button
        variant="secondary"
        size="small"
        disabled={!hydrated}
        onClick={() => setOpen(true)}
        aria-label={`Reset password for ${account.name}`}
      >
        Reset password
      </Button>
      <ActionDialog
        open={open}
        title={`Reset password for ${account.name}`}
        message={
          <p>
            They must choose a new password at their next login. Share the temporary password
            with them privately.
          </p>
        }
        confirmLabel="Reset password"
        busy={busy}
        error={error}
        onCancel={close}
        onConfirm={confirm}
      >
        <TextField
          label="Temporary password"
          name="temporaryPassword"
          type="password"
          autoComplete="new-password"
          autoFocus
          maxLength={PASSWORD_MAX}
          value={password}
          error={fieldError || undefined}
          onChange={(event) => {
            setPassword(event.target.value);
            setFieldError("");
          }}
        />
      </ActionDialog>
    </>
  );
}
