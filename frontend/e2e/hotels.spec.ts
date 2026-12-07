import { expect, test } from "@playwright/test";

import {
  API,
  PASSWORD,
  apiAs,
  apiAsAdmin,
  createUser,
  login,
  unique,
} from "./support/api";

function dateOffset(days: number): string {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

async function setUpHotel(): Promise<{
  hotelId: string;
  roomName: string;
  moderator: { email: string; password: string };
  traveller: { email: string };
}> {
  const admin = await apiAsAdmin();
  const suffix = unique();
  const hotelName = `E2E Hotel ${suffix}`;
  const createdHotel = await admin.post(`${API}/hotels`, {
    data: {
      name: hotelName,
      description: "A hotel created by the end-to-end test.",
      address: "1 Test Street",
      city: "Luxor",
      country: "Egypt",
      checkInTime: "14:00",
      checkOutTime: "12:00",
    },
  });
  expect(createdHotel.status(), "create hotel").toBe(201);
  const hotel = (await createdHotel.json()) as { _id: string };

  const moderator = {
    email: `hotel.mod.${suffix}@e2e.test`,
    password: PASSWORD,
  };
  const temporaryPassword = `Tmp${Date.now()}`;
  const createdModerator = await admin.post(`${API}/admin/moderators`, {
    data: {
      name: "Hotel Moderator",
      email: moderator.email,
      temporaryPassword,
      providerType: "hotel",
      providerId: hotel._id,
    },
  });
  expect(createdModerator.status(), "create hotel moderator").toBe(201);
  const firstLogin = await apiAs(moderator.email, temporaryPassword);
  expect(
    (
      await firstLogin.patch(`${API}/auth/change-password`, {
        data: {
          currentPassword: temporaryPassword,
          newPassword: moderator.password,
        },
      })
    ).status(),
    "change temporary password",
  ).toBe(200);
  const moderatorApi = await apiAs(moderator.email, moderator.password);
  const roomName = `E2E Comfort Room ${suffix}`;
  const createdRoom = await moderatorApi.post(
    `${API}/hotels/${hotel._id}/rooms`,
    {
      data: {
        name: roomName,
        type: "Standard",
        beds: 1,
        pricePerNight: 95,
        occupancy: { maxAdults: 2, maxChildren: 0 },
      },
    },
  );
  expect(createdRoom.status(), "create hotel room").toBe(201);
  const traveller = await createUser(admin, "Hotel Traveller");
  await Promise.all([admin.dispose(), firstLogin.dispose(), moderatorApi.dispose()]);

  return { hotelId: hotel._id, roomName, moderator, traveller };
}

test("a traveller books a hotel room to checkout and its moderator sees the reservation", async ({
  page,
  browser,
}) => {
  const { hotelId, roomName, moderator, traveller } = await setUpHotel();
  const checkIn = dateOffset(30);
  const checkOut = dateOffset(32);
  await login(page, traveller.email, PASSWORD);

  const stay = new URLSearchParams({
    checkIn,
    checkOut,
    guests: "1",
    rooms: "1",
  });
  await page.goto(`/hotels/${hotelId}?${stay}`);
  await expect(page.getByRole("heading", { name: roomName })).toBeVisible();
  await page.getByRole("checkbox", { name: `Select ${roomName}` }).check();
  await page.getByRole("link", { name: "Continue to booking" }).click();

  await expect(page.getByRole("heading", { name: "Who is staying" })).toBeVisible();
  await page.getByRole("button", { name: "Review price" }).click();
  await expect(page.getByRole("heading", { name: "Booking summary" })).toBeVisible();
  await page.getByRole("button", { name: "Proceed to payment" }).click();
  await expect(page).toHaveURL(/\/checkout\/hotel\/[a-f\d]{24}$/);
  await expect(page.getByRole("heading", { name: "Review and pay" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Provider policies" })).toBeVisible();

  const moderatorPage = await browser.newPage();
  await login(moderatorPage, moderator.email, moderator.password);
  await moderatorPage.goto("/moderator");
  await moderatorPage.getByRole("link", { name: "Reservations" }).click();
  await expect(
    moderatorPage.getByRole("heading", { name: "Reservations" }),
  ).toBeVisible();
  await expect(
    moderatorPage.getByRole("row", { name: new RegExp(roomName) }),
  ).toContainText("Pending Payment");
  await moderatorPage.close();
});
