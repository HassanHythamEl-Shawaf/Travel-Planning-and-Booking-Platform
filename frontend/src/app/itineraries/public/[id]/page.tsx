import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";

import { PublicItineraryActions } from "@/components/itineraries/public-itinerary-actions";
import { ItineraryFacts, ItineraryView } from "@/components/itineraries/itinerary-view";
import { apiUrl } from "@/lib/api/config";
import { countryNames } from "@/lib/itineraries/form";
import type { Itinerary } from "@/lib/itineraries/types";

/**
 * Public itinerary page (ITN-21): ISR / static rendering, as in the work
 * split. Pages are rendered on the first visit, cached, and refreshed in
 * the background at most once a minute; an owner's change, visibility
 * change or delete drops the cached copy at once (revalidatePublicItinerary).
 */
export const revalidate = 60;

/** Nothing is prerendered at build time (no backend call during `next build`). */
export function generateStaticParams(): { id: string }[] {
  return [];
}

const OBJECT_ID = /^[a-f0-9]{24}$/i;

/**
 * Read as a guest: no cookies, so the page can be cached and shared. A
 * private, hidden or deactivated owner's itinerary is a 404 for a guest,
 * which becomes the not-found page.
 */
const loadPublic = cache(async (id: string): Promise<Itinerary | null> => {
  if (!OBJECT_ID.test(id)) return null;
  const response = await fetch(apiUrl(`/itineraries/${id}`), { next: { revalidate } });
  if (response.status === 404 || response.status === 400) return null;
  if (!response.ok) throw new Error(`Itinerary request failed (HTTP ${response.status})`);
  const itinerary = (await response.json()) as Itinerary;
  return itinerary.isPublic && !itinerary.isHidden ? itinerary : null;
});

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const itinerary = await loadPublic((await params).id);
  if (!itinerary) return { title: "Itinerary not found" };
  const description = `${itinerary.dayCount}-day itinerary through ${countryNames(itinerary.countries)} by ${itinerary.author.name}: days, activities and budget.`;
  return {
    title: itinerary.title,
    description,
    openGraph: { title: itinerary.title, description, type: "article" },
  };
}

export default async function PublicItineraryPage({ params }: { params: Promise<{ id: string }> }) {
  const itinerary = await loadPublic((await params).id);
  if (!itinerary) notFound();

  return (
    <main className="workspace-main form-stack">
      <nav className="field-actions" aria-label="Itinerary pages">
        <Link className="text-link" href="/itineraries/public">← Public itineraries</Link>
      </nav>
      <header className="page-heading">
        <div>
          <p className="eyebrow-small">Public itinerary · read-only</p>
          <h1>{itinerary.title}</h1>
        </div>
        <PublicItineraryActions itinerary={itinerary} />
      </header>
      <section className="panel">
        <ItineraryFacts itinerary={itinerary} />
      </section>
      <ItineraryView itinerary={itinerary} />
    </main>
  );
}
