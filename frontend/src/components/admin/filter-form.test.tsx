import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { FilterForm } from "@/components/admin/filter-form";

const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }), usePathname: () => "/admin/bookings" }));

const fields = [
  { name: "type", label: "Type", type: "hidden" as const },
  { name: "q", label: "Search", type: "text" as const },
  { name: "from", label: "Booked from", type: "date" as const },
  { name: "to", label: "Booked to", type: "date" as const },
];

describe("FilterForm", () => {
  beforeEach(() => {
    push.mockReset();
  });

  it("puts non-empty values in the URL and resets to page 1", async () => {
    render(<FilterForm fields={fields} values={{ type: "hotel" }} dateRange={["from", "to"]} />);
    await userEvent.type(screen.getByLabelText("Search"), "nile");
    await userEvent.click(screen.getByRole("button", { name: "Apply filters" }));
    expect(push).toHaveBeenCalledWith("/admin/bookings?type=hotel&q=nile");
  });

  it("blocks a start date after the end date", async () => {
    render(<FilterForm fields={fields} values={{ from: "2026-12-05", to: "2026-12-01" }} dateRange={["from", "to"]} />);
    await userEvent.click(screen.getByRole("button", { name: "Apply filters" }));
    expect(screen.getByText(/on or after the start date/)).toBeInTheDocument();
    expect(push).not.toHaveBeenCalled();
  });

  it("clears the filters but keeps hidden ones", async () => {
    render(<FilterForm fields={fields} values={{ type: "hotel", q: "x" }} />);
    await userEvent.click(screen.getByRole("button", { name: "Clear" }));
    expect(push).toHaveBeenCalledWith("/admin/bookings?type=hotel");
  });
});
