import { LoadingState } from "@/components/ui/states";

/** Shown while any flight booking page loads its data on the server. */
export default function FlightBookingsLoading() {
  return <LoadingState label="Loading your flight booking" />;
}
