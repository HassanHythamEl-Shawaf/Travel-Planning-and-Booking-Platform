import { expect, request } from "@playwright/test";
import type { APIRequestContext, Page } from "@playwright/test";

/** Backend under test. Never point this at the shared Atlas database. */
export const API = process.env.E2E_API_URL ?? "http://localhost:3000/api";

/** Admin credentials come only from the environment; nothing is hard-coded. */
export function adminCredentials(): { email: string; password: string } {
  const email = process.env.E2E_ADMIN_EMAIL;
  const password = process.env.E2E_ADMIN_PASSWORD;
  if (!email || !password) {
    throw new Error("Set E2E_ADMIN_EMAIL and E2E_ADMIN_PASSWORD (the seeded admin of your test database).");
  }
  return { email, password };
}

/** A throwaway password generated per run; it meets the password rules and is never stored. */
export const PASSWORD = `E2e${Math.random().toString(36).slice(2, 10)}9`;

/** Unique suffix so parallel runs (desktop and phone) never share accounts. */
export const unique = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

/** An API client logged in as the given account; cookies stay in the context. */
export async function apiAs(email: string, password: string): Promise<APIRequestContext> {
  const context = await request.newContext();
  const response = await context.post(`${API}/auth/login`, { data: { email, password } });
  expect(response.status(), `login as ${email}`).toBe(201);
  return context;
}

export async function apiAsAdmin(): Promise<APIRequestContext> {
  const { email, password } = adminCredentials();
  return apiAs(email, password);
}

/** Registers a new traveller and returns its email and id. */
export async function createUser(admin: APIRequestContext, name: string): Promise<{ email: string; id: string }> {
  const email = `${name.toLowerCase().replace(/\s+/g, ".")}.${unique()}@e2e.test`;
  const context = await request.newContext();
  const response = await context.post(`${API}/auth/register`, {
    data: { name, email, password: PASSWORD, termsAccepted: true, privacyPolicyAccepted: true },
  });
  expect(response.status(), "register").toBe(201);
  await context.dispose();
  const found = await (await admin.get(`${API}/admin/accounts?search=${encodeURIComponent(email)}`)).json();
  return { email, id: found.items[0].id as string };
}

/** Logs in through the real login form. */
export async function login(page: Page, email: string, password: string): Promise<void> {
  await page.goto("/login");
  await page.getByLabel("Email address").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Log in" }).click();
  await page.waitForURL((url) => !url.pathname.startsWith("/login"));
}

export async function loginAsAdmin(page: Page): Promise<void> {
  const { email, password } = adminCredentials();
  await login(page, email, password);
}

/** Random 3-character airline code (codes are unique; letters and digits allowed). */
export const airlineCode = () =>
  Array.from({ length: 3 }, () => "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"[Math.floor(Math.random() * 32)]).join("");
