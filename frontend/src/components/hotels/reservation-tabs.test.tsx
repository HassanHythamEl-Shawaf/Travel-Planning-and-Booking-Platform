import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { ReservationTabs } from "./reservation-tabs";


const counts = { upcoming: 2, past: 5, cancelled: 0 };

describe("ReservationTabs", () => {
  it("links to each group with its count", () => {
    render(<ReservationTabs active="upcoming" counts={counts} />);

    expect(screen.getByRole("link", { name: "Upcoming 2" }).getAttribute("href")).toBe(
      "/dashboard/hotel-reservations?group=upcoming",
    );
    expect(screen.getByRole("link", { name: "Past 5" }).getAttribute("href")).toBe(
      "/dashboard/hotel-reservations?group=past",
    );
    expect(screen.getByRole("link", { name: "Cancelled 0" }).getAttribute("href")).toBe(
      "/dashboard/hotel-reservations?group=cancelled",
    );
  });

  it("marks only the active group as the current page", () => {
    render(<ReservationTabs active="past" counts={counts} />);

    const current = screen
      .getAllByRole("link")
      .filter((link) => link.getAttribute("aria-current") === "page");
    expect(current.map((link) => link.textContent)).toEqual(["Past 5"]);
  });
});
