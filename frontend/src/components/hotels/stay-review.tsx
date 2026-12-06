"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { FormEvent } from "react";

import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { TextAreaField } from "@/components/ui/text-field";
import { useToast } from "@/components/ui/toast-provider";
import { apiRequest, isApiError } from "@/lib/api/client";
import {
  MAX_COMMENT_LENGTH,
  RATINGS,
  ratingLabel,
  reviewFieldForMessage,
  starsText,
  validateReview,
  type ReviewErrors,
} from "@/lib/hotel-bookings/reviews";
import type { MyReview } from "@/lib/hotel-bookings/types";

import styles from "./reviews.module.css";

/**
 * HTL-23: the traveller's own rating (1-5) and optional review (max 1000
 * characters) for a finished stay, one per reservation; edit it, or delete
 * it after confirming (GEN-03). After a delete the stay can be reviewed again.
 */
export function StayReview({
  bookingId,
  initialReview,
}: {
  bookingId: string;
  initialReview: MyReview | null;
}) {
  const router = useRouter();
  const { showToast } = useToast();
  const [review, setReview] = useState<MyReview | null>(initialReview);
  const [editing, setEditing] = useState(initialReview === null);
  const [rating, setRating] = useState<number | null>(initialReview?.rating ?? null);
  const [comment, setComment] = useState(initialReview?.comment ?? "");
  const [errors, setErrors] = useState<ReviewErrors>({});
  const [formError, setFormError] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  function showError(error: unknown) {
    if (!isApiError(error)) {
      setFormError("We couldn't reach the review service. Please try again.");
      return;
    }
    const field = error.status === 400 ? reviewFieldForMessage(error.message) : null;
    if (field) setErrors({ [field]: error.message });
    else setFormError(error.message);
  }

  function startEditing() {
    setRating(review?.rating ?? null);
    setComment(review?.comment ?? "");
    setErrors({});
    setFormError("");
    setEditing(true);
  }

  function stopEditing() {
    setErrors({});
    setFormError("");
    setEditing(false);
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const found = validateReview(rating, comment);
    setErrors(found);
    setFormError("");
    if (found.rating || found.comment) return;

    const text = comment.trim();
    setBusy(true);
    try {
      const saved = review
        ? await apiRequest<MyReview>(`/reviews/${review.id}`, {
            method: "PATCH",
            // An empty comment removes it.
            body: JSON.stringify({ rating, comment: text }),
          })
        : await apiRequest<MyReview>(`/hotel-bookings/${bookingId}/review`, {
            method: "POST",
            body: JSON.stringify({ rating, ...(text && { comment: text }) }),
          });
      showToast(review ? "Your review was updated." : "Thanks for reviewing your stay.");
      setReview(saved);
      setEditing(false);
      router.refresh();
    } catch (error) {
      showError(error);
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!review) return;
    setBusy(true);
    setFormError("");
    try {
      await apiRequest(`/reviews/${review.id}`, { method: "DELETE" });
      showToast("Your review was deleted.");
      setReview(null);
      setRating(null);
      setComment("");
      setEditing(true);
      router.refresh();
    } catch (error) {
      showError(error);
    } finally {
      setBusy(false);
      setConfirmingDelete(false);
    }
  }

  if (review && !editing) {
    return (
      <div className="form-stack">
        <p className={styles.summary}>
          <span className={styles.stars} aria-hidden="true">
            {starsText(review.rating)}
          </span>
          <span>{ratingLabel(review.rating)}</span>
        </p>
        {review.comment ? (
          <p className={styles.comment}>{review.comment}</p>
        ) : (
          <p className="field-hint">You didn’t write a comment.</p>
        )}
        {review.isHidden ? (
          <p className="form-alert">An administrator hid this review, so other guests can’t see it.</p>
        ) : null}
        {formError ? (
          <p className="form-alert" role="alert">
            {formError}
          </p>
        ) : null}
        <div className="field-actions">
          <Button variant="secondary" onClick={startEditing} disabled={busy}>
            Edit review
          </Button>
          <Button variant="danger" onClick={() => setConfirmingDelete(true)} disabled={busy}>
            Delete review
          </Button>
        </div>
        <ConfirmDialog
          open={confirmingDelete}
          title="Delete your review?"
          message="Your rating and comment will be removed from the hotel’s page. You can review this stay again afterwards."
          confirmLabel="Delete"
          cancelLabel="Keep review"
          busy={busy}
          onCancel={() => setConfirmingDelete(false)}
          onConfirm={remove}
        />
      </div>
    );
  }

  return (
    <form className="form-stack" onSubmit={save} noValidate>
      <fieldset
        className={styles.rating}
        aria-describedby={errors.rating ? "review-rating-error" : undefined}
      >
        <legend className="field-label">Rating</legend>
        <div className={styles.ratingOptions}>
          {RATINGS.map((value) => (
            <label key={value} className={styles.ratingOption}>
              <input
                type="radio"
                name="rating"
                value={value}
                checked={rating === value}
                aria-invalid={Boolean(errors.rating)}
                onChange={() => {
                  setRating(value);
                  setErrors((current) => ({ ...current, rating: undefined }));
                }}
              />
              <span>
                {value} {value === 1 ? "star" : "stars"}
              </span>
            </label>
          ))}
        </div>
        {errors.rating ? (
          <p className="field-error" id="review-rating-error">
            {errors.rating}
          </p>
        ) : null}
      </fieldset>

      <TextAreaField
        label="Review (optional)"
        id="review-comment"
        name="comment"
        rows={5}
        maxLength={MAX_COMMENT_LENGTH}
        value={comment}
        error={errors.comment}
        hint={`${comment.length} / ${MAX_COMMENT_LENGTH}`}
        onChange={(event) => {
          setComment(event.target.value);
          setErrors((current) => ({ ...current, comment: undefined }));
        }}
      />

      {formError ? (
        <p className="form-alert" role="alert">
          {formError}
        </p>
      ) : null}

      <div className="field-actions">
        <Button type="submit" disabled={busy}>
          {busy ? "Saving…" : review ? "Save changes" : "Post review"}
        </Button>
        {review ? (
          <Button variant="ghost" onClick={stopEditing} disabled={busy}>
            Cancel
          </Button>
        ) : null}
      </div>
    </form>
  );
}
