"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { useToast } from "@/components/ui/toast-provider";
import { apiRequest, isApiError } from "@/lib/api/client";
import { revalidatePublicItinerary } from "@/lib/itineraries/revalidate";
import type { Itinerary } from "@/lib/itineraries/types";
import { useHydrated } from "@/lib/use-hydrated";

/**
 * Owner-only controls (ITN-20, ITN-01): the Public / Private toggle and
 * delete after confirmation. The backend checks ownership again.
 */
export function ItineraryOwnerActions({
  itinerary,
  afterDelete = "/itineraries",
}: {
  itinerary: Pick<Itinerary, "id" | "title" | "isPublic" | "isHidden">;
  afterDelete?: string;
}) {
  const router = useRouter();
  const { showToast } = useToast();
  const [busy, setBusy] = useState(false);
  const hydrated = useHydrated();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [confirmPrivate, setConfirmPrivate] = useState(false);

  async function setVisibility(isPublic: boolean) {
    setBusy(true);
    try {
      await apiRequest(`/itineraries/${itinerary.id}/visibility`, {
        method: "PATCH",
        body: JSON.stringify({ isPublic }),
      });
      await revalidatePublicItinerary(itinerary.id);
      showToast(
        isPublic
          ? "Your itinerary is public: anyone can find and view it, read-only."
          : "Your itinerary is private again and no longer listed.",
      );
      router.refresh();
    } catch (error) {
      showToast(
        isApiError(error) ? error.message : "The visibility could not be changed.",
        "error",
      );
    } finally {
      setBusy(false);
      setConfirmPrivate(false);
    }
  }

  async function remove() {
    setBusy(true);
    try {
      await apiRequest(`/itineraries/${itinerary.id}`, {
        method: "DELETE",
        body: JSON.stringify({ confirm: true }),
      });
      await revalidatePublicItinerary(itinerary.id);
      showToast(`“${itinerary.title}” was deleted.`);
      router.push(afterDelete);
      router.refresh();
    } catch (error) {
      showToast(
        isApiError(error) ? error.message : "The itinerary could not be deleted.",
        "error",
      );
      setBusy(false);
      setConfirmDelete(false);
    }
  }

  return (
    <div className="field-actions">
      {itinerary.isPublic ? (
        <Button variant="secondary" disabled={busy || !hydrated} onClick={() => setConfirmPrivate(true)}>
          Make private
        </Button>
      ) : (
        <Button variant="secondary" disabled={busy || !hydrated} onClick={() => void setVisibility(true)}>
          Make public
        </Button>
      )}
      <Button variant="danger" disabled={busy || !hydrated} onClick={() => setConfirmDelete(true)}>
        Delete
      </Button>
      <ConfirmDialog
        open={confirmPrivate}
        title="Make this itinerary private?"
        message="It disappears from public search at once. Copies other users already cloned stay theirs."
        confirmLabel="Make private"
        busy={busy}
        onCancel={() => setConfirmPrivate(false)}
        onConfirm={() => void setVisibility(false)}
      />
      <ConfirmDialog
        open={confirmDelete}
        title="Delete this itinerary?"
        message={`“${itinerary.title}” and all its days, activities, images and budget entries will be deleted. This can't be undone. Copies other users cloned are not affected.`}
        confirmLabel="Delete itinerary"
        cancelLabel="Keep it"
        busy={busy}
        onCancel={() => setConfirmDelete(false)}
        onConfirm={() => void remove()}
      />
    </div>
  );
}
