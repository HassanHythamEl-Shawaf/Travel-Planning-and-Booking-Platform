import { expect, test } from "@playwright/test";
import type { APIRequestContext } from "@playwright/test";

import { API, PASSWORD, airlineCode, apiAs, apiAsAdmin, login, unique } from "./support/api";

/**
 * Flight booking journey (Person 4: FLT-19, FLT-21, FLT-22, FLT-25, FLT-29,
 * ACC-10). Each run creates its own airline, moderator, flight and traveller
 * through the API. Payment needs Stripe, so the journey stops at checkout;
 * the booking is then checked as Pending Payment from both sides.
 */

/** Local wall-clock time `days` from now at hh:mm, as the API expects (no offset). */
function localTime(days: number, hh: number): string {
  const d = new Date(Date.now() + days * 86_400_000);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}T${pad(hh)}:00:00`;
}

async function setUpFlight(): Promise<{ flightId: string; moderator: { email: string; password: string } }> {
  const admin: APIRequestContext = await apiAsAdmin();
  const id = unique();
  const airline = await (await admin.post(`${API}/airlines`, { data: { name: `Journey Air ${id}`, code: airlineCode() } })).json();

  const moderator = { email: `flights.mod.${id}@e2e.test`, password: PASSWORD };
  const temporary = `Tmp${Date.now()}`;
  const created = await admin.post(`${API}/admin/moderators`, {
    data: { name: "Flight Moderator", email: moderator.email, temporaryPassword: temporary, providerType: "airline", providerId: airline.id },
  });
  expect(created.status(), "create moderator").toBe(201);
  const first = await apiAs(moderator.email, temporary);
  expect((await first.patch(`${API}/auth/change-password`, {
    data: { currentPassword: temporary, newPassword: moderator.password },
  })).status()).toBe(200);
  const mod = await apiAs(moderator.email, moderator.password);

  expect((await mod.put(`${API}/airlines/${airline.id}/baggage-policy`, {
    data: { pricePerExtraBag: 45, maxExtraBagsPerPassenger: 2 },
  })).status()).toBe(200);
  const flight = await mod.post(`${API}/airlines/flights`, {
    data: {
      airlineId: airline.id, flightNumber: "JA101",
      departureAirportCode: "CAI", arrivalAirportCode: "LHR",
      departureLocalTime: localTime(20, 10), arrivalLocalTime: localTime(20, 14),
    },
  });
  expect(flight.status(), "create flight").toBe(201);
  const { id: flightId } = await flight.json();
  expect((await mod.post(`${API}/flights/${flightId}/cabins`, {
    data: { category: "Economy", seatCount: 10, price: 180, freeBaggageAllowance: 1, maxWeightPerBagKg: 23 },
  })).status()).toBe(201);
  await Promise.all([admin.dispose(), first.dispose(), mod.dispose()]);
  return { flightId, moderator };
}

test("a traveller books a flight up to checkout, and the airline sees the seats held (FLT-19 to FLT-22, FLT-25, FLT-29)", async ({ page, browser }) => {
  const { flightId, moderator } = await setUpFlight();
  const traveller = `sara.${unique()}@e2e.test`;
  const signup = await page.request.post(`${API}/auth/register`, {
    data: { name: "Sara Hassan", email: traveller, password: PASSWORD, termsAccepted: true, privacyPolicyAccepted: true },
  });
  expect(signup.status(), "register traveller").toBe(201);
  await page.context().clearCookies();

  // Guests are asked to log in and come back to the same selection (ACC-10).
  const booking = `/flights/book?outboundId=${flightId}&outboundCabin=Economy&adults=1&children=0&infants=0`;
  await page.goto(booking);
  await expect(page.getByRole("heading", { name: "Log in to book" })).toBeVisible();
  await page.getByRole("link", { name: "Log in", exact: true }).click();
  await page.getByLabel("Email address").fill(traveller);
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: "Log in" }).click();
  await expect(page).toHaveURL(/\/flights\/book\?/);

  // Step 1: the passenger type is checked against the date of birth (FLT-12, FLT-19).
  await page.getByLabel("Full name").fill("Sara Hassan");
  await page.getByLabel("Date of birth").fill("2020-01-01");
  await page.getByLabel("Passport or ID number").fill("E2E12345");
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByText(/which makes them a child, not an adult/)).toBeVisible();
  await page.getByLabel("Date of birth").fill("1990-05-05");
  await page.getByRole("button", { name: "Continue" }).click();

  // Step 2: one extra bag, with the fee from the airline's policy (FLT-08, FLT-19).
  await expect(page.getByRole("heading", { name: "Extra baggage" })).toBeVisible();
  await page.getByLabel("Extra bags").selectOption("1");
  await page.getByLabel("Total weight (kg)").fill("20");
  await expect(page.getByText("EGP 45.00", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Review summary" }).click();

  // Step 3: the summary priced by the backend (FLT-21).
  await expect(page.getByRole("heading", { name: "Booking summary" })).toBeVisible();
  await expect(page.getByText("EGP 225.00")).toBeVisible();

  // Proceed: the seats are held and the user goes to checkout (FLT-22).
  await page.getByRole("button", { name: "Proceed to payment" }).click();
  await expect(page).toHaveURL(/\/checkout\/flight\/[a-f\d]{24}$/);
  const bookingId = page.url().split("/").pop()!;

  // My bookings: unpaid, with a way back to payment (FLT-25).
  await page.goto("/dashboard/flight-bookings");
  await expect(page.getByRole("link", { name: "Upcoming (1)" })).toBeVisible();
  await expect(page.getByText("Not issued yet")).toBeVisible();
  await expect(page.getByRole("link", { name: "Continue to payment" })).toHaveAttribute("href", `/checkout/flight/${bookingId}`);
  await page.goto(`/dashboard/flight-bookings/${bookingId}`);
  await expect(page.getByRole("heading", { name: "Awaiting payment" })).toBeVisible();
  await expect(page.getByText("EGP 225.00").first()).toBeVisible();

  // The airline's moderator sees the held seat, but no booking yet (FLT-29).
  const airline = await browser.newPage();
  await login(airline, moderator.email, moderator.password);
  await airline.goto("/moderator");
  await expect(airline.getByRole("link", { name: "View bookings" })).toHaveAttribute(
    "href",
    `/moderator/flights/${flightId}/bookings`,
  );
  await airline.goto(`/moderator/flights/${flightId}/bookings`);
  await expect(airline.getByRole("heading", { name: /JA101/ })).toBeVisible();
  await expect(airline.getByRole("cell", { name: "9" })).toBeVisible();
  await expect(airline.getByRole("heading", { name: "No bookings yet" })).toBeVisible();
  await airline.close();
});
