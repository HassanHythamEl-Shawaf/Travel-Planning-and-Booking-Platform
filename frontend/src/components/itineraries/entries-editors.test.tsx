import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ActivitiesEditor } from "@/components/itineraries/activities-editor";
import { BudgetEntriesEditor } from "@/components/itineraries/budget-entries-editor";
import { resetCurrencyCache } from "@/components/itineraries/currency-select";
import { ItineraryEditorProvider } from "@/components/itineraries/editor-context";
import { BudgetSummaryPanel } from "@/components/itineraries/itinerary-view";
import { TransportEditor } from "@/components/itineraries/transport-editor";
import { ToastProvider } from "@/components/ui/toast-provider";
import type { Itinerary } from "@/lib/itineraries/types";
import { day, itinerary } from "./test-fixtures";

const apiRequest = vi.fn();
vi.mock("@/lib/api/client", () => ({
  apiRequest: (...args: unknown[]) => apiRequest(...args),
  isApiError: (error: unknown) => error instanceof Error && error.name === "ApiError",
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }) }));
vi.mock("@/lib/itineraries/revalidate", () => ({ revalidatePublicItinerary: vi.fn() }));

const ID = "6650f1c2a1b2c3d4e5f60718";
const museum = {
  id: "a1",
  name: "Egyptian Museum",
  description: "",
  time: "09:30",
  cost: 450,
  currency: "EGP",
  images: [{ imageId: "img1", url: "/api/uploads/img1.jpg" }],
};
const day1 = day(1, "cairo", "Cairo", {
  activities: [museum],
  budgetEntries: [{ id: "b1", category: "food", amount: 12.5, currency: "USD", note: "Koshary" }],
});

/** Answers the currency list, and returns `updated` for every change. */
function answer(updated: Itinerary = itinerary({ days: [day1] })) {
  apiRequest.mockImplementation((path: string) =>
    path.startsWith("/currencies")
      ? Promise.resolve({ items: [{ id: "EGP" }, { id: "USD" }], page: 1, limit: 10, total: 2, totalPages: 1 })
      : Promise.resolve(updated),
  );
}

function renderWith(children: React.ReactNode, initial = itinerary({ days: [day1] })) {
  return render(
    <ToastProvider>
      <ItineraryEditorProvider initial={initial}>{children}</ItineraryEditorProvider>
    </ToastProvider>,
  );
}

const changes = () => apiRequest.mock.calls.filter(([path]) => !String(path).startsWith("/currencies"));

beforeEach(() => {
  apiRequest.mockReset();
  resetCurrencyCache();
  answer();
});

describe("ActivitiesEditor (ITN-10, ITN-12)", () => {
  it("adds an activity with a cost in a chosen currency", async () => {
    renderWith(<ActivitiesEditor day={day1} />);
    await userEvent.click(screen.getByRole("button", { name: "Add activity" }));
    await userEvent.click(screen.getByRole("button", { name: "Add activity" }));
    expect(screen.getByText("Enter the activity's name.")).toBeInTheDocument();
    expect(changes()).toHaveLength(0);

    await userEvent.type(screen.getByLabelText("Activity name"), "Khan el-Khalili");
    await userEvent.type(screen.getByLabelText("Cost (optional)"), "200");
    await userEvent.click(screen.getByRole("button", { name: "Add activity" }));
    expect(screen.getByText("Choose the cost's currency.")).toBeInTheDocument();

    await screen.findByRole("option", { name: "EGP" });
    await userEvent.selectOptions(screen.getByLabelText("Cost currency"), "EGP");
    await userEvent.click(screen.getByRole("button", { name: "Add activity" }));
    expect(changes()[0][0]).toBe(`/itineraries/${ID}/days/${day1.id}/activities`);
    expect(JSON.parse(changes()[0][1].body)).toEqual({
      name: "Khan el-Khalili",
      description: "",
      time: null,
      cost: 200,
      currency: "EGP",
    });
  });

  it("deletes an activity only after confirming", async () => {
    renderWith(<ActivitiesEditor day={day1} />);
    await userEvent.click(screen.getByRole("button", { name: "Delete" }));
    expect(changes()).toHaveLength(0);
    await userEvent.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "Delete activity" }));
    expect(changes()[0]).toEqual([`/itineraries/${ID}/days/${day1.id}/activities/a1`, { method: "DELETE" }]);
  });

  it("edits an activity and clears its cost", async () => {
    renderWith(<ActivitiesEditor day={day1} />);
    await userEvent.click(screen.getByRole("button", { name: "Edit" }));
    await userEvent.clear(screen.getByLabelText("Cost (optional)"));
    await userEvent.selectOptions(screen.getByLabelText("Cost currency"), "");
    await userEvent.click(screen.getByRole("button", { name: "Save activity" }));
    expect(changes()[0][0]).toBe(`/itineraries/${ID}/days/${day1.id}/activities/a1`);
    expect(JSON.parse(changes()[0][1].body)).toMatchObject({ name: "Egyptian Museum", cost: null, currency: null });
  });

  it("removes an image after the uploader's confirmation", async () => {
    renderWith(<ActivitiesEditor day={day1} />);
    await userEvent.click(screen.getByRole("button", { name: "Remove" }));
    expect(changes()).toHaveLength(0);
    await userEvent.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "Remove image" }));
    expect(changes()[0]).toEqual([`/itineraries/${ID}/days/${day1.id}/activities/a1/images/img1`, { method: "DELETE" }]);
  });

  it("uploads an image as multipart to the activity", async () => {
    renderWith(<ActivitiesEditor day={day1} />);
    expect(screen.getByText(/4 of 5 remaining/)).toBeInTheDocument();
    const jpeg = new File([new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0])], "a.jpg", { type: "image/jpeg" });
    await userEvent.upload(screen.getByLabelText("Choose a JPG or PNG image"), jpeg);
    const [path, init] = changes()[0];
    expect(path).toBe(`/itineraries/${ID}/days/${day1.id}/activities/a1/images`);
    expect(init.method).toBe("POST");
    expect(init.body).toBeInstanceOf(FormData);
  });
});

describe("BudgetEntriesEditor (ITN-14)", () => {
  it("adds an entry in a category and edits one", async () => {
    renderWith(<BudgetEntriesEditor day={day1} preferredCurrency="USD" />);
    await userEvent.click(screen.getByRole("button", { name: "Add budget entry" }));
    await screen.findAllByRole("option", { name: "USD" });
    await userEvent.selectOptions(screen.getByLabelText("Category"), "accommodation");
    await userEvent.type(screen.getByLabelText("Amount"), "-3");
    await userEvent.click(screen.getByRole("button", { name: "Add entry" }));
    expect(screen.getByText(/0 or more/)).toBeInTheDocument();

    await userEvent.clear(screen.getByLabelText("Amount"));
    await userEvent.type(screen.getByLabelText("Amount"), "80");
    await userEvent.click(screen.getByRole("button", { name: "Add entry" }));
    expect(JSON.parse(changes()[0][1].body)).toEqual({
      category: "accommodation",
      amount: 80,
      currency: "USD",
      note: "",
    });
  });
});

describe("TransportEditor (ITN-16)", () => {
  it("needs a day, both cities and an amount", async () => {
    renderWith(<TransportEditor preferredCurrency="USD" />);
    await userEvent.click(screen.getByRole("button", { name: "Add transport cost" }));
    await userEvent.click(screen.getByRole("button", { name: "Add transport cost" }));
    expect(screen.getByText("Choose the city you leave from.")).toBeInTheDocument();
    expect(screen.getByText("Choose the city you travel to.")).toBeInTheDocument();
    expect(screen.getByText("Enter an amount.")).toBeInTheDocument();
    expect(changes()).toHaveLength(0);
  });
});

describe("BudgetSummaryPanel (ITN-14, ITN-18)", () => {
  it("shows totals by category and day, converted, with the rate date", () => {
    render(<BudgetSummaryPanel budget={itinerary().budget} />);
    expect(screen.getByText("Converted to USD at the exchange rates of 2026-12-04.")).toBeInTheDocument();
    expect(screen.getAllByText(/400\.00 EGP/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/≈ 10\.00 USD/).length).toBeGreaterThan(0);
  });

  it("explains when exchange rates are unavailable", () => {
    const budget = { ...itinerary().budget, conversion: null, conversionError: "No exchange rates available" };
    render(<BudgetSummaryPanel budget={budget} />);
    expect(screen.getByText(/exchange rates are unavailable right now/)).toBeInTheDocument();
    expect(screen.queryByText(/≈/)).not.toBeInTheDocument();
  });
});
