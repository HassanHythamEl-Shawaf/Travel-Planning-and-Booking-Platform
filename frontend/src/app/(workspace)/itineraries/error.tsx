"use client";

import Link from "next/link";

import { Button } from "@/components/ui/button";

/** Error boundary for the itinerary pages (must be a Client Component). */
export default function ItinerariesError({
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  return (
    <section className="state-card state-error" role="alert">
      <h2>We couldn’t load this itinerary</h2>
      <p>Something went wrong while loading it. Please try again.</p>
      <div className="field-actions">
        <Button onClick={() => retry()}>Try again</Button>
        <Link className="text-link" href="/itineraries">My itineraries</Link>
      </div>
    </section>
  );
}
