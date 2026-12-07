import { NextRequest } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";

import { proxy } from "./proxy";

const user = {
  id: "user-1",
  name: "Test User",
  email: "test@example.com",
  role: "user",
  status: "active",
  mustChangePassword: false,
};

describe("proxy session refresh for itinerary routes (ACC-06)", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("refreshes the session on a private itinerary route", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ message: "Unauthorized" }), { status: 401 }))
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ user }), {
          status: 201,
          headers: {
            "set-cookie": "access_token=new-access; Path=/; HttpOnly; SameSite=Lax",
          },
        }),
      )
      .mockResolvedValueOnce(new Response(JSON.stringify(user), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    const response = await proxy(
      new NextRequest("http://localhost:3001/itineraries/itinerary-1/edit", {
        headers: {
          cookie: "access_token=expired; refresh_token=valid-refresh",
        },
      }),
    );

    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(fetchMock.mock.calls[1][1]).toMatchObject({ method: "POST" });
    expect(response.headers.get("set-cookie")).toContain("access_token=new-access");
  });

  it("keeps public itinerary pages guest-accessible without refreshing", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    await proxy(
      new NextRequest("http://localhost:3001/itineraries/public/itinerary-1"),
    );

    expect(fetchMock).not.toHaveBeenCalled();
  });
});
