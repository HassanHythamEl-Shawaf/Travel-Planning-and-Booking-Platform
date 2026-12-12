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
| `/itineraries/[id]/edit` | Editor: details, Public/Private, delete, days, activities and images, budget entries, transport, budget summary | Dynamic SSR + client components ("Itinerary editor") | ITN-01, ITN-05, ITN-07 to ITN-10, ITN-12, ITN-14, ITN-16, ITN-18, ITN-20 |
| `/itineraries/[id]/lookups` | Hotels for a city group, flights to day 1's city | Dynamic SSR (owner only) + the shared FlightSearchPanel | ITN-25, ITN-26 |
| `/itineraries/public` | Public search: keyword, country, city, days from/to, 10 per page | Dynamic SSR | ITN-21, GEN-05 |
| `/itineraries/public/[id]` | Public read-only page with author, days, activities and budget; clone and report | ISR / static rendering (`revalidate = 60`), SEO metadata | ITN-20, ITN-21, GEN-09 |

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
| F7 | The public page is static (ISR). So that "Setting Private removes them immediately" (ITN-20) also holds for the cached copy, every owner change to a public itinerary (and every visibility change or delete) calls the server action `revalidatePublicItinerary(id)`, which drops that page from the cache. |
| F8 | Dates are calendar dates. They are formatted by hand (for example "Sun 20 Dec 2026"), not with `Intl`, so the server and the browser always render the same text. Money is shown as "1,250.50 EGP", one amount per currency, and the ITN-18 converted value next to it ("≈ 31.26 USD"). |
| F9 | The private detail and editor routes load with `serverApiRequest`: a 401 returns to login with the page as `returnTo`, a 403 goes to `/forbidden` and a 404 renders the not-found page (ACC-11). |
| F10 | The editor's parts (days, activities, images, budget entries, transport, budget summary) share one client state (`ItineraryEditorProvider`), so a change anywhere updates every total, subtotal and converted amount at once, using the itinerary the backend returns. |
| F11 | Activities (ITN-10): name required (max 100), optional description (max 1,000), time (`HH:mm`) and cost. Cost and currency go together; clearing the cost clears both. Each activity has the shared ImageUploader (ITN-12, max 5, JPG or PNG up to 5 MB, removal confirmed by the uploader). |
| F12 | Amounts (ITN-14, ITN-16): 0 or more, at most 2 decimals, up to 100,000,000, as the backend allows. The currency is a list of the supported currencies (`GET /api/currencies`, read once per visit), with the display currency first. Notes are up to 200 characters. Deleting an activity, budget entry or transport cost asks first (GEN-03). |
| F13 | The budget summary (ITN-14, ITN-18) shows each total in its own currencies, then "≈" the converted amount in the user's preferred currency (or USD), with "Converted to … at the exchange rates of <date>". If cached rates were used it says so; if no rates are available it says the amounts are shown in their own currencies only. The backend's `GET /api/itineraries/:id` already includes the conversion, so no second request is needed. |
| F14 | The public page is cached (ISR) and read as a guest, without cookies, so it can be shared and served fast. Nothing is prerendered at build time (`generateStaticParams` returns `[]`), so `next build` never needs the backend. It refreshes in the background at most once a minute. An owner's change made in the editor, a visibility change or a delete drops it at once (F7). Changes made elsewhere (an admin hiding it, the owner's account being deactivated, or a direct API call) reach the cached page within a minute; search is Dynamic SSR, so search drops it at once in every case. |
| F15 | Because the public page is the same for everyone, its budget is converted to USD (the default for guests), with the rate date. A signed-in owner sees their preferred currency on `/itineraries/[id]`. |
| F16 | Who is looking is found out in the browser with `GET /auth/me` (an auth endpoint, so a guest gets a plain 401 and no redirect). Guests see "Log in to clone" and the report button, both returning to the page after login (ACC-10). Travellers can clone and report (ReportDialog, `targetType: "itinerary"`). The author sees "Edit it" instead, because reporting your own content answers 403. Admins and moderators see neither button, because clone and report are for user accounts and a 403 would send them to `/forbidden`. |
| F17 | Clone opens the new private copy in the editor. Its detail page shows "Based on an itinerary by <author>" (the credit kept by the backend). Search filters are a GET form (`next/form`), so every search has its own URL and the back button works; min and max days are 0 to 60, with the max not below the min. |
| F18 | Lookups (ITN-25, ITN-26). Hotels: pick a city group, guests (1 to 50) and rooms (1 to 20, default 1, not more than guests). The page calls the Milestone 1 endpoint `GET /api/itineraries/:id/hotels`, which reuses the hotel search (HTL-11) with the group's dates (check-out = the day after its last day) and shows the stay, then each hotel's price from, free rooms and rating. Prices are in the platform currency (PAY-04). Person 5's `HotelSearchPanel` did not exist on any branch on 2026-12-04, so the results are listed on this page; when Seif merges the panel it can replace the list without changing the endpoint. Flights: Person 3's `FlightSearchPanel` (merged), prefilled with an airport of day 1's city and the itinerary's first and last dates; results open in the flight search, which leads to booking. When the city has several airports, a link per airport is shown ("to any airport in the city"). |

## 3. Tests

- `src/lib/itineraries/form.test.ts`, `money.test.ts`: validation rules, field mapping of backend messages, date and money formatting, the ITN-18 conversion note.
- `src/components/itineraries/itinerary-form.test.tsx`: empty form blocked with three field messages; edit sends the right body; backend message shown under its field; Make public at once, Make private and Delete only after confirming.
- `src/components/itineraries/days-editor.test.tsx`: city groups with day count and converted subtotal; move and delete send the right requests (delete only after confirming); a city is required; 60-day stop; 409 reloads.
- `src/lib/itineraries/entries.test.ts`: amounts (0 or more, 2 decimals, maximum), activity rules (cost with currency, time format, lengths), entry rules.
- `src/components/itineraries/entries-editors.test.tsx`: add an activity with a cost (blocked without a name or a currency), delete only after confirming, image upload sent as multipart; add a budget entry (negative amount blocked); transport needs both cities and an amount; budget summary with the rate date, and the "rates unavailable" message.
- `src/lib/itineraries/search.test.ts`: filters read from the URL, day and country checks, the API query.
- `src/components/itineraries/public-itineraries.test.tsx`: guests get "Log in to clone" with `returnTo`; travellers clone (opens the copy) and report; the author gets "Edit it" and no report; admins get no buttons; the search form blocks max < min and sends country and city.
- `src/lib/itineraries/lookups.test.ts`: hotel query rules (group, guests, rooms not over guests), group labels, flight prefill and links.
- `e2e/itineraries.spec.ts` (Playwright, real backend, desktop and phone): create with validation, add days through the city search, move, delete a day, public and private again, delete the itinerary; another user gets the not-found page for a private itinerary; an activity with a cost and an image, a budget entry and a transport cost add up in the budget summary with the conversion note; a guest finds a public itinerary by keyword and reads it, another traveller reports and clones it (private copy with credit), and after the author makes it private it is gone from search and from its public page at once; the lookups page checks rooms against guests, shows the stay dates and prefills the flight search (London: LHR, 1 Sep 2027); every itinerary page fits the screen without sideways scrolling.

## 4. Notes for teammates

- **Hassan:** see the walkthrough findings W1 to W5 below (W5 is the `proxy.ts` note).
- **Seif:** the itinerary hotel lookup lists results itself because `HotelSearchPanel` doesn't exist yet (F18); once it is merged it can be embedded on `/itineraries/[id]/lookups`.
- **Wael:** the admin moderation e2e test expects only its own open reports in the queue; any other test that sends a report makes it fail. The itinerary e2e only opens and closes the report dialog for that reason.

## 5. Cross-check walkthrough: guest, registration, login, profile (Person 8's role)

Walked on 2026-12-04 against a local backend on a throwaway in-memory database, at desktop width, with a script that records what each step shows.

**Works as the sheet says:**
- **ACC-01:** inline errors for an empty form, an invalid email, a weak password and missing consent; a duplicate email is refused.
- **ACC-04:** the generic "Invalid email or password." message; a traveller lands on `/dashboard`.
- **ACC-04 (suspended):** a suspended account gets "Your account is suspended".
- **ACC-10:** a guest opening `/account/profile?tab=x` is sent to login and comes back to that exact URL.
- **ACC-08:** a wrong current password and a weak new password are refused; a valid change signs the user out to log in again.
- **ACC-09:** name, phone and preferred currency (the seeded list) are saved.
- **ACC-12:** deactivation is confirmed first, signs the user out, and the account can't log in again.
- **ACC-19:** nothing is stored in `localStorage` or `sessionStorage`.

**Problems found (owner: Hassan, Person 1):**

| # | Row | Steps | What happens | Expected |
|---|---|---|---|---|
| W1 | ACC-05 | Log in 5 times with a wrong password | The 5th and 6th attempts show "Please check your information and try again." The API answers 429 with the body `"Too many failed login attempts. Your account is locked for 15 minutes."`, a plain JSON string, and `apiErrorFromResponse` only reads a `message` property. | The lockout message is shown. Either read a string body in `src/lib/api/errors.ts`, or have the backend answer `{ message }`. |
| W2 | ACC-09 | Profile: phone `abc`, Save | Saved without an error (`PATCH /api/users/me` accepts it; the form only checks the length). | "Saving only if all fields pass validation": a phone format check in the DTO and the form. |
| W3 | ACC-08 | Open `/account/change-password` without being forced to | The page says "Your account needs a new password before you can continue." | Text for a voluntary change (that wording fits only the forced change, ACC-07a/ACC-13). |
| W4 | ACC-01 | Register with an email that already exists | "Email is already registered" is shown twice (under the field and above the form). | Once. |
| W5 | ACC-06 | `proxy.ts` | `/itineraries` (and other non-`/account` user pages) are not in the protected list, so an expired access token is not refreshed silently; the page sends the user to login and back instead. | Same silent refresh as `/account` (keep `/itineraries/public` public). |

Not walked here: the 30-minute inactivity expiry (needs a real 30-minute wait) and the logout button (it is in the app shell; the scripted walk was signed out at that point).
