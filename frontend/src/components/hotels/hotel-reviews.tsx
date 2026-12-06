import { ReviewsPagination } from "@/components/hotels/reviews-pagination";
import { ReportDialog } from "@/components/reports/report-dialog";
import { EmptyState } from "@/components/ui/states";
import { getViewer } from "@/lib/flight-bookings/viewer";
import { getHotelReviews } from "@/lib/hotel-bookings/api";
import {
  formatAverage,
  ratingCountLabel,
  ratingLabel,
  starsText,
  wasEdited,
} from "@/lib/hotel-bookings/reviews";
import { formatDate } from "@/lib/hotel-bookings/view";

import styles from "./reviews.module.css";

/**
 * HTL-24: a hotel's average rating, number of ratings and reviews, newest
 * first, 10 per page. For the slot on Person 5's hotel details page:
 *
 *   <HotelReviews hotelId={hotel.id} page={parsePage(query.reviewsPage)} />
 *
 * Server-rendered; the report buttons are Wael's ReportDialog (GEN-09).
 */
export async function HotelReviews({ hotelId, page = 1 }: { hotelId: string; page?: number }) {
  const [list, viewer] = await Promise.all([getHotelReviews(hotelId, page), getViewer()]);
  // Reports are for travellers: admins and moderators would get a 403 (and be sent to /forbidden).
  const canReport = viewer !== "admin" && viewer !== "moderator";

  return (
    <section className="panel form-stack" aria-labelledby="hotel-reviews-title">
      <div className="form-stack">
        <h2 id="hotel-reviews-title">Reviews</h2>
        {list.ratingCount > 0 ? (
          <p className={styles.summary}>
            <span className={styles.average}>{formatAverage(list.averageRating)}</span>
            <span className={styles.stars} role="img" aria-label={ratingLabel(list.averageRating)}>
              {starsText(list.averageRating)}
            </span>
            <span>{ratingCountLabel(list.ratingCount)}</span>
          </p>
        ) : null}
      </div>

      {list.ratingCount === 0 ? (
        <EmptyState title="No reviews yet" message="Guests can review this hotel after their stay." />
      ) : list.data.length === 0 ? (
        <p className="table-empty">There are no more reviews. Go back to the first page to read them.</p>
      ) : (
        <>
          <ul className={styles.list}>
            {list.data.map((review) => (
              <li key={review.id} className={styles.review}>
                <div className={styles.head}>
                  <strong>{review.reviewerName}</strong>
                  <span className={styles.stars} role="img" aria-label={ratingLabel(review.rating)}>
                    {starsText(review.rating)}
                  </span>
                </div>
                <p className="field-hint">
                  {formatDate(review.createdAt)}
                  {wasEdited(review) ? " · edited" : ""}
                </p>
                {review.comment ? <p className={styles.comment}>{review.comment}</p> : null}
                {canReport ? (
                  <div>
                    <ReportDialog targetType="review" targetId={review.id} isLoggedIn={viewer !== "guest"} />
                  </div>
                ) : null}
              </li>
            ))}
          </ul>
          <ReviewsPagination page={list.page} totalPages={list.totalPages} />
        </>
      )}
    </section>
  );
}
