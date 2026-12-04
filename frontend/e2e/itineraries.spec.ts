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

// A 1×1 JPEG, enough for the upload checks (JPG signature, under 5 MB).
const JPEG = Buffer.from(
  "/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=",
  "base64",
);

test("activities with images, budget entries and transport feed the converted budget", async ({ page }) => {
  // ITN-10, ITN-12, ITN-14, ITN-16, ITN-18.
  const email = await registerTraveller("Budget Planner");
  const api = await request.newContext();
  await api.post(`${API}/auth/login`, { data: { email, password: PASSWORD } });
  const created = await api.post(`${API}/itineraries`, {
    data: { title: `Budget trip ${unique()}`, countries: ["EG"], startDate: "2027-05-01" },
  });
  const { id } = (await created.json()) as { id: string };
  expect((await api.post(`${API}/itineraries/${id}/days`, { data: { cityId: "cairo" } })).status()).toBe(200);
  await api.dispose();

  await login(page, email, PASSWORD);
  await page.goto(`/itineraries/${id}/edit`);

  // Activity with a cost, then an image through the shared ImageUploader.
  await page.getByRole("button", { name: "Add activity" }).click();
  await page.getByLabel("Activity name").fill("Egyptian Museum");
  await page.getByLabel("Time (optional)").fill("09:30");
  await page.getByLabel("Cost (optional)").fill("450");
  await page.getByLabel("Cost currency").selectOption("EGP");
  await page.getByRole("button", { name: "Add activity" }).click();
  await expect(page.getByText("09:30 Egyptian Museum · 450.00 EGP")).toBeVisible();
  await page.getByLabel("Choose a JPG or PNG image").setInputFiles({ name: "museum.jpg", mimeType: "image/jpeg", buffer: JPEG });
  await expect(page.getByText(/4 of 5 remaining/)).toBeVisible();

  // Budget entry and intercity transport.
  await page.getByRole("button", { name: "Add budget entry" }).click();
  await page.getByLabel("Category").selectOption("food");
  await page.getByLabel("Amount").fill("12.50");
  await page.getByLabel("Currency").selectOption("USD");
  await page.getByRole("button", { name: "Add entry" }).click();
  await expect(page.getByText("Food: 12.50 USD")).toBeVisible();

  await page.getByRole("button", { name: "Add transport cost" }).click();
  await page.getByRole("searchbox", { name: "Search from city" }).fill("Cairo");
  await page.getByRole("button", { name: /^Cairo, EG/ }).first().click();
  await page.getByRole("searchbox", { name: "Search to city" }).fill("London");
  await page.getByRole("button", { name: /^London, GB/ }).first().click();
  await page.getByLabel("Amount").fill("300");
  await page.getByLabel("Currency").selectOption("USD");
  await page.getByRole("button", { name: "Add transport cost" }).click();
  await expect(page.getByText(/Day 1: Train from Cairo to London · 300\.00 USD/)).toBeVisible();

  // Summary in the preferred currency (USD by default) with the rate date,
  // or a clear message when the rate service can't be reached.
  const budget = page.getByRole("region", { name: "Budget" });
  await expect(budget.getByRole("row", { name: /^Total/ })).toContainText("450.00 EGP + 312.50 USD");
  await expect(
    budget.getByText(/Converted to USD at the exchange rates of \d{4}-\d{2}-\d{2}|exchange rates are unavailable/),
  ).toBeVisible();
});

test("public itineraries: search, read-only page, report dialog, clone with credit, private removes it", async ({ page, browser }) => {
  // ITN-20, ITN-21, GEN-09.
  const ownerEmail = await registerTraveller("Public Author");
  const owner = await request.newContext();
  await owner.post(`${API}/auth/login`, { data: { email: ownerEmail, password: PASSWORD } });
  const title = `Shared Nile ${unique()}`;
  const created = await owner.post(`${API}/itineraries`, {
    data: { title, countries: ["EG"], startDate: "2027-06-01" },
  });
  const { id } = (await created.json()) as { id: string };
  await owner.post(`${API}/itineraries/${id}/days`, { data: { cityId: "cairo", notes: "Pyramids at sunrise" } });
  await owner.patch(`${API}/itineraries/${id}/visibility`, { data: { isPublic: true } });

  // A guest finds it by keyword and reads it; cloning needs a login.
  const guest = await browser.newPage();
  await guest.goto(`/itineraries/public?q=${encodeURIComponent(title)}`);
  await expect(guest.getByText("1 itinerary found")).toBeVisible();
  await guest.getByRole("link", { name: title }).click();
  await expect(guest.getByRole("heading", { name: title })).toBeVisible();
  await expect(guest.getByText("Pyramids at sunrise")).toBeVisible();
  await expect(guest.getByRole("link", { name: "Log in to clone" })).toHaveAttribute(
    "href",
    `/login?returnTo=${encodeURIComponent(`/itineraries/public/${id}`)}`,
  );

  // Another traveller can report it (the dialog is only opened here: a sent
  // report would sit in the shared admin queue that the admin tests read),
  // then clones it into a private copy that credits the author.
  const reader = await registerTraveller("Curious Reader");
  await login(page, reader, PASSWORD);
  await page.goto(`/itineraries/public/${id}`);
  await page.getByRole("button", { name: "Report" }).click();
  await expect(page.getByRole("dialog", { name: "Report this itinerary" })).toBeVisible();
  await page.getByRole("dialog").getByRole("button", { name: "Cancel" }).click();
  await expect(page.getByRole("dialog")).not.toBeVisible();
  await page.getByRole("button", { name: "Clone to my itineraries" }).click();
  await expect(page).toHaveURL(/\/itineraries\/[a-f0-9]{24}\/edit$/);
  const copyId = page.url().split("/").at(-2)!;
  expect(copyId).not.toBe(id);
  await page.goto(`/itineraries/${copyId}`);
  await expect(page.getByText("Private itinerary")).toBeVisible();
  await expect(page.getByText("An itinerary by Public Author")).toBeVisible();

  // The author makes it private in the editor: it leaves search and its
  // cached public page at once (ITN-20, revalidatePublicItinerary).
  await owner.dispose();
  const author = await browser.newPage();
  await login(author, ownerEmail, PASSWORD);
  await author.goto(`/itineraries/${id}/edit`);
  await author.getByRole("button", { name: "Make private" }).click();
  await author.getByRole("alertdialog").getByRole("button", { name: "Make private" }).click();
  await expect(author.getByRole("button", { name: "Make public" })).toBeVisible();
  await author.close();
  await guest.goto(`/itineraries/public?q=${encodeURIComponent(title)}`);
  await expect(guest.getByRole("heading", { name: "No itineraries found" })).toBeVisible();
  await guest.goto(`/itineraries/public/${id}`);
  await expect(guest.getByRole("heading", { name: /can.t find that page/ })).toBeVisible();
  await guest.close();
});

test("hotel and flight lookups use the itinerary's cities and dates", async ({ page }) => {
  // ITN-25, ITN-26: no hotels are seeded, so the hotel search answers "none";
  // the flight search is the shared FlightSearchPanel, prefilled.
  const email = await registerTraveller("Lookup Planner");
  const api = await request.newContext();
  await api.post(`${API}/auth/login`, { data: { email, password: PASSWORD } });
  const created = await api.post(`${API}/itineraries`, {
    data: { title: `Lookup trip ${unique()}`, countries: ["GB"], startDate: "2027-09-01" },
  });
  const { id } = (await created.json()) as { id: string };
  await api.post(`${API}/itineraries/${id}/days`, { data: { cityId: "london" } });
  await api.post(`${API}/itineraries/${id}/days`, { data: { cityId: "london" } });
  await api.dispose();

  await login(page, email, PASSWORD);
  await page.goto(`/itineraries/${id}/edit`);
  await page.getByRole("link", { name: "Hotels and flights" }).click();
  await expect(page.getByRole("heading", { name: "Hotels and flights" })).toBeVisible();

  // Rooms can't exceed guests (HTL-11), checked before the search.
  await page.getByLabel("Guests").fill("1");
  await page.getByLabel("Rooms").fill("2");
  await page.getByRole("button", { name: "Find hotels" }).click();
  await expect(page.getByText("You can't book more rooms than guests.")).toBeVisible();

  await page.getByLabel("Rooms").fill("1");
  await page.getByRole("button", { name: "Find hotels" }).click();
  await expect(page.getByText(/London: check-in Wed 1 Sep 2027, check-out Fri 3 Sep 2027 \(2 nights\)/)).toBeVisible();
  await expect(page.getByRole("heading", { name: "No hotels found" })).toBeVisible();

  await expect(page.getByRole("heading", { name: "Flights to London" })).toBeVisible();
  await expect(page.getByLabel("To", { exact: true })).toHaveValue("LHR");
  await expect(page.getByLabel("Departure date")).toHaveValue("2027-09-01");
});

test("itinerary pages fit the screen without sideways scrolling", async ({ page }) => {
  // GEN-16: checked in both projects (desktop and a phone).
  const email = await registerTraveller("Layout Check");
  const api = await request.newContext();
  await api.post(`${API}/auth/login`, { data: { email, password: PASSWORD } });
  const created = await api.post(`${API}/itineraries`, {
    data: { title: `Layout ${unique()}`, countries: ["EG"], startDate: "2027-10-01" },
  });
  const { id } = (await created.json()) as { id: string };
  await api.post(`${API}/itineraries/${id}/days`, { data: { cityId: "cairo", notes: "A fairly long note to wrap on small screens." } });
  await api.patch(`${API}/itineraries/${id}/visibility`, { data: { isPublic: true } });
  await api.dispose();

  await login(page, email, PASSWORD);
  for (const path of [
    "/itineraries",
    "/itineraries/new",
    `/itineraries/${id}`,
    `/itineraries/${id}/edit`,
    `/itineraries/${id}/lookups`,
    "/itineraries/public",
    `/itineraries/public/${id}`,
  ]) {
    await page.goto(path);
    await expect(page.locator("h1")).toBeVisible();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow, `${path} scrolls sideways`).toBeLessThanOrEqual(0);
  }
});
