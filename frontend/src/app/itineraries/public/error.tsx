"use client";

import Link from "next/link";

import { Button } from "@/components/ui/button";

/** Error boundary for the public itinerary pages (must be a Client Component). */
export default function PublicItinerariesError({
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  return (
    <main className="workspace-main">
      <section className="state-card state-error" role="alert">
        <h2>We couldn’t load public itineraries</h2>
        <p>Something went wrong while loading this page. Please try again.</p>
        <div className="field-actions">
          <Button onClick={() => retry()}>Try again</Button>
          <Link className="text-link" href="/">Wayfarer home</Link>
        </div>
      </section>
    </main>
  );
}
