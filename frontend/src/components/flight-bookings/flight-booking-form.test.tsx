import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { FlightBookingForm } from "@/components/flight-bookings/flight-booking-form";
import { ApiError } from "@/lib/api/errors";
import type { FlightBookingSummary } from "@/lib/flight-bookings/types";

const apiRequest = vi.fn();
vi.mock("@/lib/api/client", () => ({
  apiRequest: (...args: unknown[]) => apiRequest(...args),
  isApiError: (error: unknown) => error instanceof Error && error.name === "ApiError",
}));

const segment = {
  direction: "outbound" as const, flightId: "f1", airlineId: "a1", flightNumber: "NA101",
  departureAirportCode: "CAI", arrivalAirportCode: "LHR",
  departureAt: "2026-12-18T08:30:00.000Z", arrivalAt: "2026-12-18T14:30:00.000Z",
  departureLocalTime: "2026-12-18T10:30:00+02:00", arrivalLocalTime: "2026-12-18T14:30:00+00:00",
  departureTimeZone: "Africa/Cairo", arrivalTimeZone: "Europe/London",
  cabinCategory: "Economy", cabinFare: 180, freeBaggageAllowance: 1, maxWeightPerBagKg: 23,
  pricePerExtraBag: 45, maxExtraBagsPerPassenger: 2, seats: 1,
};

function quote(patch: Partial<FlightBookingSummary> = {}): FlightBookingSummary {
  return {
    tripType: "one-way",
    segments: [segment],
    passengers: [{
      fullName: "Sara Hassan", dateOfBirth: "1990-05-05", documentNumber: "A1234567",
      type: "Adult", extraBags: 0, extraBaggageWeightKg: 0, fare: 180, baggageFee: 0,
    }],
    seats: 1, baseFare: 180, baggageFees: 0, totalPrice: 180, currency: "USD",
    ...patch,
  };
}

function renderForm() {
  return render(
    <FlightBookingForm
      selections={[{ flightId: "f1", cabinCategory: "Economy" }]}
      party={{ adults: 1, children: 0, infants: 0 }}
      travelDate="2026-12-18"
      changeFlightHref="/flights/f1"
    />,
  );
}

async function fillAdult() {
  await userEvent.type(screen.getByLabelText("Full name"), "Sara Hassan");
  await userEvent.type(screen.getByLabelText("Date of birth"), "1990-05-05");
  await userEvent.type(screen.getByLabelText("Passport or ID number"), "a1234567");
}

describe("FlightBookingForm (FLT-19, FLT-21)", () => {
  beforeEach(() => apiRequest.mockReset());

  it("shows field errors and never calls the API for an empty form", async () => {
    renderForm();
    await userEvent.click(screen.getByRole("button", { name: "Continue" }));
    expect(screen.getByRole("alert")).toHaveTextContent("Please correct the highlighted fields.");
    expect(screen.getByText(/Enter the full name/)).toBeInTheDocument();
    expect(apiRequest).not.toHaveBeenCalled();
  });

  it("prices passengers, then bags, then shows the backend's summary", async () => {
    apiRequest
      .mockResolvedValueOnce(quote())
      .mockResolvedValueOnce(quote({
        passengers: [{ ...quote().passengers[0], extraBags: 1, extraBaggageWeightKg: 20, baggageFee: 45 }],
        baggageFees: 45, totalPrice: 225,
      }));
    renderForm();
    await fillAdult();
    await userEvent.click(screen.getByRole("button", { name: "Continue" }));

    expect(await screen.findByRole("heading", { name: "Extra baggage" })).toBeInTheDocument();
    expect(JSON.parse(apiRequest.mock.calls[0][1].body)).toEqual({
      outbound: { flightId: "f1", cabinCategory: "Economy" },
      passengers: [{ fullName: "Sara Hassan", dateOfBirth: "1990-05-05", documentNumber: "A1234567", type: "Adult" }],
    });

    await userEvent.selectOptions(screen.getByLabelText("Extra bags"), "1");
    expect(screen.getByText("US$45.00")).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText("Total weight (kg)"), "20");
    await userEvent.click(screen.getByRole("button", { name: "Review summary" }));

    expect(await screen.findByRole("heading", { name: "Booking summary" })).toBeInTheDocument();
    expect(JSON.parse(apiRequest.mock.calls[1][1].body).passengers[0]).toMatchObject({
      extraBags: 1, extraBaggageWeightKg: 20,
    });
    expect(screen.getByText("US$225.00")).toBeInTheDocument();
  });

  it("skips the baggage step when the airline sells no extra bags", async () => {
    apiRequest.mockResolvedValueOnce(quote({ segments: [{ ...segment, maxExtraBagsPerPassenger: 0 }] }));
    renderForm();
    await fillAdult();
    await userEvent.click(screen.getByRole("button", { name: "Continue" }));
    expect(await screen.findByRole("heading", { name: "Booking summary" })).toBeInTheDocument();
  });

  it("puts a backend passenger error under that passenger", async () => {
    apiRequest.mockRejectedValueOnce(
      new ApiError("Passenger 1 (Sara Hassan): is 11 on 2026-12-18, so the passenger type must be Child, not Adult", 400),
    );
    renderForm();
    await fillAdult();
    await userEvent.click(screen.getByRole("button", { name: "Continue" }));
    expect(await screen.findByText(/passenger type must be Child/)).toHaveClass("field-error");
  });

  it("offers another flight when seats or the airline are no longer available", async () => {
    apiRequest.mockRejectedValueOnce(new ApiError("Not enough Economy seats left on flight NA101", 409));
    renderForm();
    await fillAdult();
    await userEvent.click(screen.getByRole("button", { name: "Continue" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Not enough Economy seats left on flight NA101");
    expect(screen.getByRole("link", { name: "Choose another flight" })).toHaveAttribute("href", "/flights/f1");
  });
});
