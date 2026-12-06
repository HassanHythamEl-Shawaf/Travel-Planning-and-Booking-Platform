import { LoadingState } from "@/components/ui/states";

export default function ReservationsLoading() {
  return (
    <div className="form-stack">
      <LoadingState label="Loading your reservations" />
    </div>
  );
}
