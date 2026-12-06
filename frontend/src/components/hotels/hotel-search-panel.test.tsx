import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { FormHTMLAttributes } from "react";
import { describe, expect, it, vi } from "vitest";

import { HotelSearchPanel } from "./hotel-search-panel";

const submit = vi.fn();

vi.mock("next/form", () => ({
  default: ({ onSubmit, ...props }: FormHTMLAttributes<HTMLFormElement>) => (
    <form {...props} onSubmit={(event) => {
      onSubmit?.(event);
      if (!event.defaultPrevented) {
        submit(event.currentTarget.getAttribute("action"), Object.fromEntries(new FormData(event.currentTarget)));
      }
      event.preventDefault();
    }} />
  ),
}));

const today = "2026-12-06";
const stay = { destination: "Cairo", checkIn: today, checkOut: "2026-12-09", guests: "2" };
const groups = [
  { value: "1", label: "1. Cairo (days 1–2)" },
  { value: "2", label: "2. Luxor (days 3–4)" },
];

describe("HotelSearchPanel", () => {
  it("prefills public search fields and submits criteria without a page", async () => {
    submit.mockClear();
    render(<HotelSearchPanel today={today} initialValues={{ ...stay, minPrice: "25", sortBy: "price_asc" }} />);

    expect(screen.getByLabelText("City or country")).toHaveValue("Cairo");
    expect(screen.getByLabelText("Check-in")).toHaveValue(today);
    expect(screen.getByLabelText("Rooms")).toHaveValue(1);
    await userEvent.click(screen.getByRole("button", { name: "Search hotels" }));

    expect(submit).toHaveBeenCalledExactlyOnceWith("/hotels", {
      ...stay, rooms: "1", minPrice: "25", maxPrice: "", minRating: "", sortBy: "price_asc",
    });
  });

  it("blocks an invalid stay, displays field errors and focuses the first invalid field", async () => {
    submit.mockClear();
    render(<HotelSearchPanel today={today} initialValues={{ ...stay, checkIn: "2026-12-05", checkOut: "2026-12-05" }} />);
    await userEvent.click(screen.getByRole("button", { name: "Search hotels" }));

    expect(submit).not.toHaveBeenCalled();
    expect(screen.getByLabelText("Check-in")).toHaveFocus();
    expect(screen.getByLabelText("Check-in")).toHaveAccessibleDescription("Check-in cannot be in the past.");
    expect(screen.getByLabelText("Check-out")).toHaveAccessibleDescription("Check-out must be after check-in.");
  });

  it("exposes an initial validation error on the matching field", () => {
    render(<HotelSearchPanel initialErrors={{ maxPrice: "Maximum price must be at least the minimum price." }} />);
    expect(screen.getByLabelText("Maximum nightly price (USD)")).toHaveAccessibleDescription(
      "Maximum price must be at least the minimum price.",
    );
  });

  it("submits only the city group and counts to the itinerary lookup", async () => {
    submit.mockClear();
    render(<HotelSearchPanel
      action="/itineraries/trip/lookups#hotels"
      initialValues={{ guests: "3" }}
      itinerary={{ groups, initialGroup: "2" }}
    />);

    expect(screen.getByLabelText("City group")).toHaveValue("2");
    expect(screen.queryByLabelText("Check-in")).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Search hotels" }));
    expect(submit).toHaveBeenCalledExactlyOnceWith("/itineraries/trip/lookups#hotels", {
      group: "2", guests: "3", rooms: "1",
    });
  });

  it("checks itinerary count limits without requiring city-group records", async () => {
    submit.mockClear();
    const user = userEvent.setup();
    render(<HotelSearchPanel
      action="/itineraries/trip/lookups#hotels"
      initialValues={{ guests: "51", rooms: "21" }}
      itinerary={{ groups }}
    />);
    expect(screen.getByLabelText("City group")).toHaveValue("1");
    await user.click(screen.getByRole("button", { name: "Search hotels" }));

    expect(submit).not.toHaveBeenCalled();
    expect(screen.getByLabelText("Guests")).toHaveAccessibleDescription("Enter 1 to 50 guests.");
    expect(screen.getByLabelText("Rooms")).toHaveAccessibleDescription("Enter 1 to 20 rooms.");
  });
});
