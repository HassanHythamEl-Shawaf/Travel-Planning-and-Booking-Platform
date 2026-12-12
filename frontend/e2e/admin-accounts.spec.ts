import { expect, request, test } from "@playwright/test";

import { API, PASSWORD, apiAsAdmin, createUser, login, loginAsAdmin } from "./support/api";

test("suspend blocks login, reactivate restores it, and the user is notified twice (ACC-16, GEN-01)", async ({ page, browser }) => {
  const admin = await apiAsAdmin();
  const user = await createUser(admin, "Suspend Me");

  await loginAsAdmin(page);
  await page.goto(`/admin/accounts?search=${encodeURIComponent(user.email)}`);
  await page.getByRole("button", { name: "Suspend Suspend Me" }).click();
  await page.getByLabel(/Reason/).fill("E2E check");
  await page.getByRole("dialog").getByRole("button", { name: "Suspend" }).click();
  await expect(page.getByText("Suspend Me is suspended.")).toBeVisible();

  const blocked = await (await request.newContext()).post(`${API}/auth/login`, { data: { email: user.email, password: PASSWORD } });
  expect(blocked.status()).toBe(403);

  await page.getByRole("button", { name: "Reactivate Suspend Me" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Reactivate" }).click();
  await expect(page.getByRole("button", { name: "Suspend Suspend Me" })).toBeVisible();

  const userPage = await browser.newPage();
  await login(userPage, user.email, PASSWORD);
  await expect(userPage.getByRole("button", { name: "Notifications, 2 unread" })).toBeVisible();
  await userPage.goto("/account/notifications");
  await expect(userPage.getByText(/suspended by an administrator/)).toBeVisible();
  await userPage.getByRole("button", { name: "Mark all as read" }).click();
  await expect(userPage.getByText("Everything is read.")).toBeVisible();
});

test("an admin password reset forces a password change (ACC-07a)", async ({ page, browser }) => {
  const admin = await apiAsAdmin();
  const user = await createUser(admin, "Reset Me");
  const temporary = `Tmp${Date.now()}`;

  await loginAsAdmin(page);
  await page.goto(`/admin/accounts?search=${encodeURIComponent(user.email)}`);
  await page.getByRole("button", { name: "Reset password for Reset Me" }).click();
  await page.getByLabel("Temporary password").fill(temporary);
  await page.getByRole("dialog").getByRole("button", { name: "Reset password" }).click();
  await expect(page.getByText(/must choose a new one at next login/)).toBeVisible();

  const userPage = await browser.newPage();
  await login(userPage, user.email, temporary);
  await expect(userPage).toHaveURL(/\/account\/change-password/);
});

test("admin rows offer no actions and an unknown search shows the empty state (ACC-14)", async ({ page }) => {
  await loginAsAdmin(page);
  await page.goto("/admin/accounts?role=admin");
  await expect(page.getByText("No actions").first()).toBeVisible();
  await page.goto("/admin/accounts?search=no-such-account-zz");
  await expect(page.getByText("No accounts match these filters")).toBeVisible();
});
