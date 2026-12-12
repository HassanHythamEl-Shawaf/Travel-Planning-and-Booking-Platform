import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ItineraryForm } from "@/components/itineraries/itinerary-form";
import { ItineraryOwnerActions } from "@/components/itineraries/itinerary-owner-actions";
import { ToastProvider } from "@/components/ui/toast-provider";
import { ApiError } from "@/lib/api/errors";
import { itinerary } from "./test-fixtures";

const apiRequest = vi.fn();
const push = vi.fn();
const refresh = vi.fn();
const revalidate = vi.fn();
vi.mock("@/lib/api/client", () => ({
  apiRequest: (...args: unknown[]) => apiRequest(...args),
  isApiError: (error: unknown) => error instanceof Error && error.name === "ApiError",
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push, refresh }) }));
vi.mock("@/lib/itineraries/revalidate", () => ({
  revalidatePublicItinerary: (...args: unknown[]) => revalidate(...args),
}));

beforeEach(() => {
  apiRequest.mockReset();
  push.mockReset();
  refresh.mockReset();
  revalidate.mockReset();
});

describe("ItineraryForm (ITN-01)", () => {
  it("shows field errors and does not call the API for an empty form", async () => {
    render(<ToastProvider><ItineraryForm /></ToastProvider>);
    await userEvent.click(screen.getByRole("button", { name: "Create itinerary" }));
    expect(screen.getByText("Enter a title.")).toBeInTheDocument();
    expect(screen.getByText("Choose at least one country.")).toBeInTheDocument();
    expect(screen.getByText("Choose a start date.")).toBeInTheDocument();
    expect(apiRequest).not.toHaveBeenCalled();
  });

  it("saves edited details and puts a backend message under its field", async () => {
    apiRequest.mockRejectedValueOnce(new ApiError("Unknown country: XX", 400));
    render(<ToastProvider><ItineraryForm itinerary={itinerary()} /></ToastProvider>);
    await userEvent.click(screen.getByRole("button", { name: "Save details" }));
    expect(apiRequest).toHaveBeenCalledWith(
      "/itineraries/6650f1c2a1b2c3d4e5f60718",
      expect.objectContaining({ method: "PATCH" }),
    );
    expect(JSON.parse(apiRequest.mock.calls[0][1].body)).toEqual({
      title: "Ten days in Egypt",
      countries: ["EG"],
      startDate: "2026-12-20",
    });
    expect(await screen.findByText("Unknown country: XX")).toBeInTheDocument();

    apiRequest.mockResolvedValueOnce(itinerary());
    await userEvent.click(screen.getByRole("button", { name: "Save details" }));
    expect(revalidate).toHaveBeenCalledWith("6650f1c2a1b2c3d4e5f60718");
    expect(refresh).toHaveBeenCalled();
  });
});

describe("ItineraryOwnerActions (ITN-20, ITN-01)", () => {
  it("makes an itinerary public at once, and private only after confirming", async () => {
    apiRequest.mockResolvedValue({});
    const { rerender } = render(
      <ToastProvider><ItineraryOwnerActions itinerary={itinerary()} /></ToastProvider>,
    );
    await userEvent.click(screen.getByRole("button", { name: "Make public" }));
    expect(apiRequest).toHaveBeenCalledWith(
      "/itineraries/6650f1c2a1b2c3d4e5f60718/visibility",
      { method: "PATCH", body: JSON.stringify({ isPublic: true }) },
    );
    expect(revalidate).toHaveBeenCalled();

    rerender(<ToastProvider><ItineraryOwnerActions itinerary={itinerary({ isPublic: true })} /></ToastProvider>);
    apiRequest.mockClear();
    await userEvent.click(screen.getByRole("button", { name: "Make private" }));
    expect(apiRequest).not.toHaveBeenCalled();
    expect(screen.getByRole("alertdialog")).toHaveTextContent("disappears from public search");
    await userEvent.click(screen.getAllByRole("button", { name: "Make private" })[1]);
    expect(apiRequest).toHaveBeenCalledWith(
      "/itineraries/6650f1c2a1b2c3d4e5f60718/visibility",
      { method: "PATCH", body: JSON.stringify({ isPublic: false }) },
    );
  });

  it("deletes only after confirmation, then returns to the list", async () => {
    apiRequest.mockResolvedValue({ id: "x", deleted: true });
    render(<ToastProvider><ItineraryOwnerActions itinerary={itinerary()} /></ToastProvider>);
    await userEvent.click(screen.getByRole("button", { name: "Delete" }));
    expect(apiRequest).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole("button", { name: "Delete itinerary" }));
    expect(apiRequest).toHaveBeenCalledWith("/itineraries/6650f1c2a1b2c3d4e5f60718", {
      method: "DELETE",
      body: JSON.stringify({ confirm: true }),
    });
    expect(push).toHaveBeenCalledWith("/itineraries");
  });
});
