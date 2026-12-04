"use client";

import { useRouter } from "next/navigation";
import { createContext, useContext, useState } from "react";
import type { ReactNode } from "react";

import { useToast } from "@/components/ui/toast-provider";
import { apiRequest, isApiError } from "@/lib/api/client";
import { revalidatePublicItinerary } from "@/lib/itineraries/revalidate";
import type { Itinerary } from "@/lib/itineraries/types";

interface EditorValue {
  itinerary: Itinerary;
  busy: boolean;
  /**
   * Sends one change to `/itineraries/:id{path}` and shows the itinerary it
   * returns. Rejects (after a toast) when the change fails, so forms can
   * keep what the user typed.
   */
  mutate: (path: string, init: RequestInit, success: string) => Promise<Itinerary>;
}

const EditorContext = createContext<EditorValue | null>(null);

/**
 * Shared state of the itinerary editor (F3, F4 in the plan). Every change
 * returns the whole updated itinerary (numbers, dates, groups, totals and
 * the ITN-18 conversion come from the backend), so the editor replaces its
 * state with the response. One change at a time: while one is saving,
 * `busy` disables the controls, so a slow response can't overwrite a newer
 * one. A 409 means someone else saved in between: the page data reloads.
 */
export function ItineraryEditorProvider({
  initial,
  children,
}: {
  initial: Itinerary;
  children: ReactNode;
}) {
  const router = useRouter();
  const { showToast } = useToast();
  const [itinerary, setItinerary] = useState(initial);
  const [busy, setBusy] = useState(false);

  async function mutate(path: string, init: RequestInit, success: string): Promise<Itinerary> {
    setBusy(true);
    try {
      const updated = await apiRequest<Itinerary>(`/itineraries/${itinerary.id}${path}`, init);
      setItinerary(updated);
      if (updated.isPublic) await revalidatePublicItinerary(updated.id);
      showToast(success);
      return updated;
    } catch (error) {
      if (isApiError(error) && error.status === 409) {
        showToast(
          "This itinerary was changed somewhere else at the same time. It has been reloaded; please try again.",
          "error",
        );
        router.refresh();
      } else {
        showToast(isApiError(error) ? error.message : "The change could not be saved.", "error");
      }
      throw error;
    } finally {
      setBusy(false);
    }
  }

  return (
    <EditorContext.Provider value={{ itinerary, busy, mutate }}>
      {children}
    </EditorContext.Provider>
  );
}

export function useItineraryEditor(): EditorValue {
  const value = useContext(EditorContext);
  if (!value) throw new Error("useItineraryEditor must be used inside ItineraryEditorProvider");
  return value;
}

/** JSON body helper for the editor's requests. */
export function json(method: string, body: unknown): RequestInit {
  return { method, body: JSON.stringify(body) };
}
