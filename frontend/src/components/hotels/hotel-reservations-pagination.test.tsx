import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { HotelReservationsPagination } from "./hotel-reservations-pagination";

const { push } = vi.hoisted(() => ({ push: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));

beforeEach(() => push.mockClear());

describe("HotelReservationsPagination", () => {
  it("keeps the filters when changing page", async () => {
    render(
      <HotelReservationsPagination filters={{ status: "Confirmed", from: "2026-12-01" }} page={1} totalPages={2} />,
    );
    await userEvent.click(screen.getByRole("button", { name: "Next" }));
    expect(push).toHaveBeenCalledWith(
      "/moderator/hotel-reservations?status=Confirmed&from=2026-12-01&page=2",
    );
  });

  it("goes back to page 1 without a page number", async () => {
    render(<HotelReservationsPagination filters={{}} page={2} totalPages={2} />);
    await userEvent.click(screen.getByRole("button", { name: "Previous" }));
    expect(push).toHaveBeenCalledWith("/moderator/hotel-reservations");
  });
});
