import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { ItineraryOwnerActions } from "@/components/itineraries/itinerary-owner-actions";
import { ItineraryFacts, ItineraryView } from "@/components/itineraries/itinerary-view";
import { serverApiRequest } from "@/lib/api/server";
import type { Itinerary } from "@/lib/itineraries/types";

export const metadata: Metadata = { title: "Itinerary" };

const OBJECT_ID = /^[a-f0-9]{24}$/i;

/**
 * Itinerary detail for the signed-in viewer (ITN-03). Dynamic SSR: it is
 * read with the viewer's session, so the owner sees a private itinerary
 * and its budget in their preferred currency. Others get the backend's 404.
 */
export default async function ItineraryPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!OBJECT_ID.test(id)) notFound();
  const itinerary = await serverApiRequest<Itinerary>(`/itineraries/${id}`);

  return (
    <div className="form-stack">
      <Link className="text-link" href="/itineraries">← My itineraries</Link>
      <div className="page-heading">
        <div>
          <p className="eyebrow-small">
            {itinerary.isPublic ? "Public itinerary" : "Private itinerary"}
            {itinerary.isHidden ? " · hidden by an admin" : ""}
          </p>
          <h1>{itinerary.title}</h1>
        </div>
        {itinerary.isOwner ? (
          <div className="field-actions">
            <Link className="button button-secondary button-default" href={`/itineraries/${id}/lookups`}>
              Hotels and flights
            </Link>
            <Link className="button button-primary button-default" href={`/itineraries/${id}/edit`}>
              Edit itinerary
            </Link>
          </div>
        ) : null}
      </div>
      {itinerary.isHidden && itinerary.isOwner ? (
        <p className="form-alert" role="status">
          An administrator hid this itinerary. Only you and administrators can see it.
        </p>
      ) : null}
      <section className="panel form-stack">
        <ItineraryFacts itinerary={itinerary} />
        {itinerary.isOwner ? <ItineraryOwnerActions itinerary={itinerary} /> : null}
      </section>
      <ItineraryView itinerary={itinerary} />
    </div>
  );
}
