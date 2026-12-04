"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { ReportDialog } from "@/components/reports/report-dialog";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast-provider";
import { apiRequest, isApiError } from "@/lib/api/client";
import type { Itinerary } from "@/lib/itineraries/types";
import type { CurrentUser } from "@/lib/session-types";

type Viewer = { kind: "loading" } | { kind: "guest" } | { kind: "user"; user: CurrentUser };

/**
 * The public page is static (ISR), so who is looking is found out here, in
 * the browser, with GET /auth/me (an auth endpoint: a guest gets a plain
 * 401, no redirect). Guests get links to log in and come back; travellers
 * can clone and report; the author gets a link to their editor. Admins and
 * moderators get neither button, because the API would answer 403.
 */
export function PublicItineraryActions({
  itinerary,
}: {
  itinerary: Pick<Itinerary, "id" | "title" | "author">;
}) {
  const router = useRouter();
  const { showToast } = useToast();
  const [viewer, setViewer] = useState<Viewer>({ kind: "loading" });
  const [busy, setBusy] = useState(false);
  const here = `/itineraries/public/${itinerary.id}`;

  useEffect(() => {
    let cancelled = false;
    apiRequest<CurrentUser>("/auth/me")
      .then((user) => {
        if (!cancelled) setViewer({ kind: "user", user });
      })
      .catch(() => {
        if (!cancelled) setViewer({ kind: "guest" });
      });
    return () => {
      cancelled = true;
    };
  }, []);

  async function clone() {
    setBusy(true);
    try {
      const copy = await apiRequest<Itinerary>(`/itineraries/${itinerary.id}/clone`, { method: "POST" });
      showToast("Cloned into your itineraries. It's private and yours to change.");
      router.push(`/itineraries/${copy.id}/edit`);
    } catch (error) {
      showToast(isApiError(error) ? error.message : "The itinerary could not be cloned.", "error");
      setBusy(false);
    }
  }

  if (viewer.kind === "loading") return <div className="min-h-10" aria-hidden="true" />;

  if (viewer.kind === "guest") {
    const login = `/login?returnTo=${encodeURIComponent(here)}`;
    return (
      <div className="field-actions">
        <Link className="button button-primary button-small" href={login}>
          Log in to clone
        </Link>
        <ReportDialog targetType="itinerary" targetId={itinerary.id} isLoggedIn={false} />
      </div>
    );
  }

  const { user } = viewer;
  if (itinerary.author.id && itinerary.author.id === user.id) {
    return (
      <div className="field-actions">
        <span className="field-hint">This is your itinerary.</span>
        <Link className="button button-secondary button-small" href={`/itineraries/${itinerary.id}/edit`}>
          Edit it
        </Link>
      </div>
    );
  }
  if (user.role !== "user") return null;

  return (
    <div className="field-actions">
      <Button size="small" disabled={busy} onClick={() => void clone()}>
        {busy ? "Cloning…" : "Clone to my itineraries"}
      </Button>
      <ReportDialog targetType="itinerary" targetId={itinerary.id} isLoggedIn />
    </div>
  );
}
