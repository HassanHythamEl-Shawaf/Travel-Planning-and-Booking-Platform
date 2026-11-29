# End-to-end tests (Person 2: admin, reports, notifications)

They drive the real frontend against the real backend. Run them only against a
**throwaway database**, never the shared Atlas database: every run creates users,
airlines, posts and reports.

1. Start a throwaway MongoDB (a local MongoDB or an in-memory replica set) and
   point `MONGODB_URI` in a separate backend env at it. Seed it with `npm run seed`
   so the admin exists, then start the backend (`npm run start:dev`, port 3000).
2. In `frontend/`, set the seeded admin's credentials for this shell only:
   - PowerShell: `$env:E2E_ADMIN_EMAIL="..."; $env:E2E_ADMIN_PASSWORD="..."`
   - bash: `export E2E_ADMIN_EMAIL=... E2E_ADMIN_PASSWORD=...`
   Optional: `E2E_API_URL` (default `http://localhost:3000/api`).
3. `npx playwright install chromium` (once), then `npm run test:e2e`.
   Playwright starts the frontend on port 3001 if it isn't running.

Each test creates its own uniquely named accounts, so the desktop and phone
projects can run in parallel. Credentials are never written to the repository.
