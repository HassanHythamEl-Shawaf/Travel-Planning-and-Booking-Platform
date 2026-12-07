import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ApiError } from "@/lib/api/errors";
import type { AvailableRoom } from "@/lib/hotel-bookings/types";

import { HotelBookingForm } from "./hotel-booking-form";

const { apiRequest, push } = vi.hoisted(() => ({ apiRequest: vi.fn(), push: vi.fn() }));

vi.mock("@/lib/api/client", () => ({
  apiRequest,
  isApiError: (error: unknown) => error instanceof Error && error.name === "ApiError",
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));

const ROOM: AvailableRoom = {
  _id: "6650f1c2a1b2c3d4e5f60721",
  name: "Deluxe",
  type: "Double",
  beds: 1,
  pricePerNight: 200,
  occupancy: { maxAdults: 2, maxChildren: 1 },
  totalStayPrice: 600,
};
const SELECTION = {
  hotelId: "6650f1c2a1b2c3d4e5f60718",
  checkIn: "2026-12-20",
  checkOut: "2026-12-23",
  roomIds: [ROOM._id],
};
const ROOM_LIST = `/hotels/${SELECTION.hotelId}?checkIn=2026-12-20&checkOut=2026-12-23`;
const QUOTE = {
  hotelId: SELECTION.hotelId,
  hotelName: "Nile View",
  checkIn: "2026-12-20",
  checkOut: "2026-12-23",
  nights: 3,
  rooms: [
    { roomId: ROOM._id, roomName: "Deluxe", adults: 2, childrenAges: [], pricePerNight: 200, nights: 3, subtotal: 600 },
  ],
  totalPrice: 600,
  currency: "USD",
};

function renderForm() {
  render(<HotelBookingForm selection={SELECTION} rooms={[ROOM]} roomListHref={ROOM_LIST} />);
}

async function setAdults(value: string) {
  const adults = screen.getByLabelText("Adults");
  await userEvent.clear(adults);
  if (value) await userEvent.type(adults, value);
}

beforeEach(() => {
  apiRequest.mockReset();
  push.mockReset();
});

describe("HotelBookingForm", () => {
  it("checks occupancy live, prices the stay, then holds and goes to checkout", async () => {
    renderForm();
    await setAdults("3");
    expect(screen.getByText("This room holds up to 2 adults, 1 child.")).toBeInTheDocument();
    await setAdults("2");
    expect(screen.getByText("2 adults · fits this room")).toBeInTheDocument();

    apiRequest.mockResolvedValueOnce(QUOTE);
    await userEvent.click(screen.getByRole("button", { name: "Review price" }));
    const body = JSON.stringify({
      hotelId: SELECTION.hotelId,
      checkIn: "2026-12-20",
      checkOut: "2026-12-23",
      rooms: [{ roomId: ROOM._id, adults: 2, childrenAges: [] }],
    });
    expect(apiRequest).toHaveBeenCalledWith("/hotel-bookings/quote", { method: "POST", body });
    expect(await screen.findByRole("heading", { name: "Booking summary" })).toBeInTheDocument();
    expect(screen.getAllByText("$600.00").length).toBeGreaterThan(0);

    apiRequest.mockResolvedValueOnce({ ...QUOTE, id: "hold1", status: "Pending Payment", holdExpiresAt: "2026-12-06T12:10:00Z" });
    await userEvent.click(screen.getByRole("button", { name: "Proceed to payment" }));
    expect(apiRequest).toHaveBeenLastCalledWith("/hotel-bookings", { method: "POST", body });
    expect(push).toHaveBeenCalledWith("/checkout/hotel/hold1");
  });

  it("sends the user back to the room list when a room was taken meanwhile", async () => {
    renderForm();
    apiRequest
      .mockResolvedValueOnce(QUOTE)
      .mockRejectedValueOnce(new ApiError('Room "Deluxe" is not available for the selected dates', 409));
    await userEvent.click(screen.getByRole("button", { name: "Review price" }));
    await userEvent.click(await screen.findByRole("button", { name: "Proceed to payment" }));

    expect(await screen.findByText('Room "Deluxe" is not available for the selected dates')).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Back to the room list" }).getAttribute("href")).toBe(ROOM_LIST);
    expect(screen.getByRole("button", { name: "Proceed to payment" })).toBeDisabled();
    expect(push).not.toHaveBeenCalled();
  });

  it("shows a backend occupancy message under the room's field", async () => {
    renderForm();
    apiRequest.mockRejectedValueOnce(new ApiError('Room "Deluxe" holds at most 2 adults', 400));
    await userEvent.click(screen.getByRole("button", { name: "Review price" }));

    expect(await screen.findByText('Room "Deluxe" holds at most 2 adults')).toBeInTheDocument();
    expect(screen.getByLabelText("Adults")).toHaveAttribute("aria-invalid", "true");
  });

  it("needs an adult and every child's age before asking the backend", async () => {
    renderForm();
    await setAdults("0");
    const children = screen.getByLabelText("Children (ages 0–17)");
    await userEvent.clear(children);
    await userEvent.type(children, "1");
    await userEvent.click(screen.getByRole("button", { name: "Review price" }));

    expect(screen.getByText("A reservation needs at least one adult.")).toBeInTheDocument();
    expect(screen.getByText("Choose an age.")).toBeInTheDocument();
    expect(apiRequest).not.toHaveBeenCalled();
  });
});
