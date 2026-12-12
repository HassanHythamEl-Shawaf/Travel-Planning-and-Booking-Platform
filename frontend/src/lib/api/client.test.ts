import { afterEach, describe, expect, it, vi } from "vitest";

import { apiRequest } from "./client";

vi.mock("@/lib/api/config", () => ({
  apiUrl: (path: string) => path,
}));

describe("apiRequest session refresh", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("refreshes and retries auth/me when an authenticated session has expired", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response("", { status: 401 }))
      .mockResolvedValueOnce(new Response("", { status: 200 }))
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ id: "user-1" }), { status: 200 }),
      );
    vi.stubGlobal("fetch", fetchMock);

    await expect(apiRequest<{ id: string }>("/auth/me")).resolves.toEqual({
      id: "user-1",
    });

    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual([
      "/auth/me",
      "/auth/refresh",
      "/auth/me",
    ]);
  });
});
