# Person 2 (Wael): Milestone 2 frontend plan

Scope: admin dashboard, reports and notifications (ACC-07a, ACC-13 to ACC-17, GEN-01, GEN-02 to GEN-05, GEN-07, GEN-09, GEN-10, GEN-16).
Checked against `develop` at the merge of PR #70 and the official requirements sheet (rows read on 2026-11-29).

## 1. What the requirements sheet says that the backend does not do yet

| Row | Sheet says | Backend today | Proposed fix (my code) |
|---|---|---|---|
| GEN-09 | report "at most once per item" | unique only while the report is `open`; a user can report again after it is resolved | `fix/GEN-09-report-once-per-item`: make the index unique on `{ reporterId, targetType, targetId }` without the open-only filter, update the spec, unit and e2e tests |
| ACC-17 | list shows "reference, user, **provider, dates**, amount, status" | rows have `providerId` and `createdAt` only, no provider name and no travel date | `fix/ACC-17-admin-bookings-provider-and-dates`: add `providerName` (lookup on airlines/hotels) and `travelDate` (`departureAt` / `checkInDate`) to each row |
| ACC-15 | admin deactivates and reactivates a hotel or airline | no way for the admin to **list** providers; `GET /hotels/:id` returns 404 for a deactivated hotel, so the admin cannot even read it back to reactivate it | `fix/ACC-15-admin-provider-list`: `GET /admin/providers?type&search&page` (both active and inactive, via the existing `ProviderDirectory`) |

The accounts list also lacks the moderator's provider name. The new provider list covers that (the moderator row links to its provider), so no change to `GET /admin/accounts`.

These are three small backend PRs. I would do them first, because the bookings page, providers page and ReportDialog depend on them.

## 2. Route tree

```
src/app/(workspace)/
  admin/
    page.tsx                  Admin home: counts and shortcuts (open reports, accounts, bookings)
    loading.tsx               shared loading state for every admin page
    error.tsx                 'use client', shared error state with retry
    accounts/page.tsx         ACC-14, ACC-16, ACC-07a
    providers/page.tsx        ACC-15 (list, deactivate, reactivate)
    moderators/new/page.tsx   ACC-13, FLT-01, HTL-01 (create provider + moderator)
    bookings/page.tsx         ACC-17
    audit-log/page.tsx        GEN-07
    reports/page.tsx          GEN-10 queue + "moderate content by id" panel
  account/
    notifications/page.tsx    GEN-01, every role (already protected by proxy.ts)

src/components/
  reports/report-dialog.tsx         GEN-09, used by Persons 6, 7, 8
  notifications/notification-bell.tsx
  notifications/notification-list.tsx   shared by the bell dropdown and the page
  admin/                            client islands: filter forms and row actions
src/lib/
  admin/types.ts                    response types copied from the backend DTOs
  admin/format.ts                   audit action labels, details formatting, dates, "—" for nulls
  admin/query.ts                    builds the URL query from a filter form (page resets to 1)
```

## 3. Pages

All admin pages: **Dynamic SSR** (PD §9). They read cookies and awaited `searchParams`, the data changes every minute and is private, so caching or static rendering would be wrong. Data is fetched in the Server Component with `serverApiRequest`, which forwards the cookie and handles 401/403/404. Only the parts that need state or clicks are Client Components.

| Page | Server part | Client part (why) | Endpoints | States |
|---|---|---|---|---|
| Admin home | 3 small counts | none | `GET /admin/reports?status=open`, `/admin/accounts`, `/admin/bookings` (page 1, read `total`) | loading, error |
| Accounts | table, pagination links | filter form (inputs, URL update), row actions (dialogs, `apiRequest`, toast, `router.refresh()`) | `GET /admin/accounts`, `PATCH .../suspend`, `.../reactivate`, `POST /admin/users/:id/reset-password` | loading, error, empty ("No accounts match"), confirm, success toast, 409 message; no actions on admin rows |
| Providers | table | filter form, deactivate/reactivate with confirm text "Existing Confirmed bookings stay valid" | new `GET /admin/providers`, `PATCH /admin/providers/:type/:id/deactivate|reactivate` | toast shows `notifiedUsers`; 409 |
| Create moderator | page shell | stepper form: 1) choose existing provider or create one with `AirlineProfileForm` / `HotelProfileForm`, 2) moderator name, email, temporary password | `POST /airlines`, `POST /hotels`, `POST /admin/moderators` | field errors, 404/409 messages; if step 2 fails the created provider stays selected, so a retry never creates a second provider |
| Bookings | table with `StatusBadge`, "—" for nulls | filter form (type, status, booked from/to, check from ≤ to, still show backend 400) | `GET /admin/bookings` | empty, error |
| Audit log | table, readable labels, `details` as label/value list | filter form (action, target type, dates) | `GET /admin/audit-logs` | empty, error |
| Reports | queue (snapshot, author, reporter, reason, details, `openReportsOnTarget`, resolved by/at) | filter form (status default open, all, type, reason); row actions dismiss / hide / delete with optional note; "moderate content by id" panel (type + id → hide, unhide, delete) | `GET /admin/reports`, `PATCH /admin/reports/:id`, `PATCH /admin/content/:type/:id/hide|unhide`, `DELETE /admin/content/:type/:id?note=` | delete dialog says it is permanent; 409 "already resolved" refreshes the row |
| Notifications | list, pagination, unread-only toggle as a link | mark one / mark all buttons | `GET /notifications?unreadOnly&page`, `PATCH /notifications/:id/read`, `PATCH /notifications/read-all` | empty, error; metadata title |

Pagination: the UI-kit `Pagination` takes `onPageChange`, so on SSR pages a tiny client wrapper pushes `?page=n`. Filters live in the URL (T6: "search params don't create new routes"), so a filtered page can be bookmarked, refreshed and shared, and the server renders it.

## 4. Shared components

**ReportDialog** (client): props `{ targetType: "post" | "comment" | "review" | "itinerary"; targetId: string; isLoggedIn: boolean; trigger?: ReactNode }`.
- Guest: the button links to `/login?returnTo=<current path>` (trap 2), no API call.
- Reason as `SelectField`; details `TextAreaField` with a 0/500 counter, required when reason is `other`; busy state; Escape closes; works at 375 px.
- 201 → success toast. 409 → "You have already reported this content". 403 → "You cannot report your own content". 404 → "This content is no longer available".
- Owners hide the button on their own content, so 403 should not happen in normal use (trap 1).

**NotificationBell** (client): in the AppShell slot.
- Badge hidden at 0, shows `9+` above 9, `aria-label="Notifications, 3 unread"`.
- Refreshes on pathname change and every **30 s**, with one `setInterval` cleared on unmount; pauses while the tab is hidden.
- Dropdown: loading, empty, error (the header never crashes, it shows a quiet "Couldn't load"); mark one, mark all; "See all" → `/account/notifications`.
- Fields per item: message, relative time, unread dot.

## 5. Known traps and how I handle them

| # | Trap | Handling |
|---|---|---|
| 1 | `apiRequest` redirects to `/forbidden` on every 403 | UI avoids the 403 cases (no Report button on own content, no actions on admin rows). Proposal for Hassan: an opt-out flag, `apiRequest(path, { ...init, redirectOnForbidden: false })`, about 4 lines in `client.ts`. Needed for ReportDialog, because ownership is decided by the backend. |
| 2 | Guest report gets 401 → "session expired" | ReportDialog takes `isLoggedIn` and sends guests to login itself |
| 3 | `errors.ts` misses my field names | show `error.message` next to the form; propose adding `temporaryPassword`, `providerId`, `details`, `note` to `FIELD_NAMES` |
| 4 | DELETE content takes `note` as a query param | build it with `URLSearchParams` |
| 5 | `/notifications` not covered by `proxy.ts` | use `/account/notifications`, already covered |
| 6 | Page size fixed | never send `limit` |
| 7 | No provider name or active state | `GET /airlines/:id` returns `isActive`; `GET /hotels/:id` 404s for inactive hotels, so the new admin provider list (§1) is needed |

## 6. Contracts to post to the team

- **ReportDialog (2 with 6, 7, 8):** `import { ReportDialog } from "@/components/reports/report-dialog"`, props as in §4. Pass `isLoggedIn` from `getCurrentUser`/session; don't render it on the viewer's own content.
- **NotificationBell (1, 2):** replace the `data-slot="notification-bell"` div in `app-shell.tsx` with `<NotificationBell />` (one import, one line). Interval 30 s plus on navigation. Shows message, time and read state.
- **HotelProfileForm (2, 5):** same shape as `AirlineProfileForm`: `{ hotel?: Hotel; onSaved?: (hotel: Hotel) => void }`, POST `/hotels` when `hotel` is absent, PATCH otherwise. Until it exists, the create page offers airline only and lists existing hotels (created by Seif or through Swagger).
- **Admin menu (1):** Overview, Accounts, Providers, Create moderator, Bookings, Reports, Audit log, Notifications, Profile in `navigationFor("admin")`.
- **API client (1):** the `redirectOnForbidden` opt-out from §5.

## 7. Slices: one branch, one small PR each

Branch names say what changes, `feature/<REQ-ID>-<what>` or `fix/<REQ-ID>-<what>`, from fresh `develop`.

| # | Branch | What |
|---|---|---|
| 0 | none | Test accounts and demo data: Swagger steps you run yourself |
| 1 | `fix/GEN-09-report-once-per-item` | backend, §1 |
| 2 | `fix/ACC-17-admin-bookings-provider-and-dates` | backend, §1 |
| 3 | `fix/ACC-15-admin-provider-list` | backend, §1 |
| 4 | `chore/frontend-test-setup` | Vitest + Testing Library + Playwright config only |
| 5 | `feature/GEN-09-report-dialog` | ReportDialog + tests |
| 6 | `feature/GEN-01-notification-bell` | bell + AppShell line (with Hassan's OK) |
| 7 | `feature/ACC-14-admin-accounts-list` | admin home, accounts list, filters, suspend/reactivate, loading/error |
| 8 | `feature/ACC-07a-admin-password-reset` | reset action on the accounts list |
| 9 | `feature/ACC-13-create-moderator` | create provider + moderator page |
| 10 | `feature/ACC-15-provider-status` | providers page, deactivate/reactivate |
| 11 | `feature/ACC-17-admin-bookings-list` | bookings list |
| 12 | `feature/GEN-07-audit-log-viewer` | audit log |
| 13 | `feature/GEN-10-reports-queue` | queue + dismiss/hide/delete |
| 14 | `feature/GEN-10-direct-content-moderation` | hide/unhide/delete by id panel |
| 15 | `feature/GEN-01-notifications-page` | full notifications page |
| 16 | `feature/ACC-14-admin-menu-links` | AppShell admin links (Hassan's file, with his OK) |

### Commit and PR rules

- Conventional Commits with the requirement ID, body says what changed and how: e.g.
  `feat(reports): add ReportDialog with reason and details validation (GEN-09)` then a body like "Client component. Details required for 'other', counter to 500. Guests link to login with returnTo instead of calling the API."
- No AI attribution anywhere: no `Co-Authored-By`, no session links, no "generated with" lines, in commits, PR text or code comments.
- PR body, kept short:
  ```
  ## Context
  ## Problem
  ## What this PR does
  ## Edge cases tested
  ## How to test (commands + result)
  ## Screenshots (desktop, phone)
  ## Contracts / depends on
  ```
- I push the branch and give you the title and body; you open the PR into `develop`.

## 8. Testing

- Every slice: `npm run lint` and `npm run build` in `frontend/`, strict TypeScript, no `any`.
- Unit/component (asks for your OK first): `vitest@5.1.2`, `@testing-library/react@16.3.3`, `@testing-library/user-event@14.6.13`, `@testing-library/jest-dom@8.0.0`, `jsdom@31.0.1`, `@vitejs/plugin-react@6.3.0`. Covers ReportDialog validation and error messages, bell formatting and single timer, query builders, audit label/details helpers.
- End to end: `@playwright/test@1.63.0` against the real backend on an in-memory MongoDB replica set (script outside git, then `npm run seed`), never Atlas. Credentials only from `E2E_*` env vars. Every role and the flows listed in the brief, at 1280 px and 375 px, `--trace off`.
- Backend fixes: `npm test`, `npm run test:e2e -- admin`, `npm run test:e2e -- reports`.

## 9. Decisions (answered 2026-11-29)

- Backend gaps: each verified, then fixed in its own PR (`fix/GEN-09-report-once-per-item`, `fix/ACC-17-admin-bookings-provider-and-dates`, `fix/ACC-15-admin-provider-list`).
- Reports follow the sheet: one report per user per item, even after resolution.
- Test runners in their own PR (`chore/frontend-test-setup`): Vitest **4.1.12** (Vitest 5 needs `@types/node` 22, the frontend pins 20), Testing Library, Playwright 1.63.0.
- Create-moderator page: airline first; hotels through "existing hotel" until HotelProfileForm lands.
- Wireframes in Figma: https://www.figma.com/design/uXIpWsJts7Fhv2tVrNj2fL (desktop 1280 and phone 375 for every page, dialogs, bell, states, prototype flow).

## 10. Questions (original)

1. **Backend gaps (§1):** do the three fix PRs first? *Recommended: yes.*
2. **Re-report after resolution:** follow the sheet ("at most once per item")? *Recommended: yes, the sheet is the authority.*
3. **Notifications path:** `/account/notifications`? *Recommended: yes.*
4. **Hassan's files:** OK to send him the `redirectOnForbidden` opt-out, the bell line and the admin menu links as proposals? *Recommended: yes, one message with all three diffs.*
5. **HotelProfileForm missing:** ship the create page airline-first and add hotel when Seif merges? *Recommended: yes.*
6. **Test runners:** add Vitest + Testing Library and Playwright with the versions in §8? *Recommended: yes, in their own small PR.*
7. **Wireframes:** Figma is connected. Make them in Figma, or ASCII in `docs/frontend/person2-wireframes.md`? *Recommended: ASCII in the repo, so they are reviewed with the code.*
