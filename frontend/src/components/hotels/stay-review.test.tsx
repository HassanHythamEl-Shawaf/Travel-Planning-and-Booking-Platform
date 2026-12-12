import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ApiError } from "@/lib/api/errors";
import type { MyReview } from "@/lib/hotel-bookings/types";

import { StayReview } from "./stay-review";

const { apiRequest, refresh, showToast } = vi.hoisted(() => ({
  apiRequest: vi.fn(),
  refresh: vi.fn(),
  showToast: vi.fn(),
}));

vi.mock("@/lib/api/client", () => ({
  apiRequest,
  isApiError: (error: unknown) => error instanceof Error && error.name === "ApiError",
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));
vi.mock("@/components/ui/toast-provider", () => ({ useToast: () => ({ showToast }) }));

const BOOKING = "6650f1c2a1b2c3d4e5f60740";
const REVIEW: MyReview = {
  id: "6650f1c2a1b2c3d4e5f60799",
  bookingId: BOOKING,
  hotelId: "6650f1c2a1b2c3d4e5f60718",
  rating: 4,
  comment: "Lovely stay",
  isHidden: false,
  createdAt: "2026-12-01T10:00:00Z",
  updatedAt: "2026-12-01T10:00:00Z",
};

beforeEach(() => {
  for (const mock of [apiRequest, refresh, showToast]) mock.mockReset();
});

describe("StayReview", () => {
  it("posts a rating and comment, then shows the review", async () => {
    apiRequest.mockResolvedValueOnce(REVIEW);
    render(<StayReview bookingId={BOOKING} initialReview={null} />);

    await userEvent.click(screen.getByRole("radio", { name: "4 stars" }));
    await userEvent.type(screen.getByLabelText("Review (optional)"), "Lovely stay");
    expect(screen.getByText("11 / 1000")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Post review" }));

    expect(apiRequest).toHaveBeenCalledWith(`/hotel-bookings/${BOOKING}/review`, {
      method: "POST",
      body: JSON.stringify({ rating: 4, comment: "Lovely stay" }),
    });
    expect(await screen.findByText("Lovely stay")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Edit review" })).toBeInTheDocument();
    expect(showToast).toHaveBeenCalled();
    expect(refresh).toHaveBeenCalled();
  });

  it("asks for a rating before sending anything", async () => {
    render(<StayReview bookingId={BOOKING} initialReview={null} />);
    await userEvent.click(screen.getByRole("button", { name: "Post review" }));

    expect(screen.getByText("Choose a rating from 1 to 5.")).toBeInTheDocument();
    expect(apiRequest).not.toHaveBeenCalled();
  });

  it("edits the rating and clears the comment", async () => {
    apiRequest.mockResolvedValueOnce({ ...REVIEW, rating: 5, comment: null });
    render(<StayReview bookingId={BOOKING} initialReview={REVIEW} />);

    await userEvent.click(screen.getByRole("button", { name: "Edit review" }));
    await userEvent.click(screen.getByRole("radio", { name: "5 stars" }));
    await userEvent.clear(screen.getByLabelText("Review (optional)"));
    await userEvent.click(screen.getByRole("button", { name: "Save changes" }));

    expect(apiRequest).toHaveBeenCalledWith(`/reviews/${REVIEW.id}`, {
      method: "PATCH",
      body: JSON.stringify({ rating: 5, comment: "" }),
    });
    expect(await screen.findByText("You didn’t write a comment.")).toBeInTheDocument();
  });

  it("deletes only after confirming, then offers the form again", async () => {
    apiRequest.mockResolvedValueOnce({ deleted: true, reviewId: REVIEW.id });
    render(<StayReview bookingId={BOOKING} initialReview={REVIEW} />);

    await userEvent.click(screen.getByRole("button", { name: "Delete review" }));
    expect(screen.getByRole("alertdialog")).toBeInTheDocument();
    expect(apiRequest).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole("button", { name: "Delete" }));

    expect(apiRequest).toHaveBeenCalledWith(`/reviews/${REVIEW.id}`, { method: "DELETE" });
    expect(await screen.findByRole("button", { name: "Post review" })).toBeInTheDocument();
  });

  it("shows the backend's reason when the stay can't be reviewed", async () => {
    apiRequest.mockRejectedValueOnce(new ApiError("This reservation already has a review", 409));
    render(<StayReview bookingId={BOOKING} initialReview={null} />);

    await userEvent.click(screen.getByRole("radio", { name: "3 stars" }));
    await userEvent.click(screen.getByRole("button", { name: "Post review" }));

    expect(await screen.findByText("This reservation already has a review")).toBeInTheDocument();
  });
});
