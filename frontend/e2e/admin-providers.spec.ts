import { expect, test } from "@playwright/test";

import { API, airlineCode, apiAsAdmin, loginAsAdmin, unique } from "./support/api";

test("create a moderator with a new airline; the moderator must change the password (ACC-13)", async ({ page, browser }) => {
  const id = unique();
  const airline = `E2E Air ${id}`;
  const code = airlineCode();
  const email = `mod.${id}@e2e.test`;
  const temporary = `Tmp${Date.now()}`;

  await loginAsAdmin(page);
  await page.goto("/admin/moderators/new");
  await page.getByRole("button", { name: "+ Create a new airline" }).click();
  await page.getByLabel("Airline name").fill(airline);
  await page.getByLabel("Airline code").fill(code);
  await page.getByRole("button", { name: "Create airline" }).click();
  await expect(page.getByText(`Linked to ${airline} (airline).`)).toBeVisible();

  await page.getByLabel("Full name").fill("E2E Moderator");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Temporary password").fill(temporary);
  await page.getByRole("button", { name: "Create moderator" }).click();
  await expect(page).toHaveURL(/role=moderator/);

  const moderator = await browser.newPage();
  await moderator.goto("/login");
  await moderator.getByLabel("Email address").fill(email);
  await moderator.getByLabel("Password", { exact: true }).fill(temporary);
  await moderator.getByRole("button", { name: "Log in" }).click();
  await expect(moderator).toHaveURL(/\/account\/change-password/);
});

test("deactivating an airline is separate from its moderator and is reversible (ACC-15)", async ({ page }) => {
  const admin = await apiAsAdmin();
  const id = unique();
  const name = `Toggle Air ${id}`;
  const code = airlineCode();
  const created = await admin.post(`${API}/airlines`, { data: { name, code } });
  expect(created.status()).toBe(201);

  await loginAsAdmin(page);
  await page.goto(`/admin/providers?type=airline&search=${encodeURIComponent(name)}`);
  await page.getByRole("button", { name: `Deactivate ${name}` }).click();
  await expect(page.getByRole("dialog")).toContainText("Existing Confirmed bookings stay valid.");
  await page.getByRole("dialog").getByRole("button", { name: "Deactivate" }).click();
  await expect(page.getByText(new RegExp(`${name} is deactivated\\.`))).toBeVisible();
  await page.getByRole("button", { name: `Reactivate ${name}` }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Reactivate" }).click();
  await expect(page.getByRole("button", { name: `Deactivate ${name}` })).toBeVisible();
});
