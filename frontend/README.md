# Frontend

The app is built with Next.js App Router, React and TypeScript. It uses the
Milestone 1 NestJS API as its source of truth.

## Local setup

1. Copy the repository-root `.env.example` to `frontend/.env.local` and set
   `NEXT_PUBLIC_API_URL` to the backend API base URL. The default local backend is
   `http://localhost:3000/api`.
2. Set `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY` when implementing Stripe Elements.
   Only a publishable key belongs in this frontend environment. Never put a
   Stripe secret key or backend credentials here.
3. Install and start the app:

   ```text
   npm ci
   npm run dev
   ```

   The frontend runs at <http://localhost:3001>; the backend CORS default
   allows this origin with credentials.

## Shared contracts

- `apiRequest<T>(path, init?)` is the browser API client. It uses the configured
  API base URL, sends cookies with requests, normalizes backend error messages,
  maps validation messages to form field names, and refreshes an expired access
  token once before retrying.
- `serverApiRequest<T>(path, init?)` is for Server Components. It forwards the
  incoming session cookie and disables response caching for user-specific data.
  API `401` responses return to login with the requested path, `403` responses
  route to `/forbidden`, and `404` responses render the app's not-found page.
- The current user comes from `GET /auth/me`; credentials and tokens are never
  written to localStorage or sessionStorage. The `proxy.ts` route guard checks
  sessions, refreshes expired access cookies, enforces role landing pages and
  sends users with temporary passwords to `/account/change-password`. It
  forwards the requested path to server components so an expired session can
  return to the page the user originally requested after login.
- `AppShell` owns the authenticated header and role navigation. Its
  `data-slot="notification-bell"` element is the integration point for the
  notification component.
- Shared UI components are in `src/components/ui/`: `Button`, `TextField`,
  `SelectField`, `TextAreaField`, `DataTable`, `ConfirmDialog`, toast helpers,
  loading/error/empty states, `Pagination`, `StatusBadge`, and `ImageUploader`.
  Paginated API consumers use the exported `PAGE_SIZE` value of 10.
- `ImageUploader` accepts existing images, `maxImages`, and upload/remove
  callbacks. The owner page supplies the backend endpoint; the component
  enforces the user-facing JPG/PNG and 5 MB checks, confirms before removing
  an image, and leaves final validation to the backend.
- Color, spacing, and typography tokens plus responsive rules are in
  `src/app/globals.css`.

## Flight selection for the passenger form (FLT-12, FLT-17, FLT-19)

The public details page at `/flights/[id]` links to the implemented passenger
form at `/flights/book` with
`outboundId`, `outboundCabin`, `adults`, `children`, and `infants`. A round trip
also includes `returnId` and `returnCabin`. Cabin values are API categories
(for example, `Premium Economy`). On a round trip the traveler chooses an
outbound cabin before choosing a return cabin.

The entry page reloads both flights and checks the selected cabins. Its
`segments[0]` matches the booking DTO's `outbound` and the optional
`segments[1]` matches `returnFlight`, each shaped as `{ flightId, cabinCategory }`.
Use the three counts to initialize the passenger fields. The backend verifies
availability and pricing again when the traveler proceeds to payment.

## Airline moderator bookings (FLT-29)

The airline dashboard at `/moderator` links to its implemented
`/moderator/flights/[flightId]/bookings` route from each flight card. The route
loads bookings and cabin availability for that flight, and offers passenger
CSV export.

The API endpoints are `GET /api/flights/:id/bookings` and
`GET /api/flights/:id/passengers/export`; the backend enforces assigned-airline
ownership. The page has a return link to the flight list.

## Flight booking pages (Person 4: FLT-19 to FLT-29)

All booking pages are Dynamic SSR (user-specific data, read fresh from the
API on every request); the interactive parts are client components. The
backend stays the authority for every rule shown here.

| Route | What it does | Requirements |
|---|---|---|
| `/flights/book` | Below Yahia's selection review: passengers, extra bags, summary, "Proceed to payment". Guests get a login link that returns to the same selection. | FLT-19, FLT-21, FLT-22, ACC-10 |
| `/dashboard/flight-bookings` | My bookings: Upcoming / Past / Cancelled tabs with counts, 10 per page. | FLT-25 |
| `/dashboard/flight-bookings/[id]` | Details, "Continue to payment" while the hold runs, e-ticket, cancellation. | FLT-25, FLT-26 |
| `/dashboard/flight-bookings/[id]/confirmation` | Where checkout lands after paying: reference and e-ticket; waits for the webhook if needed. | FLT-23 |
| `/moderator/flights/[flightId]/bookings` | Airline moderator: bookings, seats remaining per cabin, passenger list and CSV export. | FLT-29 |

Code lives in `src/components/flight-bookings/` and `src/lib/flight-bookings/`.

### Hand-offs with checkout and payments (Person 7)

Route helpers are in `src/lib/flight-bookings/routes.ts`:

- "Proceed to payment" holds the seats (`POST /api/flight-bookings/hold`) and
  sends the user to `checkoutHref(id)` = `/checkout/flight/[bookingId]`. The
  hold returns the booking with `id`, `status` (`Pending Payment`) and
  `holdExpiresAt`.
- After the payment is confirmed, checkout sends the user to
  `confirmationHref(id)` = `/dashboard/flight-bookings/[id]/confirmation`. If
  the webhook has not confirmed yet, that page checks every 3 seconds for up
  to a minute.
- Booking details mark where the shared components mount:
  `data-slot="payment-status"` and `data-slot="refund-status"`, each with
  `data-booking-type="flight"` and `data-booking-id`.
- Cancellation goes through `CancelBookingSlot`
  (`src/components/flight-bookings/cancel-booking-slot.tsx`), which mounts the
  shared `CancelBookingDialog`. It previews the refund and sends the amount
  shown with `POST /api/flight-bookings/:id/cancel`.
- Prices use the shared platform currency formatter.

### Tests

Unit and component tests: `npm test`. Playwright creates isolated test users
and providers for its journeys. `e2e/flight-booking.spec.ts` covers flight
booking through checkout and the airline dashboard;
`e2e/hotels.spec.ts` covers hotel booking through checkout and assigned-hotel
reservations; `e2e/blog.spec.ts` covers publishing, likes, comments and public
search. The suite also covers admin, role protection and itineraries. Set
`PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH` to use an installed Chrome when the
Playwright-managed browser download is unavailable. Checkout component tests
mock Stripe to verify payment success and decline handling; a real
card-entry/payment-confirmation journey still requires a Stripe test integration.

## Other integrated Milestone 2 routes

- Hotels: public search and details, room selection, multi-room booking,
  checkout confirmation, reservation list/details/cancellation/reviews, and
  hotel moderator profile, policy, inventory, availability and reservations.
- Itineraries: private editing and budgeting, public search/view/clone, and
  flight/hotel lookups from itinerary context.
- Blog and community: post search, author/tag pages, drafts, publishing,
  comments, likes and images.
- Published post details and public author pages use on-demand ISR with
  60-second revalidation and SEO metadata. Their public data is cached without
  session cookies; post actions load the signed-in user's like and ownership
  state in the browser.
- Administration: accounts, moderator creation, providers, bookings, reports,
  moderation and audit logs.

All authenticated pages use server-side session forwarding and route guards;
the backend remains authoritative for ownership, roles and validation.

## Checks

Run `npm run lint` and `npm run build` from `frontend/`.
