import { expect, test } from "@playwright/test";

import { PASSWORD, apiAsAdmin, createUser, login } from "./support/api";

// Route protection is a convenience; the backend guards are tested in the backend e2e suite.
test("a user is sent away from /admin to their own home", async ({ page }) => {
  const admin = await apiAsAdmin();
  const user = await createUser(admin, "Role User");
  await login(page, user.email, PASSWORD);
  await page.goto("/admin/accounts");
  await expect(page).toHaveURL(/\/dashboard$/);
});

test("the API itself refuses admin data to a user", async ({ playwright }) => {
  const admin = await apiAsAdmin();
  const user = await createUser(admin, "Api User");
  const context = await playwright.request.newContext();
  await context.post(`${process.env.E2E_API_URL ?? "http://localhost:3000/api"}/auth/login`, {
    data: { email: user.email, password: PASSWORD },
  });
  const response = await context.get(`${process.env.E2E_API_URL ?? "http://localhost:3000/api"}/admin/accounts`);
  expect(response.status()).toBe(403);
});
