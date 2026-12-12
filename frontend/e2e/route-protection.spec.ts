import { expect, test } from "@playwright/test";

// Needs no backend: proxy.ts redirects before any API call when there is no session cookie.
test("a guest opening /admin is sent to login with returnTo", async ({ page }) => {
  await page.goto("/admin/accounts?page=2");
  await expect(page).toHaveURL(
    `/login?returnTo=${encodeURIComponent("/admin/accounts?page=2")}`,
  );
});
