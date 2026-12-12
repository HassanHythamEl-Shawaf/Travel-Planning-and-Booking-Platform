import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { apiRequest } from "@/lib/api/client";
import { ApiError } from "@/lib/api/errors";
import type { HotelProfile } from "@/lib/hotels/details";
import { HotelPolicyForm } from "./hotel-policy-form";

vi.mock("@/lib/api/client", () => ({ apiRequest: vi.fn() }));

const hotel: HotelProfile = {
  _id: "65f1c2e9b1e8a0012a4b7c10",
  name: "Nile View",
  description: "Hotel on the river.",
  address: "1 River Road",
  city: "Luxor",
  country: "Egypt",
};

describe("HotelPolicyForm", () => {
  beforeEach(() => {
    vi.mocked(apiRequest).mockReset();
  });

  it("uses hotel policy defaults and saves the actual nested policy shape", async () => {
    const user = userEvent.setup();
    vi.mocked(apiRequest).mockResolvedValueOnce(hotel);
    render(<HotelPolicyForm hotel={hotel} />);
    expect(screen.getByLabelText("Check-in time")).toHaveValue("14:00");
    expect(screen.getByLabelText("Check-out time")).toHaveValue("12:00");
    expect(screen.getByLabelText(/free cancellation cutoff/i)).toHaveValue(24);

    fireEvent.change(screen.getByLabelText("Check-in time"), { target: { value: "15:30" } });
    await user.clear(screen.getByLabelText("Refund after cutoff (%)"));
    await user.type(screen.getByLabelText("Refund after cutoff (%)"), "12.5");
    await user.clear(screen.getByLabelText("Cancellation policy description"));
    await user.type(screen.getByLabelText("House rules"), " No smoking {Enter}   {Enter}Quiet after 22:00");
    await user.click(screen.getByRole("button", { name: "Save hotel policies" }));

    expect(apiRequest).toHaveBeenCalledExactlyOnceWith(`/hotels/${hotel._id}/policies`, {
      method: "PUT",
      body: JSON.stringify({
        checkInTime: "15:30", checkOutTime: "12:00",
        cancellationPolicy: { freeCancellationHours: 24, refundPercentageAfterDeadline: 12.5, description: "" },
        houseRules: ["No smoking", "Quiet after 22:00"],
      }),
    });
    expect(screen.getByRole("status")).toHaveTextContent("Hotel policies saved.");
  });

  it("shows field errors for missing times and invalid numeric policies", async () => {
    const user = userEvent.setup();
    render(<HotelPolicyForm hotel={hotel} />);
    fireEvent.change(screen.getByLabelText("Check-in time"), { target: { value: "" } });
    await user.clear(screen.getByLabelText(/free cancellation cutoff/i));
    await user.clear(screen.getByLabelText("Refund after cutoff (%)"));
    await user.type(screen.getByLabelText("Refund after cutoff (%)"), "101");
    await user.click(screen.getByRole("button", { name: "Save hotel policies" }));
    expect(screen.getByLabelText("Check-in time")).toHaveAccessibleDescription("Enter a valid check-in time.");
    expect(screen.getByLabelText(/free cancellation cutoff/i)).toHaveAccessibleDescription("Enter a number of hours of 0 or more.");
    expect(screen.getByLabelText("Refund after cutoff (%)")).toHaveAccessibleDescription("Enter a refund percentage from 0 to 100.");
    expect(apiRequest).not.toHaveBeenCalled();
  });

  it("updates cutoff and refund without keeping generated terms or losing custom text and house rules", async () => {
    const user = userEvent.setup();
    vi.mocked(apiRequest).mockResolvedValueOnce(hotel);
    const notes = "Contact reception for group booking questions.\nQuote your confirmation number.";
    render(<HotelPolicyForm hotel={{
      ...hotel,
      houseRules: ["Quiet after 22:00", "No smoking"],
      cancellationPolicy: {
        freeCancellationHours: 24,
        refundPercentageAfterDeadline: 30,
        description: `Free cancellation up to 24 hours before check-in.\n30% refund after the free cancellation deadline.\n${notes}`,
      },
    }} />);
    expect(screen.getByLabelText("Cancellation policy description")).toHaveValue(notes);
    fireEvent.change(screen.getByLabelText(/free cancellation cutoff/i), { target: { value: "36" } });
    fireEvent.change(screen.getByLabelText("Refund after cutoff (%)"), { target: { value: "12.5" } });
    await user.click(screen.getByRole("button", { name: "Save hotel policies" }));

    expect(apiRequest).toHaveBeenCalledExactlyOnceWith(`/hotels/${hotel._id}/policies`, {
      method: "PUT",
      body: JSON.stringify({
        checkInTime: "14:00", checkOutTime: "12:00",
        cancellationPolicy: { freeCancellationHours: 36, refundPercentageAfterDeadline: 12.5, description: notes },
        houseRules: ["Quiet after 22:00", "No smoking"],
      }),
    });
  });

  it("preserves and saves tiered cancellation policies", async () => {
    const user = userEvent.setup();
    vi.mocked(apiRequest).mockResolvedValueOnce(hotel);
    const tieredHotel: HotelProfile = {
      ...hotel,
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
    };
    render(<HotelPolicyForm hotel={tieredHotel} />);
    expect(screen.getByLabelText(/cancellation tiers/i)).toHaveValue("7:100\n3:50\n1:20");
    await user.click(screen.getByRole("button", { name: "Save hotel policies" }));

    expect(apiRequest).toHaveBeenCalledExactlyOnceWith(`/hotels/${hotel._id}/policies`, {
      method: "PUT",
      body: JSON.stringify({
        checkInTime: "14:00",
        checkOutTime: "12:00",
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
        houseRules: [],
      }),
    });
  });

  it("rejects malformed or out-of-range cancellation tiers", async () => {
    const user = userEvent.setup();
    render(<HotelPolicyForm hotel={hotel} />);
    await user.type(
      screen.getByLabelText(/cancellation tiers/i),
      "7:100\n3:120",
    );
    await user.click(screen.getByRole("button", { name: "Save hotel policies" }));
    expect(screen.getByLabelText(/cancellation tiers/i)).toHaveAccessibleDescription(
      "Each refund percentage must be from 0 to 100.",
    );
    expect(apiRequest).not.toHaveBeenCalled();
  });

  it("maps nested backend validation and preserves the form when the save fails", async () => {
    const user = userEvent.setup();
    vi.mocked(apiRequest)
      .mockRejectedValueOnce(new ApiError("cancellationPolicy.description must be a string", 400))
      .mockRejectedValueOnce(new ApiError("Service unavailable", 503));
    render(<HotelPolicyForm hotel={{ ...hotel, houseRules: ["No smoking"] }} />);
    await user.click(screen.getByRole("button", { name: "Save hotel policies" }));
    expect(screen.getByLabelText("Cancellation policy description"))
      .toHaveAccessibleDescription("cancellationPolicy.description must be a string");
    await user.click(screen.getByRole("button", { name: "Save hotel policies" }));
    expect(screen.getByRole("alert")).toHaveTextContent("Service unavailable");
    expect(screen.getByLabelText("House rules")).toHaveValue("No smoking");
  });
});
