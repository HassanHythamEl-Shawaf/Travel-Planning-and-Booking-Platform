import { HotelModeratorWorkspace } from "@/components/hotels/hotel-moderator-workspace";
import { EmptyState, ErrorState } from "@/components/ui/states";
import { ApiError } from "@/lib/api/errors";
import { getHotelProfile } from "@/lib/hotels/details-api";
import { HOTEL_ID_PATTERN } from "@/lib/hotels/details";

export interface HotelModeratorAssignment {
  providerId: string;
  providerName: string | null;
  isActive: boolean;
}

async function loadAssignedHotel(id: string) {
  try {
    return await getHotelProfile(id);
  } catch (error) {
    if ((error instanceof ApiError && error.status >= 500) || error instanceof TypeError) return;
    throw error;
  }
}

export async function HotelModeratorDashboard({ assignment }: { assignment: HotelModeratorAssignment }) {
  if (!assignment.isActive) {
    return (
      <div className="form-stack">
        <header className="page-heading"><h1>{assignment.providerName ?? "Hotel dashboard"}</h1></header>
        <EmptyState
          title="Assigned hotel unavailable"
          message="The assigned hotel is inactive or no longer available. Contact an administrator to check your assignment."
        />
      </div>
    );
  }
  if (!HOTEL_ID_PATTERN.test(assignment.providerId)) {
    return <ErrorState title="Hotel assignment unavailable" message="Contact an administrator to check your assignment." />;
  }

  const hotel = await loadAssignedHotel(assignment.providerId);
  if (!hotel) {
    return <ErrorState title="Couldn’t load the hotel dashboard" retryHref="/moderator" />;
  }
  if (typeof hotel._id !== "string" || hotel._id.toLowerCase() !== assignment.providerId.toLowerCase()) {
    return <ErrorState title="Hotel assignment unavailable" message="Reload the dashboard to check your assignment." retryHref="/moderator" />;
  }
  return <HotelModeratorWorkspace key={assignment.providerId} hotel={hotel} today={new Date().toISOString().slice(0, 10)} />;
}
