import { expect, test } from "@playwright/test";

import { loginAsAdmin } from "./support/api";

const PAGES = [
  ["/admin", "Platform overview"],
  ["/admin/accounts", "Accounts"],
  ["/admin/providers", "Providers"],
  ["/admin/moderators/new", "Create moderator"],
  ["/admin/bookings", "Bookings"],
  ["/admin/audit-log", "Audit log"],
  ["/admin/reports", "Reports"],
  ["/account/notifications", "Notifications"],
] as const;

test("every admin page loads with its title and no horizontal page scroll", async ({ page }) => {
  await loginAsAdmin(page);
  for (const [path, heading] of PAGES) {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1, name: heading })).toBeVisible();
    await expect(page).toHaveTitle(new RegExp(`${heading === "Platform overview" ? "Administrator dashboard" : heading} \\| Wayfarer`));
    const scrolls = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
    expect(scrolls, `${path} scrolls sideways`).toBe(false);
  }
});

test("a reversed date range is caught on the bookings and audit pages (ACC-17, GEN-07)", async ({ page }) => {
  await loginAsAdmin(page);
  await page.goto("/admin/bookings");
  await page.getByLabel("Booked from").fill("2026-12-05");
  await page.getByLabel("Booked to").fill("2026-12-01");
  await page.getByRole("button", { name: "Apply filters" }).click();
  await expect(page.getByText("The end date must be on or after the start date.")).toBeVisible();

  await page.goto("/admin/audit-log?from=2026-12-05&to=2026-12-01");
  await expect(page.getByText("Check the dates")).toBeVisible();
});
