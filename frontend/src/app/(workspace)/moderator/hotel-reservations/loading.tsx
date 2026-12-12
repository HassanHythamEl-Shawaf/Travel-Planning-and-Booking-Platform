import { LoadingState } from "@/components/ui/states";

export default function HotelReservationsLoading() {
  return (
    <div className="form-stack">
      <LoadingState label="Loading reservations" />
    </div>
  );
}
