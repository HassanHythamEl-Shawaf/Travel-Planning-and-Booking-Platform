"use client";

import Link from "next/link";

import { Button } from "@/components/ui/button";
import { ErrorState } from "@/components/ui/states";

export default function HotelDetailsError({ retry }: { retry: () => void }) {
  return (
    <main className="workspace-main form-stack">
      <ErrorState title="Couldn’t load this hotel" message="Try again to reload the hotel and its room availability." />
      <div className="field-actions">
        <Button onClick={retry}>Try again</Button>
        <Link className="text-link" href="/hotels">Back to hotel search</Link>
      </div>
    </main>
  );
}
