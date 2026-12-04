import { expect, request, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import { API, PASSWORD, login, unique } from "./support/api";

// Person 8: itinerary list, create, edit, days and visibility (ITN-01, ITN-03,
// ITN-05, ITN-07 to ITN-09, ITN-20) against the real backend and seed data.

async function registerTraveller(name: string): Promise<string> {
  const email = `${name.toLowerCase().replace(/\s+/g, ".")}.${unique()}@e2e.test`;
  const context = await request.newContext();
  const response = await context.post(`${API}/auth/register`, {
    data: { name, email, password: PASSWORD, termsAccepted: true, privacyPolicyAccepted: true },
  });
  expect(response.status(), "register").toBe(201);
  await context.dispose();
  return email;
}

async function pickFromSearch(page: Page, searchLabel: string, text: string, option: RegExp) {
  await page.getByRole("searchbox", { name: searchLabel }).last().fill(text);
  await page.getByRole("button", { name: option }).first().click();
}

test("a traveller creates an itinerary, plans days, shares it and deletes it", async ({ page }) => {
  const email = await registerTraveller("Itinerary Planner");
  await login(page, email, PASSWORD);

  await page.goto("/itineraries");
  await expect(page.getByRole("heading", { name: "No itineraries yet" })).toBeVisible();
  await page.getByRole("link", { name: "New itinerary" }).first().click();

  // Field-level validation before anything is sent (GEN-02).
  await page.getByRole("button", { name: "Create itinerary" }).click();
  await expect(page.getByText("Enter a title.")).toBeVisible();

  const title = `Nile trip ${unique()}`;
  await page.getByLabel("Title").fill(title);
  await pickFromSearch(page, "Search countries", "Egypt", /^Egypt \(EG\)/);
  await page.getByLabel("Start date").fill("2027-03-10");
  await page.getByRole("button", { name: "Create itinerary" }).click();
  await expect(page).toHaveURL(/\/itineraries\/[a-f0-9]{24}\/edit$/);

  // Days: numbered and dated by the backend, grouped by city (ITN-05, ITN-09).
  await pickFromSearch(page, "Search city", "Cairo", /^Cairo, EG/);
  await page.getByRole("button", { name: "Add day" }).click();
  await expect(page.getByRole("heading", { name: "Day 1 · Wed 10 Mar 2027" })).toBeVisible();
  await pickFromSearch(page, "Search city", "London", /^London, GB/);
  await page.getByRole("button", { name: "Add day" }).click();
  await expect(page.getByRole("heading", { name: "Day 2 · Thu 11 Mar 2027" })).toBeVisible();

  // Move London first (ITN-08): numbers and dates follow.
  await page.getByRole("button", { name: "Move day 2 up" }).click();
  await expect(page.getByRole("region", { name: /^London, days 1 to 1/ })).toBeVisible();
  await expect(page.getByRole("region", { name: /^Cairo, days 2 to 2/ })).toBeVisible();

  // Delete a day after confirming (ITN-07).
  await page.getByRole("button", { name: "Delete day" }).first().click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Delete day" }).click();
  await expect(page.getByRole("region", { name: /^Cairo, days 1 to 1/ })).toBeVisible();

  // Public, then private again after confirming (ITN-20).
  await page.getByRole("button", { name: "Make public" }).click();
  await expect(page.getByRole("button", { name: "Make private" })).toBeVisible();
  await page.goto("/itineraries");
  await expect(page.getByText("Public", { exact: true })).toBeVisible();
  await page.getByRole("link", { name: title }).click();
  await page.getByRole("button", { name: "Make private" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Make private" }).click();
  await expect(page.getByRole("button", { name: "Make public" })).toBeVisible();

  // Delete after confirming (ITN-01): back to an empty list.
  await page.getByRole("button", { name: "Delete" }).click();
  await page.getByRole("button", { name: "Delete itinerary" }).click();
  await expect(page).toHaveURL("/itineraries");
  await expect(page.getByRole("heading", { name: "No itineraries yet" })).toBeVisible();
});

test("another user can't open a private itinerary", async ({ page }) => {
  const owner = await request.newContext();
  const ownerEmail = await registerTraveller("Private Owner");
  await owner.post(`${API}/auth/login`, { data: { email: ownerEmail, password: PASSWORD } });
  const created = await owner.post(`${API}/itineraries`, {
    data: { title: "Secret", countries: ["EG"], startDate: "2027-04-01" },
  });
  expect(created.status()).toBe(201);
  const { id } = (await created.json()) as { id: string };
  await owner.dispose();

  const other = await registerTraveller("Curious User");
  await login(page, other, PASSWORD);
  await page.goto(`/itineraries/${id}`);
  await expect(page.getByRole("heading", { name: "Secret" })).not.toBeVisible();
  await expect(page.getByRole("heading", { name: /can.t find that page/ })).toBeVisible();
});
