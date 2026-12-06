import { render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { HotelPaymentWaiter } from "./hotel-payment-waiter";

const { apiRequest, refresh } = vi.hoisted(() => ({ apiRequest: vi.fn(), refresh: vi.fn() }));

vi.mock("@/lib/api/client", () => ({ apiRequest }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));

const ID = "6650f1c2a1b2c3d4e5f60740";
const LATER = "2099-01-01T10:00:00Z";

beforeEach(() => {
  apiRequest.mockReset();
  refresh.mockReset();
});

describe("HotelPaymentWaiter", () => {
  it("re-renders the page once the payment is confirmed", async () => {
    apiRequest.mockResolvedValueOnce({ status: "Confirmed" });
    render(
      <HotelPaymentWaiter bookingId={ID} holdExpiresAt={LATER} payHref={null} reservationsHref="/r" />,
    );

    await waitFor(() => expect(refresh).toHaveBeenCalled());
    expect(apiRequest).toHaveBeenCalledWith(`/hotel-bookings/${ID}`);
  });

  it("keeps waiting while pending and offers checkout during the hold", async () => {
    apiRequest.mockResolvedValue({ status: "Pending Payment" });
    render(
      <HotelPaymentWaiter
        bookingId={ID}
        holdExpiresAt={LATER}
        payHref={`/checkout/hotel/${ID}`}
        reservationsHref="/r"
      />,
    );

    await waitFor(() => expect(apiRequest).toHaveBeenCalled());
    expect(screen.getByText(/Confirming your payment/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Haven’t paid yet/ }).getAttribute("href")).toBe(
      `/checkout/hotel/${ID}`,
    );
    expect(refresh).not.toHaveBeenCalled();
  });

  it("re-renders straight away when the hold has already run out", async () => {
    render(
      <HotelPaymentWaiter
        bookingId={ID}
        holdExpiresAt="2000-01-01T00:00:00Z"
        payHref={null}
        reservationsHref="/r"
      />,
    );

    await waitFor(() => expect(refresh).toHaveBeenCalled());
    expect(apiRequest).not.toHaveBeenCalled();
  });
});
