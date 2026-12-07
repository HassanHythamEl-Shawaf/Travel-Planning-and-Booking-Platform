"use client";

import { Button } from "@/components/ui/button";
import { ErrorState } from "@/components/ui/states";

export default function HotelsError({ retry }: { retry: () => void }) {
  return (
    <main className="workspace-main form-stack">
      <ErrorState title="Hotel search is unavailable" message="Try again to reload your search." />
      <div><Button onClick={retry}>Try again</Button></div>
    </main>
  );
}
