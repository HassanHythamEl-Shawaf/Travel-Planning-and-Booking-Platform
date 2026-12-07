"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { ActionDialog } from "@/components/admin/action-dialog";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast-provider";
import { apiRequest, isApiError } from "@/lib/api/client";
import type { ProviderItem } from "@/lib/admin/types";
import { useHydrated } from "@/lib/use-hydrated";

/**
 * Deactivate or reactivate an airline or hotel (ACC-15). This is separate from
 * suspending its moderator: the moderator account is not touched.
 */
export function ProviderStatusAction({ provider }: { provider: ProviderItem }) {
  const router = useRouter();
  const { showToast } = useToast();
  const hydrated = useHydrated();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const deactivating = provider.isActive;
  const action = deactivating ? "deactivate" : "reactivate";

  async function confirm() {
    setBusy(true);
    setError("");
    try {
      const result = await apiRequest<{ notifiedUsers: number }>(
        `/admin/providers/${provider.type}/${provider.id}/${action}`,
        { method: "PATCH" },
      );
      const people = result.notifiedUsers === 1 ? "1 person" : `${result.notifiedUsers} people`;
      showToast(`${provider.name} is ${deactivating ? "deactivated" : "active again"}. ${people} notified.`);
      setOpen(false);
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
        variant={deactivating ? "danger" : "secondary"}
        size="small"
        disabled={!hydrated}
        onClick={() => setOpen(true)}
        aria-label={`${deactivating ? "Deactivate" : "Reactivate"} ${provider.name}`}
      >
        {deactivating ? "Deactivate" : "Reactivate"}
      </Button>
      <ActionDialog
        open={open}
        title={`${deactivating ? "Deactivate" : "Reactivate"} ${provider.name}?`}
        message={
          deactivating ? (
            <p>
              It is hidden from search and cannot be booked. <strong>Existing Confirmed bookings
              stay valid.</strong> Its moderators and travellers with upcoming bookings get a
              notification. Moderator accounts are not suspended.
            </p>
          ) : (
            <p>It appears in search and can be booked again. Its moderators and affected travellers are notified.</p>
          )
        }
        confirmLabel={deactivating ? "Deactivate" : "Reactivate"}
        danger={deactivating}
        busy={busy}
        error={error}
        onCancel={() => {
          setOpen(false);
          setError("");
        }}
        onConfirm={confirm}
      />
    </>
  );
}
