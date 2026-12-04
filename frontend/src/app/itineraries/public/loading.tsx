import { LoadingState } from "@/components/ui/states";

/** Shown while public itineraries load on the server. */
export default function PublicItinerariesLoading() {
  return (
    <main className="workspace-main">
      <LoadingState label="Loading public itineraries" />
    </main>
  );
}
