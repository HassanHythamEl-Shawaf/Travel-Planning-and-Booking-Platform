import { expect, test } from "@playwright/test";

import { apiAsAdmin, createUser, login, PASSWORD } from "./support/api";

test("a traveller publishes a story, likes it, comments and finds it publicly", async ({
  page,
  browser,
}) => {
  const admin = await apiAsAdmin();
  const author = await createUser(admin, "Blog Traveller");
  await admin.dispose();
  await login(page, author.email, PASSWORD);

  const title = `A Nile journey ${Date.now()}`;
  await page.goto("/blog/new");
  await page.getByLabel("Title").fill(title);
  await page
    .getByLabel("Content")
    .fill("A memorable visit to Luxor and the Nile museums.");
  await page.getByLabel("Tags").fill("luxor, nile-journey");
  await page.getByLabel("Status").selectOption("published");
  await page.getByRole("button", { name: "Save post" }).click();

  await expect(page).toHaveURL(/\/blog\/posts\/[a-f\d]{24}$/);
  await expect(page.getByRole("heading", { name: title })).toBeVisible();
  const like = page.getByRole("button", { name: "Like · 0" });
  await expect(like).toBeVisible();
  await like.click();
  await expect(page.getByRole("button", { name: "Unlike · 1" })).toBeVisible();

  await page.getByLabel("Add a comment").fill("Adding this to my next trip.");
  await page.getByRole("button", { name: "Post comment" }).click();
  await expect(page.getByText("Adding this to my next trip.")).toBeVisible();

  const guest = await browser.newPage();
  await guest.goto(`/blog?q=${encodeURIComponent(title)}`);
  await expect(guest.getByRole("link", { name: title })).toBeVisible();
  await guest.getByRole("link", { name: title }).click();
  await expect(guest.getByRole("heading", { name: title })).toBeVisible();
  await expect(guest.getByText("A memorable visit to Luxor and the Nile museums.")).toBeVisible();
  await guest.close();
});
