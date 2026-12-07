# HotelSearchPanel (ITN-25)

Import the named export from `@/components/hotels/hotel-search-panel`. The
default form submits a GET request to `/hotels`. Pass `initialValues` as
strings to prefill any of the public search fields, including `destination`,
`checkIn` and `checkOut` (`YYYY-MM-DD`), `guests`, and `rooms`.

`/itineraries/[id]/lookups` currently uses a dedicated server-rendered hotel
form and result list backed by the owner-only
`GET /api/itineraries/:id/hotels` endpoint. Keep its itinerary-specific city,
date, guest, room, validation and pagination behavior intact if reusing this
panel there in the future.

## Hotel search, booking and reviews (HTL-15–24)

The details route uses the public `GET /api/hotels/:id` and
`GET /api/hotels/:id/rooms/available?checkIn=&checkOut=` endpoints. The
selection is provisional until the booking API quotes and holds the rooms.
Guests can sign in through the shared `returnTo` flow, which carries the stay
and selected room IDs back to the details route for another availability check.

The implemented details route links selected rooms to `/hotels/book`. That
booking route requires a traveler session, rechecks room availability,
collects guest details per room, and gets the final price from
`POST /api/hotel-bookings/quote` before creating the booking. It hands the
result to shared checkout. The public hotel details route also renders
`HotelReviews` with rating summaries, review listings, reporting and
pagination. Eligible completed reservation details use `StayReview` to submit,
edit or delete the traveler’s own review.

## Member 2 hotel creation handoff (HTL-01)

Import `HotelProfileForm` from `@/components/hotels/hotel-profile-form`. Use it
as a standalone form in the authenticated admin creation step, outside the
moderator-account form. With no `hotel` prop, it calls `POST /api/hotels` and
shows a confirmation after a successful save. Supply `onSaved` to add and
select the new provider in the existing moderator setup.

```tsx
<HotelProfileForm
  onSaved={(hotel) => {
    const item: ProviderItem = {
      id: hotel._id,
      type: "hotel",
      name: hotel.name,
      isActive: true,
    };
    setCreated((current) => [item, ...current.filter((p) => p.id !== item.id)]);
    setProviderId(item.id);
    setErrors((current) => ({ ...current, provider: undefined }));
  }}
/>
```

The callback receives the backend hotel profile with its MongoDB `_id`.
Keep the created provider selected if account creation fails so the admin
can retry the account step. Passing an existing `hotel` switches the form
to the assigned-moderator edit flow. The backend reserves `PATCH /api/hotels/:id`
and the hotel photo routes for the assigned moderator.

## Hotel moderator workspace (HTL-01, HTL-09, HTL-10)

`/moderator` uses the signed-in moderator's `/api/moderator/assignment` to
load the hotel. Hotel policy updates go to `PUT /api/hotels/:id/policies`.
The cancellation policy supports one free-cancellation cutoff and one
refund percentage after that cutoff.

The workspace exposes `#rooms` with `data-slot="hotel-room-management"`,
carrying `data-hotel-id` from the assignment-backed profile. Its Reservations
link opens `/moderator/hotel-reservations`, which lists and filters the
assigned hotel's reservations.

### Room inventory and availability (HTL-03–06, HTL-08)

- `GET /api/hotels/:hotelId/rooms` provides full details for active rooms.
  The assigned moderator's `GET /api/hotels/:hotelId/availability?checkIn=&checkOut=`
  response lists room IDs and names, including inactive rooms, and supplies
  each room's status and optional reservation reference. The workspace uses
  both successful reads to identify inactive rooms. Reactivate an inactive
  room to load its full profile.
- Room creation, edits, activity changes, and deletion use the existing room
  endpoints. The backend can reject deactivation when a reservation overlaps,
  and rejects deletion when any reservation or scheduled range exists.
- Range creation and editing send `checkIn`, `checkOut`, and `status`
  (`available` or `maintenance`). Dates are UTC calendar dates and check-out
  is exclusive. The backend rejects overlapping ranges, including a block
  placed inside an existing availability window.

**Manage dates** loads saved ranges through the assigned-moderator endpoint
`GET /api/hotels/:hotelId/rooms/:roomId/availability-ranges`. The list
contains `available` and `maintenance` records ordered by start date,
with `_id`, `roomId`, `startDate`, `endDate`, and `status`. Booking and
hold records are excluded. The editor uses those IDs for PATCH, including
after a dashboard reload, and checks the saved dates and status returned
by the API. The API has no range deletion operation.

### Moderator reservations (HTL-22)

The reservations page calls `GET /api/hotels/:hotelId/reservations` with
optional `page`, `status`, `from`, and `to` filters. The backend's shared
provider-ownership guard is configured through `AuthModule`; moderators are
restricted to their assigned hotel and administrators can inspect providers.
The room-status table also shows a reservation reference when available.
