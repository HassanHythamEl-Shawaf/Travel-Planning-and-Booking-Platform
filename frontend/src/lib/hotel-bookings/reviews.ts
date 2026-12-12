import type { BookingStatus } from "@/components/ui/status-badge";

/** Same limits as the backend's review rules (HTL-23). */
export const MIN_RATING = 1;
export const MAX_RATING = 5;
export const MAX_COMMENT_LENGTH = 1000;
export const RATINGS = [1, 2, 3, 4, 5];

/** Query parameter the hotel details page uses for the reviews page (HTL-24). */
export const REVIEWS_PAGE_PARAM = "reviewsPage";

export interface ReviewErrors {
  rating?: string;
  comment?: string;
}

export function validateReview(rating: number | null, comment: string): ReviewErrors {
  const errors: ReviewErrors = {};
  if (rating === null || !Number.isInteger(rating) || rating < MIN_RATING || rating > MAX_RATING) {
    errors.rating = `Choose a rating from ${MIN_RATING} to ${MAX_RATING}.`;
  }
  if (comment.trim().length > MAX_COMMENT_LENGTH) {
    errors.comment = `Keep your review to ${MAX_COMMENT_LENGTH} characters.`;
  }
  return errors;
}

/**
 * The backend's eligibility rule: a Completed stay, or a Confirmed one whose
 * check-out date has arrived (the backend completes it when the review is sent).
 */
export function stayEnded(
  booking: { status: BookingStatus; checkOut: string },
  now: Date,
): boolean {
  if (booking.status === "Completed") return true;
  return booking.status === "Confirmed" && booking.checkOut.slice(0, 10) <= now.toISOString().slice(0, 10);
}

/** "★★★★☆" for 4; screen readers get ratingLabel instead. */
export function starsText(rating: number): string {
  const full = Math.max(0, Math.min(MAX_RATING, Math.round(rating)));
  return "★".repeat(full) + "☆".repeat(MAX_RATING - full);
}

export function ratingLabel(rating: number): string {
  return `${formatAverage(rating)} out of ${MAX_RATING}`;
}

/** 4.25 -> "4.3", 4 -> "4" */
export function formatAverage(average: number): string {
  return Number.isInteger(average) ? String(average) : average.toFixed(1);
}

export function ratingCountLabel(count: number): string {
  return `${count} ${count === 1 ? "rating" : "ratings"}`;
}

/** Which field a backend validation message is about, if any. */
export function reviewFieldForMessage(message: string): keyof ReviewErrors | null {
  if (/comment/i.test(message)) return "comment";
  if (/rating/i.test(message)) return "rating";
  return null;
}

/** Edited when updated more than a minute after it was written. */
export function wasEdited(review: { createdAt: string; updatedAt: string }): boolean {
  return Date.parse(review.updatedAt) - Date.parse(review.createdAt) > 60_000;
}
