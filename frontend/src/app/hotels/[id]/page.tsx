import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";

import { HotelRoomSelection } from "@/components/hotels/hotel-room-selection";
import { HotelReviews } from "@/components/hotels/hotel-reviews";
import { HotelStayForm } from "@/components/hotels/hotel-stay-form";
import { ErrorState } from "@/components/ui/states";
import { getViewer } from "@/lib/flight-bookings/viewer";
import { BOOKING_PATH } from "@/lib/hotel-bookings/selection";
import { parsePage } from "@/lib/hotel-bookings/view";
import { getHotelAvailability, getHotelProfile } from "@/lib/hotels/details-api";
import {
  hotelCityLabel,
  hotelCancellationNotes,
  hotelPhotoSrc,
  readHotelStay,
  readSelectedHotelRoomIds,
  validateHotelStay,
  type HotelDetailsQuery,
  type HotelProfile,
} from "@/lib/hotels/details";
import { hotelDetailsHref, hotelSearchQuery } from "@/lib/hotels/search";

interface HotelDetailsPageProps {
  params: Promise<{ id: string }>;
  searchParams: Promise<HotelDetailsQuery>;
}

export async function generateMetadata({ params }: HotelDetailsPageProps): Promise<Metadata> {
  const hotel = await getHotelProfile((await params).id);
  return {
    title: hotel.name,
    description: hotel.description?.trim().slice(0, 160) || `View hotel details and check room availability in ${hotelCityLabel(hotel.city)}.`,
  };
}

function HotelProfileSections({ hotel }: { hotel: HotelProfile }) {
  const photos = [...new Set((hotel.photos ?? []).map(hotelPhotoSrc).filter((url) => url !== undefined))];
  const policy = hotel.cancellationPolicy;
  const policyNotes = hotelCancellationNotes(policy);
  const tiers = policy?.cancellationTiers ?? [];
  const deadline = !tiers.length && policy?.freeCancellationHours != null
    ? `Free cancellation up to ${policy.freeCancellationHours} hours before check-in.`
    : undefined;
  return (
    <>
      {photos.length > 0 && (
        <section className="form-stack" aria-labelledby="hotel-photos">
          <h2 className="card-title" id="hotel-photos">Photos</h2>
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {photos.map((src, index) => (
              <li key={src} className="relative aspect-[4/3] overflow-hidden rounded bg-[var(--paper)]">
                <Image
                  src={src}
                  alt={`${hotel.name}, photo ${index + 1}`}
                  fill
                  sizes="(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw"
                  className="object-cover"
                  referrerPolicy="no-referrer"
                  unoptimized
                />
              </li>
            ))}
          </ul>
        </section>
      )}
      <div className="grid gap-4 md:grid-cols-2">
        <section className="panel form-stack" aria-labelledby="hotel-overview">
          <h2 className="card-title" id="hotel-overview">About this hotel</h2>
          <p className="whitespace-pre-line break-words">{hotel.description}</p>
          <h3 className="font-semibold">Amenities</h3>
          {hotel.amenities?.length ? (
            <ul className="list-disc pl-5">
              {hotel.amenities.map((amenity, index) => <li key={`${index}:${amenity}`}>{amenity}</li>)}
            </ul>
          ) : <p className="field-hint">No amenities listed.</p>}
        </section>
        <section className="panel form-stack" aria-labelledby="hotel-policies">
          <h2 className="card-title" id="hotel-policies">Hotel policies</h2>
          <dl className="form-grid">
            <div><dt className="font-semibold">Check-in time</dt><dd>{hotel.checkInTime || "Not listed"}</dd></div>
            <div><dt className="font-semibold">Check-out time</dt><dd>{hotel.checkOutTime || "Not listed"}</dd></div>
          </dl>
          <div className="text-sm">
            <h3 className="font-semibold">Cancellation policy</h3>
            {deadline && <p>{deadline}</p>}
            {!tiers.length && policy?.refundPercentageAfterDeadline != null && (
              <p>{policy.refundPercentageAfterDeadline}% refund after the free cancellation deadline.</p>
            )}
            {tiers.length > 0 && (
              <ul className="list-disc pl-5">
                {tiers
                  .slice()
                  .sort((left, right) => right.daysBeforeCheckIn - left.daysBeforeCheckIn)
                  .map((tier) => (
                    <li key={tier.daysBeforeCheckIn}>
                      {tier.daysBeforeCheckIn} day{tier.daysBeforeCheckIn === 1 ? "" : "s"} before check-in: {tier.refundPercentage}% refund
                    </li>
                  ))}
              </ul>
            )}
            {policyNotes && <p className="whitespace-pre-line">{policyNotes}</p>}
            {!policyNotes && !deadline && policy?.refundPercentageAfterDeadline == null && (
              <p>No cancellation policy listed.</p>
            )}
          </div>
          {hotel.houseRules && hotel.houseRules.length > 0 && (
            <div className="text-sm">
              <h3 className="font-semibold">House rules</h3>
              <ul className="list-disc pl-5">
                {hotel.houseRules.map((rule, index) => <li key={`${index}:${rule}`}>{rule}</li>)}
              </ul>
            </div>
          )}
        </section>
      </div>
    </>
  );
}

export default async function HotelDetailsPage({ params, searchParams }: HotelDetailsPageProps) {
  const [{ id }, raw] = await Promise.all([params, searchParams]);
  const hotel = await getHotelProfile(id);
  const stay = readHotelStay(raw);
  const today = new Date().toISOString().slice(0, 10);
  const searched = [raw.checkIn, raw.checkOut, raw.guests, raw.rooms].some((value) => value !== undefined);
  const errors = searched ? validateHotelStay(stay, today) : {};
  const validStay = searched && Object.keys(errors).length === 0;
  const result = validStay ? await getHotelAvailability(hotel._id, stay) : undefined;
  const availability = result?.availability;
  const initialRoomIds = readSelectedHotelRoomIds(raw.roomId);
  const detailsPath = hotelDetailsHref(hotel._id, {});
  const searchHref = validStay
    ? `/hotels?${new URLSearchParams(hotelSearchQuery({ destination: hotel.city, ...stay }))}`
    : "/hotels";
  const stayKey = new URLSearchParams({ ...stay, today }).toString();

  return (
    <main className="workspace-main form-stack">
      <Link className="text-link" href={searchHref}>Back to hotel search</Link>
      <header className="page-heading">
        <div>
          <h1 className="break-words">{hotel.name}</h1>
          <p>{[hotel.address, hotelCityLabel(hotel.city), hotel.country].filter(Boolean).join(", ")}</p>
          <p>
            {hotel.starClass ? `${hotel.starClass}-star hotel · ` : ""}
            {hotel.averageRating ? `Guest rating ${hotel.averageRating} / 5` : "No guest ratings yet"}
          </p>
        </div>
      </header>
      <HotelProfileSections hotel={hotel} />
      <section className="form-stack" id="available-rooms" aria-labelledby="hotel-rooms">
        <h2 className="card-title" id="hotel-rooms">Rooms and availability</h2>
        <HotelStayForm
          key={stayKey}
          action={`${detailsPath}#available-rooms`}
          values={stay}
          initialErrors={errors}
          today={today}
        />
        {result?.message && <ErrorState title="Couldn’t check room availability" message={result.message} />}
        {availability && (
          <HotelRoomSelection
            key={`${stayKey}:${initialRoomIds.join(",")}`}
            availability={availability}
            guests={Number(stay.guests)}
            roomCount={Number(stay.rooms)}
            initialRoomIds={initialRoomIds}
            viewer={availability.rooms.length ? await getViewer() : "guest"}
            bookingPath={BOOKING_PATH}
          />
        )}
      </section>
      <HotelReviews hotelId={hotel._id} page={parsePage(raw.reviewsPage)} />
    </main>
  );
}
