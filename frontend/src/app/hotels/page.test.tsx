import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { FormHTMLAttributes } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { serverApiRequest } from "@/lib/api/server";
import type { HotelSearchResponse } from "@/lib/hotels/search";
import HotelsPage from "./page";

const { push } = vi.hoisted(() => ({ push: vi.fn() }));

vi.mock("@/lib/api/server", () => ({ serverApiRequest: vi.fn() }));
vi.mock("next/navigation", () => ({
  usePathname: () => "/hotels",
  useRouter: () => ({ push }),
}));
vi.mock("next/form", () => ({
  default: (props: FormHTMLAttributes<HTMLFormElement>) => <form {...props} />,
}));

const stay = {
  destination: "Cairo",
  checkIn: "2099-12-06",
  checkOut: "2099-12-09",
  guests: "2",
  rooms: "1",
  minPrice: "25",
  minRating: "4.46",
  sortBy: "price_asc",
};

function results(page: number): HotelSearchResponse {
  return {
    data: [{
      _id: "65f1c2e9b1e8a0012a4b7c1",
      name: "Cairo Test Hotel",
      address: "River Road",
      city: "Cairo",
      country: "Egypt",
      averageRating: 4.46,
      startingPrice: 87.50,
      availableRoomsCount: 2,
    }],
    total: 11,
    page,
    limit: 10,
    totalPages: 2,
  };
}

async function renderSearch(searchParams: Record<string, string>) {
  const page = await HotelsPage({ searchParams: Promise.resolve(searchParams) });
  let view!: ReturnType<typeof render>;
  await act(async () => { view = render(page); });
  return view;
}

describe("hotel search results", () => {
  beforeEach(() => {
    vi.mocked(serverApiRequest).mockReset();
    push.mockReset();
  });

  it("shows the same rating used by the backend filter", async () => {
    vi.mocked(serverApiRequest).mockResolvedValueOnce(results(1));
    await renderSearch(stay);

    expect(await screen.findByText("Guest rating 4.46 / 5")).toBeInTheDocument();
    expect(serverApiRequest).toHaveBeenCalledWith(expect.stringContaining("minRating=4.46"));
  });

  it("shows a loading state alongside the submitted filters while the API is pending", async () => {
    let respond!: (response: HotelSearchResponse) => void;
    vi.mocked(serverApiRequest).mockImplementationOnce(() => new Promise((resolve) => { respond = resolve; }));
    await renderSearch(stay);

    expect(screen.getByRole("status")).toHaveTextContent("Loading hotel search");
    expect(screen.getByLabelText("City or country")).toHaveValue("Cairo");
    await act(async () => { respond(results(1)); });
    expect(screen.getByRole("heading", { name: "11 matching hotels" })).toBeInTheDocument();
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });

  it("shows a field error and omits the API call for an unsupported URL number", async () => {
    await renderSearch({ ...stay, minPrice: "0x20" });

    expect(screen.getByLabelText("Minimum nightly price (USD)")).toHaveAccessibleDescription(
      "Enter a valid price of 0 or more.",
    );
    expect(serverApiRequest).not.toHaveBeenCalled();
  });

  it("restores submitted filters after paging with an unsaved edit", async () => {
    vi.mocked(serverApiRequest).mockResolvedValueOnce(results(1)).mockResolvedValueOnce(results(2));
    const user = userEvent.setup();
    const { rerender } = await renderSearch(stay);
    const minimumPrice = screen.getByLabelText("Minimum nightly price (USD)");

    await user.clear(minimumPrice);
    await user.type(minimumPrice, "99");
    expect(minimumPrice).toHaveValue(99);
    await user.click(await screen.findByRole("button", { name: "Next" }));

    const [href] = push.mock.calls[0];
    const searchParams = Object.fromEntries(new URL(href, "http://localhost").searchParams);
    expect(searchParams).toEqual({ ...stay, page: "2" });
    const newPage = await HotelsPage({ searchParams: Promise.resolve(searchParams) });
    await act(async () => { rerender(newPage); });
    await screen.findByRole("button", { name: "Previous" });

    expect(screen.getByLabelText("Minimum nightly price (USD)")).toHaveValue(25);
    expect(serverApiRequest).toHaveBeenLastCalledWith(expect.stringContaining("page=2"));
  });
});
