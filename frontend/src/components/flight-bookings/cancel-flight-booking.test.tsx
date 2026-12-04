import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { CancelFlightBooking } from "@/components/flight-bookings/cancel-flight-booking";
import { ToastProvider } from "@/components/ui/toast-provider";
import { ApiError } from "@/lib/api/errors";

const apiRequest = vi.fn();
const refresh = vi.fn();
const router = { refresh };
vi.mock("@/lib/api/client", () => ({
  apiRequest: (...args: unknown[]) => apiRequest(...args),
  isApiError: (error: unknown) => error instanceof Error && error.name === "ApiError",
}));
vi.mock("next/navigation", () => ({ useRouter: () => router }));

const preview = (refundAmount: number, refundPercentage: number) => ({
  bookingId: "b1", bookingReference: "CQA2C2", totalPrice: 650, currency: "USD",
  daysBeforeDeparture: 13, refundPercentage, refundAmount,
});

function renderDialog() {
  render(
    <ToastProvider>
      <CancelFlightBooking bookingId="b1" />
    </ToastProvider>,
  );
}

async function openDialog() {
  await userEvent.click(screen.getByRole("button", { name: "Cancel booking" }));
  return screen.findByRole("alertdialog", { name: "Cancel this booking?" });
}

describe("CancelFlightBooking (FLT-26)", () => {
  beforeEach(() => {
    apiRequest.mockReset();
    refresh.mockReset();
  });

  it("shows the refund before anything is cancelled", async () => {
    apiRequest.mockResolvedValueOnce(preview(325, 50));
    renderDialog();
    const dialog = await openDialog();

    expect(await within(dialog).findByText(/You will get back/)).toHaveTextContent(
      "You will get back US$325.00 (50% of US$650.00).",
    );
    expect(apiRequest).toHaveBeenCalledTimes(1);
    expect(apiRequest).toHaveBeenCalledWith("/flight-bookings/b1/refund-preview");
  });

  it("cancels with the amount the user saw, then refreshes the page", async () => {
    apiRequest
      .mockResolvedValueOnce(preview(325, 50))
      .mockResolvedValueOnce({ booking: {}, refund: { refundAmount: 325, refundPercentage: 50, currency: "USD", refundId: "re_1", status: "Pending" } });
    renderDialog();
    const dialog = await openDialog();
    await within(dialog).findByText(/You will get back/);

    await userEvent.click(within(dialog).getByRole("button", { name: "Cancel booking" }));

    expect(apiRequest).toHaveBeenLastCalledWith("/flight-bookings/b1/cancel", {
      method: "POST",
      body: JSON.stringify({ confirm: true, expectedRefundAmount: 325 }),
    });
    expect(await screen.findByText(/A refund of US\$325.00 is on its way/)).toBeInTheDocument();
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it("explains when no refund applies", async () => {
    apiRequest.mockResolvedValueOnce(preview(0, 0));
    renderDialog();
    const dialog = await openDialog();
    expect(await within(dialog).findByText(/No refund applies/)).toBeInTheDocument();
  });

  it("shows the new refund if it changed since the preview", async () => {
    apiRequest
      .mockResolvedValueOnce(preview(325, 50))
      .mockRejectedValueOnce(new ApiError("The refund is now 0 USD, not 325; please review it again", 409))
      .mockResolvedValueOnce(preview(0, 0));
    renderDialog();
    const dialog = await openDialog();
    await within(dialog).findByText(/You will get back/);

    await userEvent.click(within(dialog).getByRole("button", { name: "Cancel booking" }));

    expect(await within(dialog).findByRole("alert")).toHaveTextContent(
      "The refund is now 0 USD, not 325. Please review the new amount before cancelling.",
    );
    expect(within(dialog).getByText(/No refund applies/)).toBeInTheDocument();
    expect(refresh).not.toHaveBeenCalled();
  });

  it("shows the backend reason when the booking can no longer be cancelled", async () => {
    apiRequest.mockRejectedValueOnce(new ApiError("A booking cannot be cancelled after departure", 409));
    renderDialog();
    const dialog = await openDialog();

    expect(await within(dialog).findByRole("alert")).toHaveTextContent("cannot be cancelled after departure");
    expect(within(dialog).queryByRole("button", { name: "Cancel booking" })).not.toBeInTheDocument();
  });

  it("keeps the booking when the user changes their mind", async () => {
    apiRequest.mockResolvedValueOnce(preview(325, 50));
    renderDialog();
    const dialog = await openDialog();
    await within(dialog).findByText(/You will get back/);

    await userEvent.click(within(dialog).getByRole("button", { name: "Keep booking" }));

    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    expect(apiRequest).toHaveBeenCalledTimes(1);
  });
});
