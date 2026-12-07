import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { getHotelReviews } from "@/lib/hotel-bookings/api";
import { getViewer } from "@/lib/flight-bookings/viewer";
import type { HotelReviewList } from "@/lib/hotel-bookings/types";
import { HotelReviews } from "./hotel-reviews";

vi.mock("@/lib/hotel-bookings/api", () => ({ getHotelReviews: vi.fn() }));
vi.mock("@/lib/flight-bookings/viewer", () => ({ getViewer: vi.fn() }));
vi.mock("@/components/hotels/reviews-pagination", () => ({
  ReviewsPagination: ({ page, totalPages }: { page: number; totalPages: number }) => (
    <nav aria-label="Review pages" data-page={page} data-total-pages={totalPages} />
  ),
}));
vi.mock("@/components/reports/report-dialog", () => ({
  ReportDialog: ({ targetType }: { targetType: string }) => (
    <button type="button">Report {targetType}</button>
  ),
}));

const hotelId = "65f1c2e9b1e8a0012a4b7c10";
const reviews: HotelReviewList = {
  averageRating: 4.5,
  ratingCount: 12,
  data: [{
    id: "65f1c2e9b1e8a0012a4b7c11",
    rating: 5,
    comment: "Wonderful stay.",
    reviewerName: "Amina",
    createdAt: "2026-12-01T10:00:00.000Z",
    updatedAt: "2026-12-01T10:00:00.000Z",
  }],
  total: 12,
  page: 2,
  limit: 10,
  totalPages: 2,
};

describe("hotel reviews", () => {
  beforeEach(() => {
    vi.mocked(getHotelReviews).mockReset();
    vi.mocked(getViewer).mockReset();
    vi.mocked(getHotelReviews).mockResolvedValue(reviews);
    vi.mocked(getViewer).mockResolvedValue("guest");
  });

  it("loads the requested page and renders public reviews and report actions", async () => {
    render(await HotelReviews({ hotelId, page: 2 }));

    expect(getHotelReviews).toHaveBeenCalledExactlyOnceWith(hotelId, 2);
    expect(screen.getByText("4.5")).toBeInTheDocument();
    expect(screen.getByText("Amina")).toBeInTheDocument();
    expect(screen.getByText("Wonderful stay.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Report review" })).toBeInTheDocument();
    expect(screen.getByRole("navigation", { name: "Review pages" })).toHaveAttribute("data-page", "2");
    expect(screen.getByRole("region", { name: "Guest reviews" })).toHaveAttribute("data-hotel-id", hotelId);
  });

  it("does not offer report actions to moderators", async () => {
    vi.mocked(getViewer).mockResolvedValueOnce("moderator");
    render(await HotelReviews({ hotelId }));

    expect(screen.queryByRole("button", { name: "Report review" })).not.toBeInTheDocument();
  });
});
