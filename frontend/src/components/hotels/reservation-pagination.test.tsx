import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ReservationPagination } from "./reservation-pagination";

const { push } = vi.hoisted(() => ({ push: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));

beforeEach(() => push.mockClear());

describe("ReservationPagination", () => {
  it("goes to the next page of the same group", async () => {
    render(<ReservationPagination group="past" page={2} totalPages={3} />);
    await userEvent.click(screen.getByRole("button", { name: "Next" }));
    expect(push).toHaveBeenCalledWith("/dashboard/hotel-reservations?group=past&page=3");
  });

  it("drops the page number when going back to page 1", async () => {
    render(<ReservationPagination group="cancelled" page={2} totalPages={3} />);
    await userEvent.click(screen.getByRole("button", { name: "Previous" }));
    expect(push).toHaveBeenCalledWith("/dashboard/hotel-reservations?group=cancelled");
  });

  it("shows nothing when there is only one page", () => {
    const { container } = render(
      <ReservationPagination group="upcoming" page={1} totalPages={1} />,
    );
    expect(container.innerHTML).toBe("");
  });
});
