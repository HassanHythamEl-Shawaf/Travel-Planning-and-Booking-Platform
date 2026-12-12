import type { Metadata } from "next";
import Link from "next/link";

import { ItineraryForm } from "@/components/itineraries/itinerary-form";

export const metadata: Metadata = { title: "New itinerary" };

/** ITN-01: create an itinerary. It starts private and empty. */
export default function NewItineraryPage() {
  return (
    <div className="form-stack max-w-2xl">
      <Link className="text-link" href="/itineraries">← My itineraries</Link>
      <div className="page-heading">
        <div>
          <h1>New itinerary</h1>
          <p>Give your trip a title, the countries you&apos;ll visit and the first day&apos;s date. It stays private until you make it public.</p>
        </div>
      </div>
      <ItineraryForm />
    </div>
  );
}
