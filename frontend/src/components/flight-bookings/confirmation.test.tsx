import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ETicketButton } from "@/components/flight-bookings/e-ticket-button";
import { downloadName } from "@/lib/flight-bookings/download";
import {
  PaymentConfirmationWaiter,
  POLL_INTERVAL_MS,
  POLL_LIMIT_MS,
} from "@/components/flight-bookings/payment-confirmation-waiter";

const apiRequest = vi.fn();
const refresh = vi.fn();
vi.mock("@/lib/api/client", () => ({ apiRequest: (...args: unknown[]) => apiRequest(...args) }));
// Like Next.js, the router object stays the same between renders.
const router = { refresh };
vi.mock("next/navigation", () => ({ useRouter: () => router }));

describe("e-ticket download (FLT-23)", () => {
  const fetchMock = vi.fn();

  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal("fetch", fetchMock);
    URL.createObjectURL = vi.fn(() => "blob:ticket");
    URL.revokeObjectURL = vi.fn();
  });
  afterEach(() => vi.unstubAllGlobals());

  it("names the file after the backend header, or the fallback name", () => {
    expect(downloadName('attachment; filename="e-ticket-K7QM2X.pdf"', "fallback.pdf")).toBe("e-ticket-K7QM2X.pdf");
    expect(downloadName(null, "e-ticket-K7QM2X.pdf")).toBe("e-ticket-K7QM2X.pdf");
  });

  it("downloads the PDF with the session cookie", async () => {
    fetchMock.mockResolvedValue(new Response(new Blob(["%PDF-"]), { status: 200 }));
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
    render(<ETicketButton bookingId="b1" bookingReference="K7QM2X" />);

    await userEvent.click(screen.getByRole("button", { name: "Download e-ticket (PDF)" }));

    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringMatching(/\/flight-bookings\/b1\/e-ticket$/),
      expect.objectContaining({ credentials: "include" }),
    );
    expect(click).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("shows the backend message when the ticket is not available", async () => {
    fetchMock.mockResolvedValue(
      Response.json({ message: "The e-ticket is available once the booking is confirmed" }, { status: 409 }),
    );
    render(<ETicketButton bookingId="b1" bookingReference="K7QM2X" />);

    await userEvent.click(screen.getByRole("button", { name: "Download e-ticket (PDF)" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("available once the booking is confirmed");
  });
});

describe("waiting for payment confirmation (PAY-01, FLT-23)", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    apiRequest.mockReset();
    refresh.mockReset();
  });
  afterEach(() => vi.useRealTimers());

  it("re-renders the page once the backend reports the booking confirmed", async () => {
    apiRequest
      .mockResolvedValueOnce({ status: "Pending Payment" })
      .mockResolvedValueOnce({ status: "Confirmed" });
    render(<PaymentConfirmationWaiter bookingId="b1" />);
    expect(screen.getByRole("status")).toHaveTextContent("Confirming your payment");

    await act(() => vi.advanceTimersByTimeAsync(POLL_INTERVAL_MS));
    expect(refresh).not.toHaveBeenCalled();
    await act(() => vi.advanceTimersByTimeAsync(POLL_INTERVAL_MS));
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(apiRequest).toHaveBeenCalledWith("/flight-bookings/b1");
  });

  it("stops checking after a minute and offers a way forward", async () => {
    apiRequest.mockResolvedValue({ status: "Pending Payment" });
    render(<PaymentConfirmationWaiter bookingId="b1" />);

    await act(() => vi.advanceTimersByTimeAsync(POLL_LIMIT_MS + POLL_INTERVAL_MS));

    expect(screen.getByText("Your payment is still being confirmed")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Continue to payment" })).toHaveAttribute("href", "/checkout/flight/b1");
    const calls = apiRequest.mock.calls.length;
    await act(() => vi.advanceTimersByTimeAsync(POLL_INTERVAL_MS * 3));
    expect(apiRequest.mock.calls.length).toBe(calls);
  });
});
