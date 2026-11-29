import { expect, request, test } from "@playwright/test";

import { API, PASSWORD, apiAs, apiAsAdmin, createUser, loginAsAdmin } from "./support/api";

test("two reports on one post are resolved together by hide, then unhide and delete it (GEN-10, GEN-07)", async ({ page }) => {
  const admin = await apiAsAdmin();
  const author = await createUser(admin, "Post Author");
  const [first, second] = [await createUser(admin, "Reporter One"), await createUser(admin, "Reporter Two")];

  const title = `Spam post ${Date.now()}`;
  const post = await (await apiAs(author.email, PASSWORD)).post(`${API}/posts`, {
    data: { title, content: "Visit our shop at example.test! ".repeat(6), status: "published" },
  });
  expect(post.status()).toBe(201);
  const postId = (await post.json()).id as string;
  for (const reporter of [first, second]) {
    const report = await (await apiAs(reporter.email, PASSWORD)).post(`${API}/reports`, {
      data: { targetType: "post", targetId: postId, reason: "spam" },
    });
    expect(report.status()).toBe(201);
  }
  const again = await (await apiAs(first.email, PASSWORD)).post(`${API}/reports`, {
    data: { targetType: "post", targetId: postId, reason: "spam" },
  });
  expect(again.status(), "a user reports an item at most once").toBe(409);

  await loginAsAdmin(page);
  await page.goto("/admin/reports?targetType=post");
  const card = page.locator("article").filter({ hasText: title }).first();
  await expect(card).toContainText("2 open reports on this item");
  await card.getByRole("button", { name: "Hide content" }).click();
  await page.getByLabel(/Internal note/).fill("E2E spam");
  await page.getByRole("dialog").getByRole("button", { name: "Hide content" }).click();
  await expect(page.getByText("Content hidden. 2 reports resolved.")).toBeVisible();

  const guest = await request.newContext();
  expect((await guest.get(`${API}/posts/${postId}`)).status()).toBe(404);

  const reporter = await apiAs(first.email, PASSWORD);
  const notes = await (await reporter.get(`${API}/notifications`)).json();
  expect(notes.items[0].type).toBe("REPORT_RESOLVED");

  await page.goto("/admin/audit-log?action=CONTENT_HIDDEN");
  await expect(page.locator("tbody")).toContainText("E2E spam");

  await page.goto("/admin/reports");
  await page.getByLabel("Content id").fill(postId);
  await page.getByRole("button", { name: "Unhide" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Unhide" }).click();
  await expect(page.getByText("Content is visible again.")).toBeVisible();
  expect((await guest.get(`${API}/posts/${postId}`)).status()).toBe(200);

  await page.getByLabel("Content id").fill(postId);
  await page.getByRole("button", { name: "Delete permanently" }).click();
  await expect(page.getByRole("dialog")).toContainText("This cannot be undone.");
  await page.getByRole("dialog").getByRole("button", { name: "Delete permanently" }).click();
  await expect(page.getByText("Content deleted.")).toBeVisible();
  expect((await guest.get(`${API}/posts/${postId}`)).status()).toBe(404);
});

test("dismissing a report closes it without touching the content (GEN-10)", async ({ page }) => {
  const admin = await apiAsAdmin();
  const author = await createUser(admin, "Fine Author");
  const reporter = await createUser(admin, "Picky Reporter");
  const title = `Fine post ${Date.now()}`;
  const post = await (await apiAs(author.email, PASSWORD)).post(`${API}/posts`, {
    data: { title, content: "A normal travel story about Luxor.", status: "published" },
  });
  const postId = (await post.json()).id as string;
  await (await apiAs(reporter.email, PASSWORD)).post(`${API}/reports`, {
    data: { targetType: "post", targetId: postId, reason: "other", details: "Not sure" },
  });

  await loginAsAdmin(page);
  await page.goto("/admin/reports?reason=other");
  const card = page.locator("article").filter({ hasText: title }).first();
  await card.getByRole("button", { name: "Dismiss" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Dismiss" }).click();
  await expect(page.getByText("Report dismissed. 1 report resolved.")).toBeVisible();
  expect((await (await request.newContext()).get(`${API}/posts/${postId}`)).status()).toBe(200);
});
