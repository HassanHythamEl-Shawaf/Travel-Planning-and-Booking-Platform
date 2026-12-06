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
