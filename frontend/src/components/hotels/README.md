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
