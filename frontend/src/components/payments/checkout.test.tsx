import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { Checkout } from "./checkout";

const { apiRequest, confirmPayment, push } = vi.hoisted(() => ({
  apiRequest: vi.fn(),
  confirmPayment: vi.fn(),
  push: vi.fn(),
}));

vi.mock("@/lib/api/client", () => ({ apiRequest, isApiError: () => false }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));
vi.mock("@stripe/stripe-js", () => ({
  loadStripe: vi.fn(() => Promise.resolve({})),
}));
vi.mock("@stripe/react-stripe-js", () => ({
  Elements: ({ children }: { children: ReactNode }) => children,
  PaymentElement: () => <div>Mock card details</div>,
  useElements: () => ({}),
  useStripe: () => ({ confirmPayment }),
}));

const BOOKING_ID = "6650f1c2a1b2c3d4e5f60740";

const policySummary = {
  bookingType: "hotel" as const,
  bookingId: BOOKING_ID,
  amount: 190,
  currency: "USD",
  holdExpiresAt: "2099-01-01T10:00:00Z",
  policyVersion: "v1",
  policies: {
    cancellationPolicy: { description: "Free cancellation" },
    checkInTime: "14:00",
    checkOutTime: "12:00",
  },
  accepted: false,
  acceptedAt: null,
};

const paymentIntent = {
  id: "payment-1",
  bookingType: "hotel" as const,
  bookingId: BOOKING_ID,
  clientSecret: "pi_test_secret",
  amount: 190,
  currency: "USD",
  status: "requires_payment_method",
  expiresAt: policySummary.holdExpiresAt,
};

beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY", "pk_test_mock");
  apiRequest.mockReset();
  confirmPayment.mockReset().mockResolvedValue({});
  push.mockReset();
  apiRequest.mockImplementation((path: string) => {
    if (path === `/bookings/hotel/${BOOKING_ID}/policies`) {
      return Promise.resolve(policySummary);
    }
    if (path === `/bookings/hotel/${BOOKING_ID}/accept-policies`) {
      return Promise.resolve({});
    }
    if (path === "/payments") return Promise.resolve(paymentIntent);
    return Promise.reject(new Error(`Unexpected API request: ${path}`));
  });
});

afterEach(() => {
  vi.unstubAllEnvs();
});

async function openCardEntry() {
  const user = userEvent.setup();
  render(<Checkout type="hotel" bookingId={BOOKING_ID} />);

  await screen.findByRole("heading", { name: "Review and pay" });
  await user.click(screen.getByRole("checkbox"));
  await user.click(
    screen.getByRole("button", { name: "Continue to card entry" }),
  );
  await screen.findByText("Mock card details");

  return user;
}

describe("Checkout Stripe confirmation", () => {
  it("routes to the hotel confirmation page after successful payment", async () => {
    const user = await openCardEntry();
    await user.click(screen.getByRole("button", { name: "Pay now" }));

    await waitFor(() =>
      expect(push).toHaveBeenCalledWith(
        `/dashboard/hotel-reservations/${BOOKING_ID}/confirmation`,
      ),
    );
    expect(confirmPayment).toHaveBeenCalledWith(
      expect.objectContaining({
        redirect: "if_required",
        confirmParams: {
          return_url: `${window.location.origin}/checkout/hotel/${BOOKING_ID}`,
        },
      }),
    );
    expect(apiRequest).toHaveBeenCalledWith(
      `/bookings/hotel/${BOOKING_ID}/accept-policies`,
      expect.objectContaining({ method: "POST" }),
    );
    expect(apiRequest).toHaveBeenCalledWith(
      "/payments",
      expect.objectContaining({ method: "POST" }),
    );
  });

  it("shows Stripe's decline message and keeps the traveller on checkout", async () => {
    confirmPayment.mockResolvedValueOnce({
      error: { message: "Your card was declined." },
    });
    const user = await openCardEntry();
    await user.click(screen.getByRole("button", { name: "Pay now" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Your card was declined.",
    );
    expect(push).not.toHaveBeenCalled();
    expect(
      screen.getByRole("button", { name: "Pay now" }),
    ).toBeEnabled();
  });
});
