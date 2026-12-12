import "server-only";

import { cookies } from "next/headers";

import { apiUrl } from "@/lib/api/config";
import type { UserRole } from "@/lib/session-types";

/**
 * Who is looking at a public page, without redirecting guests (ACC-10).
 * - "guest": no session cookies at all.
 * - a role: the session is valid now.
 * - "unknown": cookies exist but the access token has lapsed; the browser
 *   client refreshes it on the first API call, or returns to login.
 */
export type Viewer = "guest" | "unknown" | UserRole;

export async function getViewer(): Promise<Viewer> {
  const jar = await cookies();
  if (!jar.has("access_token") && !jar.has("refresh_token")) return "guest";
  const cookie = jar.getAll().map(({ name, value }) => `${name}=${value}`).join("; ");
  try {
    const response = await fetch(apiUrl("/auth/me"), { headers: { cookie }, cache: "no-store" });
    if (!response.ok) return "unknown";
    const user = (await response.json()) as { role?: UserRole };
    return user.role ?? "unknown";
  } catch {
    return "unknown";
  }
}
