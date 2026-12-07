"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { ActionDialog } from "@/components/admin/action-dialog";
import { Button } from "@/components/ui/button";
import { TextAreaField } from "@/components/ui/text-field";
import { useToast } from "@/components/ui/toast-provider";
import { apiRequest, isApiError } from "@/lib/api/client";
import type { AccountItem } from "@/lib/admin/types";
import { useHydrated } from "@/lib/use-hydrated";

const REASON_MAX = 500;

/** Suspend or reactivate a user or moderator (ACC-15, ACC-16). Admin rows get no actions. */
export function AccountActions({ account }: { account: AccountItem }) {
  const router = useRouter();
  const { showToast } = useToast();
  const hydrated = useHydrated();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  if (account.role === "admin" || account.status === "deactivated") {
    return <span className="field-hint">No actions</span>;
  }

  const suspending = account.status === "active";
  const action = suspending ? "suspend" : "reactivate";

  function close() {
    setOpen(false);
    setReason("");
    setError("");
  }

  async function confirm() {
    if (reason.trim().length > REASON_MAX) {
      setError(`The reason can be at most ${REASON_MAX} characters.`);
      return;
    }
    setBusy(true);
    setError("");
    try {
      await apiRequest(`/admin/accounts/${account.id}/${action}`, {
        method: "PATCH",
        body: JSON.stringify(reason.trim() ? { reason: reason.trim() } : {}),
      });
      showToast(suspending ? `${account.name} is suspended.` : `${account.name} is active again.`);
      close();
      router.refresh();
    } catch (caught) {
      setError(isApiError(caught) ? caught.message : "Something went wrong. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <Button
        variant={suspending ? "danger" : "secondary"}
        size="small"
        disabled={!hydrated}
        onClick={() => setOpen(true)}
        aria-label={`${suspending ? "Suspend" : "Reactivate"} ${account.name}`}
      >
        {suspending ? "Suspend" : "Reactivate"}
      </Button>
      <ActionDialog
        open={open}
        title={suspending ? `Suspend ${account.name}?` : `Reactivate ${account.name}?`}
        message={
          suspending ? (
            <p>
              They are signed out at once and cannot log in. Their bookings and content stay as they
              are.
            </p>
          ) : (
            <p>They can log in again straight away.</p>
          )
        }
        confirmLabel={suspending ? "Suspend" : "Reactivate"}
        danger={suspending}
        busy={busy}
        error={error}
        onCancel={close}
        onConfirm={confirm}
      >
        <TextAreaField
          label="Reason (optional, shown to the account)"
          name="reason"
          value={reason}
          maxLength={REASON_MAX}
          rows={3}
          hint={`${reason.length} / ${REASON_MAX}`}
          onChange={(event) => setReason(event.target.value)}
        />
      </ActionDialog>
    </>
  );
}
