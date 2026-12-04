import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";

import { ItineraryEditor } from "@/components/itineraries/itinerary-editor";
import { ItineraryForm } from "@/components/itineraries/itinerary-form";
import { ItineraryOwnerActions } from "@/components/itineraries/itinerary-owner-actions";
import { serverApiRequest } from "@/lib/api/server";
import type { Itinerary } from "@/lib/itineraries/types";

export const metadata: Metadata = { title: "Edit itinerary" };

const OBJECT_ID = /^[a-f0-9]{24}$/i;

/**
 * Itinerary editor (ITN-01, ITN-05 to ITN-20). Dynamic SSR loads the itinerary with
 * the owner's session; the editing parts are client components. Someone
 * who can only read it is sent to the read-only page.
 */
export default async function EditItineraryPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!OBJECT_ID.test(id)) notFound();
  const itinerary = await serverApiRequest<Itinerary>(`/itineraries/${id}`);
  if (!itinerary.isOwner) redirect(`/itineraries/${id}`);

  return (
    <div className="form-stack">
      <Link className="text-link" href={`/itineraries/${id}`}>← View itinerary</Link>
      <div className="page-heading">
        <div>
          <p className="eyebrow-small">Editing</p>
          <h1>{itinerary.title}</h1>
        </div>
        <div className="field-actions">
          <Link className="button button-secondary button-default" href={`/itineraries/${id}/lookups`}>
            Hotels and flights
          </Link>
          <ItineraryOwnerActions itinerary={itinerary} />
        </div>
      </div>
      <section className="form-stack max-w-2xl" aria-labelledby="details-heading">
        <h2 id="details-heading" className="card-title">Details</h2>
        <ItineraryForm key={itinerary.updatedAt ?? itinerary.id} itinerary={itinerary} />
      </section>
      <ItineraryEditor key={itinerary.updatedAt ?? itinerary.id} initial={itinerary} />
    </div>
  );
}
