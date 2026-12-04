import { LoadingState } from "@/components/ui/states";

/** Shown while an itinerary page loads its data on the server. */
export default function ItinerariesLoading() {
  return <LoadingState label="Loading your itinerary" />;
}
