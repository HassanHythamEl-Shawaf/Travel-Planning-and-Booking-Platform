import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ApiError } from "@/lib/api/errors";
import { serverApiRequest } from "@/lib/api/server";
import { getHotelProfile } from "@/lib/hotels/details-api";
import { HotelModeratorDashboard } from "./hotel-dashboard";
import ModeratorHome from "./page";

vi.mock("@/lib/api/server", () => ({ serverApiRequest: vi.fn() }));
vi.mock("@/lib/hotels/details-api", () => ({ getHotelProfile: vi.fn() }));
vi.mock("@/components/hotels/hotel-room-management", () => ({ HotelRoomManagement: () => <p>Hotel room tools fixture</p> }));
vi.mock("@/components/airlines/airline-profile-form", () => ({ AirlineProfileForm: () => <p>Airline profile fixture</p> }));
vi.mock("@/components/airlines/airline-policies", () => ({ AirlinePolicies: () => <p>Airline policies fixture</p> }));
vi.mock("@/components/airlines/flight-management", () => ({ FlightManagement: () => <p>Airline management fixture</p> }));

const assignment = { providerId: "65f1c2e9b1e8a0012a4b7c10", providerName: "Nile View", isActive: true };
const hotel = { _id: assignment.providerId, name: "Nile View Hotel", description: "Hotel on the river.", address: "1 River Road", city: "Luxor", country: "Egypt" };

describe("hotel moderator dashboard", () => {
  beforeEach(() => {
    vi.mocked(getHotelProfile).mockReset();
    vi.mocked(serverApiRequest).mockReset();
  });

  it("loads only the assigned hotel and links to its reservations", async () => {
    vi.mocked(getHotelProfile).mockResolvedValueOnce(hotel);
    const { container } = render(await HotelModeratorDashboard({ assignment }));
    expect(getHotelProfile).toHaveBeenCalledExactlyOnceWith(assignment.providerId);
    expect(screen.getByRole("heading", { name: hotel.name })).toBeInTheDocument();
    expect(screen.getByLabelText("Hotel name")).toHaveValue(hotel.name);
    expect(screen.getByRole("heading", { name: "Hotel policies" })).toBeInTheDocument();
    expect(container.querySelector('[data-slot="hotel-room-management"]')).toHaveAttribute("data-hotel-id", assignment.providerId);
    expect(screen.getByRole("link", { name: "Reservations" })).toHaveAttribute("href", "/moderator/hotel-reservations");
  });

  it("keeps inactive and mismatched assignments out of the editor", async () => {
    const { rerender } = render(await HotelModeratorDashboard({ assignment: { ...assignment, isActive: false } }));
    expect(screen.getByRole("heading", { name: "Assigned hotel unavailable" })).toBeInTheDocument();
    expect(getHotelProfile).not.toHaveBeenCalled();

    vi.mocked(getHotelProfile).mockResolvedValueOnce({ ...hotel, _id: "65f1c2e9b1e8a0012a4b7c11" });
    rerender(await HotelModeratorDashboard({ assignment }));
    expect(screen.getByRole("heading", { name: "Hotel assignment unavailable" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Save hotel profile" })).not.toBeInTheDocument();
  });

  it("shows a recoverable load error", async () => {
    vi.mocked(getHotelProfile).mockRejectedValueOnce(new ApiError("Unavailable", 503));
    render(await HotelModeratorDashboard({ assignment }));
    expect(screen.getByRole("alert")).toHaveTextContent("Couldn’t load the hotel dashboard");
    expect(screen.getByRole("link", { name: "Try again" })).toHaveAttribute("href", "/moderator");
  });

  it("preserves the existing airline dashboard and its endpoint requests", async () => {
    vi.mocked(serverApiRequest)
      .mockResolvedValueOnce({ ...assignment, providerType: "airline" })
      .mockResolvedValueOnce({ airline: { name: "Nile Air", isActive: true } })
      .mockResolvedValueOnce([]);
    render(await ModeratorHome({ searchParams: Promise.resolve({ page: "2" }) }));
    expect(screen.getByRole("heading", { name: "Nile Air" })).toBeInTheDocument();
    expect(screen.getByText("Airline management fixture")).toBeInTheDocument();
    expect(serverApiRequest).toHaveBeenNthCalledWith(2, `/airlines/${assignment.providerId}/workspace?page=2`);
    expect(serverApiRequest).toHaveBeenNthCalledWith(3, "/airports");
    expect(getHotelProfile).not.toHaveBeenCalled();
  });
});
