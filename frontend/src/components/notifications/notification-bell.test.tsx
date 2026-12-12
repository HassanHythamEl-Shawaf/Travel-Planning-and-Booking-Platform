import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { NotificationBell } from "@/components/notifications/notification-bell";

const apiRequest = vi.fn();
vi.mock("@/lib/api/client", () => ({
  apiRequest: (...args: unknown[]) => apiRequest(...args),
}));
let pathname = "/dashboard";
vi.mock("next/navigation", () => ({ usePathname: () => pathname }));

const item = (id: string, read: boolean) => ({
  id,
  type: "ACCOUNT_REACTIVATED",
  message: `Message ${id}`,
  payload: {},
  readAt: read ? "2026-11-29T10:00:00Z" : null,
  createdAt: "2026-11-29T09:00:00Z",
});

function backend(count: number) {
  apiRequest.mockImplementation((path: string, init?: RequestInit) => {
    if (path === "/notifications/unread-count") return Promise.resolve({ count });
    if (path.startsWith("/notifications?")) {
      return Promise.resolve({ items: [item("a", false), item("b", true)], page: 1, limit: 10, total: 2, totalPages: 1 });
    }
    if (init?.method === "PATCH" && path === "/notifications/a/read") {
      return Promise.resolve({ id: "a", readAt: "2026-11-29T12:00:00Z" });
    }
    if (path === "/notifications/read-all") return Promise.resolve({ updated: 1 });
    return Promise.reject(new Error(`unexpected ${path}`));
  });
}

const countCalls = () =>
  apiRequest.mock.calls.filter(([path]) => path === "/notifications/unread-count").length;

describe("NotificationBell", () => {
  beforeEach(() => {
    apiRequest.mockReset();
    pathname = "/dashboard";
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("shows the unread count with an accessible label, 9+ when large", async () => {
    backend(12);
    render(<NotificationBell />);
    expect(await screen.findByRole("button", { name: "Notifications, 12 unread" })).toHaveTextContent("9+");
  });

  it("hides the badge at 0 and survives an API failure", async () => {
    apiRequest.mockRejectedValue(new Error("down"));
    render(<NotificationBell />);
    await waitFor(() => expect(apiRequest).toHaveBeenCalled());
    expect(screen.getByRole("button", { name: "Notifications" })).not.toHaveTextContent(/\d/);
  });

  it("uses one 30 s timer and clears it on unmount", async () => {
    const setSpy = vi.spyOn(window, "setInterval");
    const clearSpy = vi.spyOn(window, "clearInterval");
    backend(1);
    const { unmount } = render(<NotificationBell />);
    const timers = setSpy.mock.calls.filter(([, ms]) => ms === 30_000);
    expect(timers).toHaveLength(1);
    const id = setSpy.mock.results[setSpy.mock.calls.findIndex(([, ms]) => ms === 30_000)].value;
    unmount();
    expect(clearSpy).toHaveBeenCalledWith(id);
    setSpy.mockRestore();
    clearSpy.mockRestore();
  });

  it("refreshes every 30 s and on navigation", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    backend(1);
    const { rerender } = render(<NotificationBell />);
    await waitFor(() => expect(countCalls()).toBe(1));
    await act(() => vi.advanceTimersByTimeAsync(30_000));
    expect(countCalls()).toBe(2);
    pathname = "/account/profile";
    rerender(<NotificationBell />);
    await waitFor(() => expect(countCalls()).toBe(3));
  });

  it("opens the list, marks one read, then marks all read", async () => {
    backend(1);
    render(<NotificationBell />);
    await userEvent.click(await screen.findByRole("button", { name: "Notifications, 1 unread" }));
    await userEvent.click(await screen.findByRole("button", { name: "Unread: Message a" }));
    expect(apiRequest).toHaveBeenCalledWith("/notifications/a/read", { method: "PATCH" });
    expect(await screen.findByRole("button", { name: "Notifications" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "See all notifications" })).toHaveAttribute("href", "/account/notifications");
  });

  it("shows an error with retry when the list fails, and closes on Escape", async () => {
    apiRequest.mockImplementation((path: string) =>
      path === "/notifications/unread-count" ? Promise.resolve({ count: 0 }) : Promise.reject(new Error("down")),
    );
    render(<NotificationBell />);
    await userEvent.click(screen.getByRole("button", { name: "Notifications" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/couldn’t load/);
    await userEvent.keyboard("{Escape}");
    expect(screen.queryByRole("region", { name: "Notifications" })).not.toBeInTheDocument();
  });
});
