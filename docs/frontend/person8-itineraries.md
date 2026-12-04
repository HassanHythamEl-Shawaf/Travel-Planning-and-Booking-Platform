# Person 8 (Hammad): Milestone 2 frontend, itineraries

Scope from the work split: itineraries, budgeting and public itineraries
(ITN-01, ITN-03, ITN-05, ITN-07 to ITN-10, ITN-12, ITN-14, ITN-16, ITN-18,
ITN-20, ITN-21, ITN-25, ITN-26), with GEN-02 to GEN-05 and GEN-16 on every
page. Built against the Milestone 1 itinerary API (Swagger tags
**Itineraries** and **Itinerary days, activities and budget**). No bonus rows
(ITN-27, ITN-28, BLG-13) get UI, because the work split assigns no bonuses.

## 1. Pages and rendering strategy

| Route | Page | Strategy (work split table) | Rows |
|---|---|---|---|
| `/itineraries` | My itineraries, newest update first, 10 per page | Dynamic SSR (the user's own data, read with their session) | ITN-03, GEN-05 |
| `/itineraries/new` | Create form | Dynamic SSR shell + client form | ITN-01 |
| `/itineraries/[id]` | Itinerary detail for the signed-in viewer (private ones for the owner) | Dynamic SSR ("Private itinerary detail") | ITN-03 |
| `/itineraries/[id]/edit` | Editor: details, Public/Private, delete, days | Dynamic SSR + client components ("Itinerary editor") | ITN-01, ITN-05, ITN-07 to ITN-09, ITN-20 |
| `/itineraries/public` | Public search (next PR) | Dynamic SSR | ITN-21 |
| `/itineraries/public/[id]` | Public read-only page with clone and report (next PR) | ISR / static rendering | ITN-21 |

`/itineraries` is the link the app shell already has for travellers, and
`/itineraries/public` is the link on the home page.

## 2. Decisions

| # | Decision |
|---|---|
| F1 | The backend stays the authority (GEN-13). The forms check the same rules first for quick, field-level messages (GEN-02): title 1 to 100 characters, 1 to 30 countries, a real start date, notes up to 1,000 characters, 60 days at most. A backend validation message is shown under the field it names (`fieldForMessage`, e.g. "Unknown country: XX" under Countries); anything else is shown above the form. |
| F2 | Countries and cities come from the seeded lists through `GET /api/countries` and `GET /api/cities` (paginated, 10 per page, with `search`). The pickers search as the user types (250 ms pause) instead of loading thousands of rows, and only show results while something is typed. |
| F3 | Every itinerary change returns the whole itinerary, with day numbers, dates, city groups and totals computed by the backend. The editor replaces its state with that response and never computes them itself, so the screen always matches the backend. |
| F4 | One change at a time: while one is saving, the editor's controls are disabled, so a slower response can never overwrite a newer one. A 409 (someone saved the same itinerary in between) shows "changed somewhere else" and reloads the page data. |
| F5 | Reordering uses "Up" and "Down" buttons (allowed by the work split: "move a day up or down (or drag)"). They work with a keyboard and on a phone. A new day can be added at the end or before any day. |
| F6 | Destructive actions ask first (GEN-03): delete an itinerary, delete a day, and make a public itinerary private. Making it public needs no confirmation. |
| F7 | The public page will be static (ISR). So that "Setting Private removes them immediately" (ITN-20) also holds for the cached copy, every owner change to a public itinerary (and every visibility change or delete) calls the server action `revalidatePublicItinerary(id)`, which drops that page from the cache. |
| F8 | Dates are calendar dates. They are formatted by hand (for example "Sun 20 Dec 2026"), not with `Intl`, so the server and the browser always render the same text. Money is shown as "1,250.50 EGP", one amount per currency, and the ITN-18 converted value next to it ("≈ 31.26 USD"). |
| F9 | The private detail and editor routes load with `serverApiRequest`: a 401 returns to login with the page as `returnTo`, a 403 goes to `/forbidden` and a 404 renders the not-found page (ACC-11). |

## 3. Tests

- `src/lib/itineraries/form.test.ts`, `money.test.ts`: validation rules, field mapping of backend messages, date and money formatting, the ITN-18 conversion note.
- `src/components/itineraries/itinerary-form.test.tsx`: empty form blocked with three field messages; edit sends the right body; backend message shown under its field; Make public at once, Make private and Delete only after confirming.
- `src/components/itineraries/days-editor.test.tsx`: city groups with day count and converted subtotal; move and delete send the right requests (delete only after confirming); a city is required; 60-day stop; 409 reloads.
- `e2e/itineraries.spec.ts` (Playwright, real backend, desktop and phone): create with validation, add days through the city search, move, delete a day, public and private again, delete the itinerary; another user gets the not-found page for a private itinerary.

## 4. Notes for teammates

- **Hassan (`proxy.ts`):** `/itineraries` is not in the protected list, so an expired access token is not refreshed before the page loads; `serverApiRequest` sends the user to login and back instead. Adding `/itineraries` (but not `/itineraries/public`) to the protected paths would refresh the session silently, as for `/account`.
