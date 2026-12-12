"use client";

import { Button } from "@/components/ui/button";

/** Error boundary for every admin page (must be a Client Component). */
export default function AdminError({ retry }: { error: Error & { digest?: string }; retry: () => void }) {
  return (
    <section className="state-card state-error" role="alert">
      <h2>We couldn’t load this page</h2>
      <p>Something went wrong while loading this data. Please try again.</p>
      <Button onClick={() => retry()}>Try again</Button>
    </section>
  );
}
