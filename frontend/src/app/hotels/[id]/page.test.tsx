import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { FormHTMLAttributes } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { getViewer } from "@/lib/flight-bookings/viewer";
import { getHotelAvailability, getHotelProfile } from "@/lib/hotels/details-api";
import type { HotelDetailsQuery, HotelProfile } from "@/lib/hotels/details";
import HotelDetailsPage, { generateMetadata } from "./page";

const { submit } = vi.hoisted(() => ({ submit: vi.fn() }));
vi.mock("@/lib/hotels/details-api", () => ({ getHotelProfile: vi.fn(), getHotelAvailability: vi.fn() }));
vi.mock("@/lib/flight-bookings/viewer", () => ({ getViewer: vi.fn() }));
vi.mock("@/components/hotels/hotel-reviews", () => ({
  HotelReviews: ({ hotelId, page }: { hotelId: string; page: number }) => (
    <section
      role="region"
      aria-label="Guest reviews"
      data-slot="hotel-reviews"
      data-hotel-id={hotelId}
      data-reviews-page={page}
    >
      <h2>Guest reviews</h2>
    </section>
  ),
}));
vi.mock("next/form", () => ({
  default: ({ onSubmit, ...props }: FormHTMLAttributes<HTMLFormElement>) => (
    <form {...props} onSubmit={(event) => {
      onSubmit?.(event);
      if (!event.defaultPrevented) submit(props.action, Object.fromEntries(new FormData(event.currentTarget)));
      event.preventDefault();
    }} />
  ),
}));

const profile: HotelProfile = {
  _id: "65f1c2e9b1e8a0012a4b7c10",
  name: "Nile View Hotel",
  description: "A hotel on the river.",
  address: "1 River Road",
  city: "Luxor",
  country: "Egypt",
  averageRating: 4.46,
  starClass: 4,
  amenities: ["Pool"],
  photos: ["/api/uploads/hotel.png"],
  checkInTime: "14:00",
  checkOutTime: "12:00",
  cancellationPolicy: {
    description: "Free cancellation up to 24 hours before check-in.",
    freeCancellationHours: 24,
    refundPercentageAfterDeadline: 30,
  },
};
const stay = { checkIn: "2099-12-06", checkOut: "2099-12-09", guests: "3", rooms: "2" };
const pageProps = (query: HotelDetailsQuery = {}) => ({
  params: Promise.resolve({ id: profile._id }),
  searchParams: Promise.resolve(query),
});

describe("hotel details page", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(getHotelProfile).mockResolvedValue(profile);
    vi.mocked(getViewer).mockResolvedValue("guest");
  });

  it("renders the public profile, photo, policies and reviews without fetching availability", async () => {
    render(await HotelDetailsPage(pageProps()));
    expect(screen.getByRole("heading", { name: profile.name })).toBeInTheDocument();
    expect(screen.getByText("1 River Road, Luxor, Egypt")).toBeInTheDocument();
    expect(screen.getByText(/Guest rating 4.46/)).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "Nile View Hotel, photo 1" })).toHaveAttribute("src", expect.stringMatching(/\/api\/uploads\/hotel\.png$/));
    expect(screen.getByText("A hotel on the river.")).toBeInTheDocument();
    expect(screen.getByText("Pool")).toBeInTheDocument();
    expect(screen.getByText("14:00")).toBeInTheDocument();
    expect(screen.getByText("12:00")).toBeInTheDocument();
    expect(screen.getByText("30% refund after the free cancellation deadline.")).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "Guest reviews" })).toHaveAttribute("data-hotel-id", profile._id);
    expect(screen.getByRole("region", { name: "Guest reviews" })).toHaveAttribute("data-reviews-page", "1");
    expect(getHotelAvailability).not.toHaveBeenCalled();
    expect(getViewer).not.toHaveBeenCalled();
    expect(await generateMetadata(pageProps())).toEqual({ title: profile.name, description: profile.description });
  });

  it("passes the selected review page without losing the stay query", async () => {
    render(await HotelDetailsPage(pageProps({ ...stay, reviewsPage: "3" })));
    expect(screen.getByRole("region", { name: "Guest reviews" })).toHaveAttribute("data-reviews-page", "3");
    expect(getHotelAvailability).toHaveBeenCalledWith(profile._id, stay);
  });

  it("links a signed-in traveller's selected room to the booking page", async () => {
    const roomId = "65f1c2e9b1e8a0012a4b7c11";
    const singleRoomStay = { ...stay, guests: "1", rooms: "1" };
    vi.mocked(getViewer).mockResolvedValueOnce("user");
    vi.mocked(getHotelAvailability).mockResolvedValueOnce({
      availability: {
        hotelId: profile._id,
        checkIn: singleRoomStay.checkIn,
        checkOut: singleRoomStay.checkOut,
        nights: 3,
        rooms: [{
          _id: roomId,
          name: "Double",
          type: "Standard",
          beds: 2,
          pricePerNight: 80,
          totalStayPrice: 240,
          occupancy: { maxAdults: 2, maxChildren: 0 },
        }],
      },
    });

    render(await HotelDetailsPage(pageProps({ ...singleRoomStay, roomId })));

    const destination = new URL(
      screen.getByRole("link", { name: "Continue to booking" }).getAttribute("href")!,
      "https://example.test",
    );
    expect(destination.pathname).toBe("/hotels/book");
    expect(destination.searchParams.get("hotelId")).toBe(profile._id);
    expect(destination.searchParams.getAll("roomId")).toEqual([roomId]);
  });

  it("shows the structured cutoff and refund instead of conflicting generated prose", async () => {
    const notes = "Contact reception about group booking cancellations.";
    vi.mocked(getHotelProfile).mockResolvedValueOnce({
      ...profile,
      houseRules: ["No smoking"],
      cancellationPolicy: {
        freeCancellationHours: 36,
        refundPercentageAfterDeadline: 12.5,
        description: `Free cancellation up to 24 hours before check-in.\n30% refund after the free cancellation deadline.\n${notes}`,
      },
    });
    render(await HotelDetailsPage(pageProps()));

    expect(screen.getByText("Free cancellation up to 36 hours before check-in.")).toBeInTheDocument();
    expect(screen.getByText("12.5% refund after the free cancellation deadline.")).toBeInTheDocument();
    expect(screen.queryByText(/24 hours before check-in|30% refund/)).not.toBeInTheDocument();
    expect(screen.getByText(notes)).toBeInTheDocument();
    expect(screen.getByText("No smoking")).toBeInTheDocument();
  });

  it("renders tiered cancellation terms instead of the legacy flat refund", async () => {
    vi.mocked(getHotelProfile).mockResolvedValueOnce({
      ...profile,
      cancellationPolicy: {
        freeCancellationHours: 24,
        refundPercentageAfterDeadline: 0,
        cancellationTiers: [
          { daysBeforeCheckIn: 7, refundPercentage: 100 },
          { daysBeforeCheckIn: 3, refundPercentage: 50 },
          { daysBeforeCheckIn: 1, refundPercentage: 20 },
        ],
        description: "Refund depends on days before check-in.",
      },
    });
    render(await HotelDetailsPage(pageProps()));

    expect(screen.getByText("7 days before check-in: 100% refund")).toBeInTheDocument();
    expect(screen.getByText("3 days before check-in: 50% refund")).toBeInTheDocument();
    expect(screen.getByText("1 day before check-in: 20% refund")).toBeInTheDocument();
    expect(screen.queryByText(/24 hours before check-in/)).not.toBeInTheDocument();
    expect(
      screen.queryByText("0% refund after the free cancellation deadline."),
    ).not.toBeInTheDocument();
  });

  it("prefills the dates and counts, renders availability, and submits date changes without stale room IDs", async () => {
    const roomId = "65f1c2e9b1e8a0012a4b7c11";
    vi.mocked(getHotelAvailability).mockResolvedValueOnce({
      availability: {
        hotelId: profile._id, checkIn: stay.checkIn, checkOut: stay.checkOut, nights: 3,
        rooms: [{
          _id: roomId, name: "Double", type: "Standard", beds: 2, pricePerNight: 80, totalStayPrice: 240,
          occupancy: { maxAdults: 2, maxChildren: 0 },
        }],
      },
    });
    const raw = { ...stay, roomId };
    render(await HotelDetailsPage(pageProps(raw)));
    expect(getHotelAvailability).toHaveBeenCalledWith(profile._id, stay);
    expect(screen.getByLabelText("Guests", { exact: true })).toHaveValue(3);
    expect(screen.getByLabelText("Rooms", { exact: true })).toHaveValue(2);
    expect(screen.getByRole("checkbox", { name: "Select Double" })).toBeChecked();

    const user = userEvent.setup();
    await user.clear(screen.getByLabelText("Check-out", { exact: true }));
    await user.type(screen.getByLabelText("Check-out", { exact: true }), "2099-12-10");
    await user.click(screen.getByRole("button", { name: "Check availability" }));
    expect(submit).toHaveBeenCalledWith(`/hotels/${profile._id}#available-rooms`, { ...stay, checkOut: "2099-12-10" });
  });

  it("shows date errors without a backend availability request", async () => {
    render(await HotelDetailsPage(pageProps({ ...stay, checkOut: stay.checkIn })));
    expect(screen.getByLabelText("Check-out", { exact: true })).toHaveAccessibleDescription("Check-out must be after check-in.");
    expect(getHotelAvailability).not.toHaveBeenCalled();
  });

  it("keeps the hotel profile visible when the availability API fails", async () => {
    vi.mocked(getHotelAvailability).mockResolvedValueOnce({ message: "Please try again." });
    render(await HotelDetailsPage(pageProps(stay)));
    expect(screen.getByRole("heading", { name: profile.name })).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent("Please try again.");
  });

  it("shows an empty stay and explains that a restored room is unavailable", async () => {
    vi.mocked(getHotelAvailability).mockResolvedValueOnce({
      availability: { hotelId: profile._id, checkIn: stay.checkIn, checkOut: stay.checkOut, nights: 3, rooms: [] },
    });
    render(await HotelDetailsPage(pageProps({ ...stay, roomId: "65f1c2e9b1e8a0012a4b7c11" })));
    expect(screen.getByRole("heading", { name: "No rooms available" })).toBeInTheDocument();
    expect(screen.getByText(/previously selected room is no longer available/)).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Log in to continue" })).not.toBeInTheDocument();
  });
});
