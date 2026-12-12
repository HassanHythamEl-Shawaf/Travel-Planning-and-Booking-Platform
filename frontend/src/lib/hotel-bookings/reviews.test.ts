import { describe, expect, it } from "vitest";

import {
  formatAverage,
  ratingCountLabel,
  ratingLabel,
  reviewFieldForMessage,
  starsText,
  stayEnded,
  validateReview,
  wasEdited,
} from "./reviews";

const NOW = new Date("2026-12-06T10:00:00Z");

describe("validateReview", () => {
  it("needs a whole rating from 1 to 5 and at most 1000 characters", () => {
    expect(validateReview(4, "")).toEqual({});
    expect(validateReview(null, "").rating).toMatch(/1 to 5/);
    expect(validateReview(6, "").rating).toMatch(/1 to 5/);
    expect(validateReview(5, "x".repeat(1000))).toEqual({});
    expect(validateReview(5, "x".repeat(1001)).comment).toMatch(/1000 characters/);
  });
});

describe("stayEnded", () => {
  it("allows Completed stays and Confirmed stays from their check-out date", () => {
    expect(stayEnded({ status: "Completed", checkOut: "2026-12-20" }, NOW)).toBe(true);
    expect(stayEnded({ status: "Confirmed", checkOut: "2026-12-06" }, NOW)).toBe(true);
    expect(stayEnded({ status: "Confirmed", checkOut: "2026-12-07" }, NOW)).toBe(false);
    expect(stayEnded({ status: "Cancelled", checkOut: "2026-12-01" }, NOW)).toBe(false);
  });
});

describe("display", () => {
  it("shows stars, averages and counts", () => {
    expect(starsText(4)).toBe("★★★★☆");
    expect(ratingLabel(4.25)).toBe("4.3 out of 5");
    expect(formatAverage(4)).toBe("4");
    expect(ratingCountLabel(1)).toBe("1 rating");
    expect(ratingCountLabel(12)).toBe("12 ratings");
  });

  it("marks a review as edited only after a real change", () => {
    expect(wasEdited({ createdAt: "2026-12-01T10:00:00Z", updatedAt: "2026-12-01T10:00:01Z" })).toBe(false);
    expect(wasEdited({ createdAt: "2026-12-01T10:00:00Z", updatedAt: "2026-12-02T09:00:00Z" })).toBe(true);
  });

  it("finds the field a backend message is about", () => {
    expect(reviewFieldForMessage("rating must not be greater than 5")).toBe("rating");
    expect(reviewFieldForMessage("comment must be shorter than or equal to 1000 characters")).toBe("comment");
    expect(reviewFieldForMessage("This reservation already has a review")).toBeNull();
  });
});
