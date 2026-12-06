# HotelSearchPanel (ITN-25)

Import the named export from `@/components/hotels/hotel-search-panel`. The
default form submits a GET request to `/hotels`. Pass `initialValues` as
strings to prefill any of the public search fields, including `destination`,
`checkIn` and `checkOut` (`YYYY-MM-DD`), `guests`, and `rooms`.

On the itinerary lookup page, replace the hotel form inside the `#hotels`
section with the following component. The existing loader still uses the
selected group to derive the city and dates and calls the owner-only lookup
endpoint.

```tsx
<HotelSearchPanel
  key={`${pageFrom(raw.page)}:${query.group}:${query.guests}:${query.rooms}`}
  action={`/itineraries/${id}/lookups#hotels`}
  itinerary={{
    groups: groups.map((group, index) => ({
      value: String(index + 1),
      label: groupLabel(group, index),
    })),
    initialGroup: query.group,
  }}
  initialValues={{ guests: query.guests, rooms: query.rooms }}
  initialErrors={errors}
/>
```

The lookup page already imports `pageFrom` and `groupLabel`. The panel receives
only each option's one-based value and display label. It submits `group`,
`guests`, and `rooms`, defaulting to the first group and one room when no
initial values are supplied. Each submission starts on page 1. Keep the
existing itinerary result pagination and server-side validation. Include the
current page and submitted criteria in the component key so navigation
restores the submitted values and validation messages.

## Member 6 handoff (HTL-15)

The details route uses the public `GET /api/hotels/:id` and
`GET /api/hotels/:id/rooms/available?checkIn=&checkOut=` endpoints. The
selection is provisional until the booking API quotes and holds the rooms.
Guests can sign in through the shared `returnTo` flow, which carries the stay
and selected room IDs back to the details route for another availability check.

**Proposed frontend contract for Member 6 to confirm.** Once the booking entry
exists, pass its confirmed app-relative URL path as `bookingPath` to
`HotelRoomSelection` in `app/hotels/[id]/page.tsx`. For an authenticated
traveler with a complete selection, the component builds a booking link with
these query parameters.

| Parameter | Value |
| --- | --- |
| `hotelId` | Hotel ObjectId |
| `checkIn`, `checkOut` | UTC calendar dates, `YYYY-MM-DD` |
| `guests`, `rooms` | Total guest count and number of selected rooms |
| `roomId` | One query parameter per selected room ObjectId, repeated for multiple rooms |

`roomId` may appear as a string or a string array in Next.js `searchParams`.
The booking entry should require a traveler session, validate the IDs,
refresh availability for the selected hotel and dates, and collect adults
and child ages for each room. The real quote endpoint is
`POST /api/hotel-bookings/quote`. It accepts `{ hotelId, checkIn, checkOut,
rooms: [{ roomId, adults, childrenAges? }] }`. Use the quote to confirm the
final price. The selection page passes counts and IDs without price or
guest identity data. The booking path is unset pending Member 6’s confirmation.

Replace the contents of the `data-slot="hotel-reviews"` section with
`HotelReviews` once its props are confirmed. The page exposes the current
hotel identifier as `hotel._id` and on the slot’s `data-hotel-id`. Keep
the slot available to guests.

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

The workspace exposes `#rooms` with `data-slot="hotel-room-management"` and
`#reservations` with `data-slot="hotel-reservations"`. Each carries
`data-hotel-id` from the assignment-backed profile.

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

The POST and PATCH responses include the range's real `_id`. That ID is used
for editing during the current dashboard visit. The range PATCH currently
persists status changes but can return HTTP 200 with the original dates
when new dates were submitted. The editor shows the saved range and alerts
the moderator when the response differs from the requested change. The backend
needs to pass the parsed dates as `startDate` and `endDate` to the inventory
service before date edits can persist. The status read aggregates
each room to one status, and the per-room availability read returns a
boolean. Neither returns a range ID. There is no supported way to reload the
saved range list or delete a range.

**Proposed backend follow-up.** Add an assigned-moderator GET collection such
as `/api/hotels/:hotelId/rooms/:roomId/availability-ranges`. Verify room
ownership and return the editable `available` and `maintenance` records
with IDs, dates, and status, sorted by date. Keep booking and hold records
out of the response. Regression tests should create a range, list it through
a fresh request, update it using the returned ID, and verify the new dates
on another read. Also test an empty list, exclusion of booking and hold
records, access by a different moderator, and a room ID from another hotel.

### Member 6 moderator reservations (HTL-22)

Mount the reservations entry or the link to the confirmed reservations page
at `#reservations`. Pass `hotel._id` from the assignment-backed workspace.
The existing API is `GET /api/hotels/:hotelId/reservations`, with optional
`page`, `status`, `from`, and `to` filters. Its ownership guard currently
returns HTTP 503 for moderator requests because the reservation module does
not provide the assignment reader. Admin reads succeed. The room-status table has an optional reservation
reference for display. The reservation workflow can use its own API response
for navigation and details.
