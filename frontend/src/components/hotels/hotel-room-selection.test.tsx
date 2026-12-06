import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import { navigateToHotelBookingStep } from "@/lib/hotels/booking-navigation";
import type { HotelAvailability } from "@/lib/hotels/details";
import { HotelRoomSelection } from "./hotel-room-selection";

vi.mock("@/lib/hotels/booking-navigation", () => ({ navigateToHotelBookingStep: vi.fn() }));

const hotelId = "65f1c2e9b1e8a0012a4b7c10";
const double = "65f1c2e9b1e8a0012a4b7c11";
const single = "65f1c2e9b1e8a0012a4b7c12";
const suite = "65f1c2e9b1e8a0012a4b7c13";
const availability: HotelAvailability = {
  hotelId, checkIn: "2026-12-06", checkOut: "2026-12-09", nights: 3,
  rooms: [
    { _id: double, name: "Double", type: "Standard", beds: 2, occupancy: { maxAdults: 2, maxChildren: 0 }, pricePerNight: 90.15, totalStayPrice: 270.45 },
    { _id: single, name: "Single", type: "Standard", beds: 1, occupancy: { maxAdults: 1, maxChildren: 0 }, pricePerNight: 50.20, totalStayPrice: 150.60 },
    { _id: suite, name: "Suite", type: "Suite", beds: 2, occupancy: { maxAdults: 2, maxChildren: 1 }, pricePerNight: 120, totalStayPrice: 360 },
  ],
};

function expectSelectionUrl(href: string, roomIds: string[]) {
  const destination = new URL(href, "https://example.test");
  expect(destination.pathname).toBe(`/hotels/${hotelId}`);
  expect(destination.hash).toBe("#available-rooms");
  expect(destination.searchParams.get("checkIn")).toBe(availability.checkIn);
  expect(destination.searchParams.get("checkOut")).toBe(availability.checkOut);
  expect(destination.searchParams.get("guests")).toBe("3");
  expect(destination.searchParams.get("rooms")).toBe("2");
  expect(destination.searchParams.getAll("roomId")).toEqual(roomIds);
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("hotel room selection", () => {
  it("selects multiple rooms, sums stay totals and hands valid selections to a configured booking entry", async () => {
    const user = userEvent.setup();
    render(<HotelRoomSelection availability={availability} guests={3} roomCount={2} initialRoomIds={[]} viewer="user" bookingPath="/confirmed-test-entry" />);

    expect(screen.getByText("Standard · 2 beds")).toBeInTheDocument();
    await user.click(screen.getByRole("checkbox", { name: "Select Double" }));
    expect(screen.queryByRole("link", { name: "Continue to booking" })).not.toBeInTheDocument();
    await user.click(screen.getByRole("checkbox", { name: "Select Single" }));

    expect(screen.getByRole("status")).toHaveTextContent(/Estimated stay cost .*421\.05/);
    expect(screen.getByText("The booking quote confirms the final price.")).toBeInTheDocument();
    expect(screen.getByText(/90\.15 per night$/)).toBeInTheDocument();
    expect(screen.getByText(/270\.45$/, { selector: "strong" })).toBeInTheDocument();
    expect(screen.getByRole("checkbox", { name: "Select Suite" })).toBeDisabled();
    const link = screen.getByRole("link", { name: "Continue to booking" });
    const href = new URL(link.getAttribute("href")!, "https://example.test");
    expect(href.pathname).toBe("/confirmed-test-entry");
    expect(href.searchParams.getAll("roomId")).toEqual([double, single]);
    expect(href.searchParams.get("guests")).toBe("3");
    expect(href.searchParams.get("checkOut")).toBe(availability.checkOut);

    await user.click(screen.getByRole("checkbox", { name: "Select Double" }));
    expect(screen.getByRole("checkbox", { name: "Select Suite" })).toBeEnabled();
    expect(screen.queryByRole("link", { name: "Continue to booking" })).not.toBeInTheDocument();
  });

  it("requires a guest to sign in and preserves the selection in the return URL", () => {
    render(<HotelRoomSelection availability={availability} guests={3} roomCount={2} initialRoomIds={[double, suite]} viewer="guest" bookingPath="/confirmed-test-entry" />);
    expect(screen.queryByRole("link", { name: "Continue to booking" })).not.toBeInTheDocument();
    const href = new URL(screen.getByRole("link", { name: "Log in to continue" }).getAttribute("href")!, "https://example.test");
    expect(href.pathname).toBe("/login");
    expectSelectionUrl(href.searchParams.get("returnTo")!, [double, suite]);
    expect(screen.queryByRole("button", { name: "Continue with selected rooms" })).not.toBeInTheDocument();
  });

  it("refreshes an expired access session with cookies and returns with the current room selection", async () => {
    const user = userEvent.setup();
    let respond!: (response: Response) => void;
    const fetchStub = vi.fn(() => new Promise<Response>((resolve) => { respond = resolve; }));
    vi.stubGlobal("fetch", fetchStub);
    const props = { availability, guests: 3, roomCount: 2, bookingPath: "/confirmed-test-entry" };
    const { rerender } = render(<HotelRoomSelection {...props} initialRoomIds={[double]} viewer="unknown" />);

    await user.click(screen.getByRole("checkbox", { name: "Select Suite" }));
    await user.click(screen.getByRole("button", { name: "Continue with selected rooms" }));
    expect(fetchStub).toHaveBeenCalledExactlyOnceWith(expect.stringMatching(/\/auth\/refresh$/), expect.objectContaining({
      method: "POST", credentials: "include", cache: "no-store",
    }));
    expect(screen.getByRole("button", { name: "Checking session…" })).toBeDisabled();
    expect(screen.getByRole("checkbox", { name: "Select Suite" })).toBeDisabled();
    expect(screen.queryByRole("link", { name: "Continue to booking" })).not.toBeInTheDocument();

    respond(Response.json({ message: "Session refreshed", user: { role: "user" } }, { status: 201 }));
    await vi.waitFor(() => expect(navigateToHotelBookingStep).toHaveBeenCalledOnce());
    const [destination] = vi.mocked(navigateToHotelBookingStep).mock.calls[0];
    expectSelectionUrl(destination, [double, suite]);

    const restored = new URL(destination, "https://example.test");
    rerender(<HotelRoomSelection key={destination} {...props} initialRoomIds={restored.searchParams.getAll("roomId")} viewer="user" />);
    expect(screen.getByRole("checkbox", { name: "Select Double" })).toBeChecked();
    expect(screen.getByRole("checkbox", { name: "Select Suite" })).toBeChecked();
    expect(screen.getByRole("link", { name: "Continue to booking" })).toBeInTheDocument();
  });

  it("uses sign-in with the full return URL when the refresh session is rejected", async () => {
    const user = userEvent.setup();
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({ message: "Invalid refresh token" }, { status: 401 })));
    render(<HotelRoomSelection availability={availability} guests={3} roomCount={2} initialRoomIds={[double, suite]} viewer="unknown" />);

    await user.click(screen.getByRole("button", { name: "Continue with selected rooms" }));
    expect(navigateToHotelBookingStep).toHaveBeenCalledOnce();
    const [destination] = vi.mocked(navigateToHotelBookingStep).mock.calls[0];
    const login = new URL(destination, "https://example.test");
    expect(login.pathname).toBe("/login");
    expectSelectionUrl(login.searchParams.get("returnTo")!, [double, suite]);
  });

  it("keeps the selection available for retry after a temporary refresh failure", async () => {
    const user = userEvent.setup();
    vi.stubGlobal("fetch", vi.fn()
      .mockRejectedValueOnce(new TypeError("Failed to fetch"))
      .mockResolvedValueOnce(Response.json({ message: "Session refreshed" }, { status: 201 })));
    render(<HotelRoomSelection availability={availability} guests={3} roomCount={2} initialRoomIds={[double, suite]} viewer="unknown" />);

    await user.click(screen.getByRole("button", { name: "Continue with selected rooms" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Couldn’t verify your session");
    expect(screen.getByRole("checkbox", { name: "Select Suite" })).toBeChecked();
    expect(navigateToHotelBookingStep).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Continue with selected rooms" }));
    expect(navigateToHotelBookingStep).toHaveBeenCalledOnce();
    const [destination] = vi.mocked(navigateToHotelBookingStep).mock.calls[0];
    expectSelectionUrl(destination, [double, suite]);
  });

  it("drops stale rooms from the total and blocks a selection that cannot fit the guests", () => {
    render(<HotelRoomSelection
      availability={availability} guests={4} roomCount={2}
      initialRoomIds={[double, single, "65f1c2e9b1e8a0012a4b7c14"]} viewer="user" bookingPath="/confirmed-test-entry"
    />);
    expect(screen.getByText(/previously selected room is no longer available/)).toBeInTheDocument();
    expect(screen.getByText(/selected rooms fit up to 3 guests/)).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Continue to booking" })).not.toBeInTheDocument();
  });

  it("keeps an unavailable booking entry explicit and disallows non-traveler accounts", () => {
    const props = { availability, guests: 2, roomCount: 1, initialRoomIds: [double] };
    const { rerender } = render(<HotelRoomSelection {...props} viewer="user" />);
    expect(screen.getByText("Online booking is currently unavailable.")).toBeInTheDocument();
    rerender(<HotelRoomSelection {...props} viewer="moderator" bookingPath="/confirmed-test-entry" />);
    expect(screen.getByText("Bookings are available to traveler accounts.")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Continue to booking" })).not.toBeInTheDocument();
  });
});
