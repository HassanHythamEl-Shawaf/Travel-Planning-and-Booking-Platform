import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { DaysEditor } from "@/components/itineraries/days-editor";
import { ItineraryEditorProvider } from "@/components/itineraries/editor-context";
import { ToastProvider } from "@/components/ui/toast-provider";
import { ApiError } from "@/lib/api/errors";
import { day, itinerary } from "./test-fixtures";

const apiRequest = vi.fn();
const refresh = vi.fn();
vi.mock("@/lib/api/client", () => ({
  apiRequest: (...args: unknown[]) => apiRequest(...args),
  isApiError: (error: unknown) => error instanceof Error && error.name === "ApiError",
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), refresh }) }));
vi.mock("@/lib/itineraries/revalidate", () => ({ revalidatePublicItinerary: vi.fn() }));

const ID = "6650f1c2a1b2c3d4e5f60718";

function renderEditor(initial = itinerary()) {
  return render(
    <ToastProvider>
      <ItineraryEditorProvider initial={initial}>
        <DaysEditor />
      </ItineraryEditorProvider>
    </ToastProvider>,
  );
}

beforeEach(() => {
  apiRequest.mockReset();
  refresh.mockReset();
});

describe("DaysEditor (ITN-05, ITN-07, ITN-08, ITN-09)", () => {
  it("groups consecutive days in the same city with day count and subtotal", () => {
    renderEditor();
    const cairo = screen.getByRole("region", { name: "Cairo, days 1 to 2" });
    expect(within(cairo).getByText(/2 days/)).toBeInTheDocument();
    expect(within(cairo).getByText(/400\.00 EGP/)).toBeInTheDocument();
    expect(within(cairo).getByText(/10\.00 USD/)).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "Luxor, days 3 to 3" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Move day 1 up" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Move day 3 down" })).toBeDisabled();
  });

  it("moves a day and shows the numbers and dates the backend returns", async () => {
    const moved = itinerary({
      days: [day(1, "luxor", "Luxor"), day(2, "cairo", "Cairo"), day(3, "cairo", "Cairo")],
    });
    apiRequest.mockResolvedValue(moved);
    renderEditor();
    await userEvent.click(screen.getByRole("button", { name: "Move day 3 up" }));
    expect(apiRequest).toHaveBeenCalledWith(`/itineraries/${ID}/days/${day(3, "luxor", "Luxor").id}/position`, {
      method: "PATCH",
      body: JSON.stringify({ position: 2 }),
    });
    expect(await screen.findByText("Day 1 · Sun 20 Dec 2026")).toBeInTheDocument();
  });

  it("deletes a day only after confirmation", async () => {
    apiRequest.mockResolvedValue(itinerary({ days: [day(1, "cairo", "Cairo")] }));
    renderEditor();
    await userEvent.click(screen.getAllByRole("button", { name: "Delete day" })[2]);
    expect(apiRequest).not.toHaveBeenCalled();
    const dialog = screen.getByRole("alertdialog");
    expect(dialog).toHaveTextContent("Delete day 3?");
    await userEvent.click(within(dialog).getByRole("button", { name: "Delete day" }));
    expect(apiRequest).toHaveBeenCalledWith(`/itineraries/${ID}/days/${day(3, "luxor", "Luxor").id}`, {
      method: "DELETE",
      body: JSON.stringify({ confirm: true }),
    });
  });

  it("asks for a city before adding a day", async () => {
    renderEditor();
    await userEvent.click(screen.getByRole("button", { name: "Add day" }));
    expect(screen.getByText("Choose the day's city.")).toBeInTheDocument();
    expect(apiRequest).not.toHaveBeenCalled();
  });

  it("stops at 60 days", () => {
    const days = Array.from({ length: 60 }, (_, i) => day(i + 1, "cairo", "Cairo"));
    renderEditor(itinerary({ days }));
    expect(screen.getByText(/has 60 days, the most allowed/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Add day" })).not.toBeInTheDocument();
  });

  it("reloads after a conflicting change (409)", async () => {
    apiRequest.mockRejectedValue(new ApiError("Please retry", 409));
    renderEditor();
    await userEvent.click(screen.getByRole("button", { name: "Move day 2 down" }));
    expect(await screen.findByText(/changed somewhere else/)).toBeInTheDocument();
    expect(refresh).toHaveBeenCalled();
  });
});
