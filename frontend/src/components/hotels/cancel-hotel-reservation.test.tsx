import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ApiError } from "@/lib/api/errors";

import { CancelHotelReservation } from "./cancel-hotel-reservation";

const { apiRequest, push, refresh, showToast } = vi.hoisted(() => ({
  apiRequest: vi.fn(),
  push: vi.fn(),
  refresh: vi.fn(),
  showToast: vi.fn(),
}));

vi.mock("@/lib/api/client", () => ({
  apiRequest,
  isApiError: (error: unknown) => error instanceof Error && error.name === "ApiError",
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push, refresh }) }));
vi.mock("@/components/ui/toast-provider", () => ({ useToast: () => ({ showToast }) }));

const ID = "6650f1c2a1b2c3d4e5f60740";
const preview = (refundAmount: number, refundPercentage: number) => ({
  bookingId: ID,
  status: "Confirmed",
  checkIn: "2026-12-20",
  totalPrice: 200,
  currency: "USD",
  refundPercentage,
  refundAmount,
});

beforeEach(() => {
  for (const mock of [apiRequest, push, refresh, showToast]) mock.mockReset();
});

describe("CancelHotelReservation", () => {
  it("shows the refund, cancels with the amount shown and refreshes the page", async () => {
    apiRequest.mockResolvedValueOnce(preview(100, 50)).mockResolvedValueOnce({
      bookingId: ID,
      status: "Cancelled",
      cancelledAt: "2026-12-06T12:00:00Z",
      refundPercentage: 50,
      refundAmount: 100,
      currency: "USD",
      refundId: "re_1",
    });
    render(<CancelHotelReservation bookingId={ID} />);

    await userEvent.click(screen.getByRole("button", { name: "Cancel reservation" }));
    expect(await screen.findByText("$100.00")).toBeInTheDocument();
    expect(apiRequest).toHaveBeenCalledWith(`/hotel-bookings/${ID}/refund-preview`);

    const [, confirmButton] = screen.getAllByRole("button", { name: "Cancel reservation" });
    await userEvent.click(confirmButton);

    expect(apiRequest).toHaveBeenLastCalledWith(`/hotel-bookings/${ID}/cancel`, {
      method: "POST",
      body: JSON.stringify({ confirm: true, expectedRefundAmount: 100 }),
    });
    expect(showToast).toHaveBeenCalledWith(expect.stringMatching(/\$100\.00/));
    expect(refresh).toHaveBeenCalled();
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  });

  it("shows the new amount when the refund changed before confirming", async () => {
    apiRequest
      .mockResolvedValueOnce(preview(100, 50))
      .mockRejectedValueOnce(new ApiError("The refund changed", 409))
      .mockResolvedValueOnce(preview(0, 0));
    render(<CancelHotelReservation bookingId={ID} />);

    await userEvent.click(screen.getByRole("button", { name: "Cancel reservation" }));
    await screen.findByText("$100.00");
    await userEvent.click(screen.getAllByRole("button", { name: "Cancel reservation" })[1]);

    expect(await screen.findByText(/refund changed to \$0\.00/)).toBeInTheDocument();
    expect(screen.getByText(/No refund applies/)).toBeInTheDocument();
    expect(refresh).not.toHaveBeenCalled();
  });

  it("explains why when the reservation can no longer be cancelled", async () => {
    apiRequest.mockRejectedValueOnce(
      new ApiError("Only Confirmed reservations before check-in can be cancelled", 409),
    );
    render(<CancelHotelReservation bookingId={ID} />);

    await userEvent.click(screen.getByRole("button", { name: "Cancel reservation" }));

    expect(await screen.findByText(/before check-in can be cancelled/)).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: "Cancel reservation" })).toHaveLength(1);
    await userEvent.click(screen.getByRole("button", { name: "Keep reservation" }));
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  });
});
