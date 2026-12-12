import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { MarkReadButton } from "@/components/notifications/notification-actions";
import { ToastProvider } from "@/components/ui/toast-provider";

const apiRequest = vi.fn();
const refresh = vi.fn();
vi.mock("@/lib/api/client", () => ({ apiRequest: (...args: unknown[]) => apiRequest(...args) }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));

describe("MarkReadButton", () => {
  beforeEach(() => {
    apiRequest.mockReset();
    refresh.mockReset();
  });

  it("marks one notification read and refreshes the page", async () => {
    apiRequest.mockResolvedValue({ id: "n1", readAt: "2026-11-29T12:00:00Z" });
    render(<ToastProvider><MarkReadButton id="n1" label="Mark read" /></ToastProvider>);
    await userEvent.click(screen.getByRole("button", { name: "Mark read" }));
    expect(apiRequest).toHaveBeenCalledWith("/notifications/n1/read", { method: "PATCH" });
    expect(refresh).toHaveBeenCalled();
  });

  it("marks all read, and explains a failure", async () => {
    apiRequest.mockRejectedValue(new Error("down"));
    render(<ToastProvider><MarkReadButton label="Mark all as read" /></ToastProvider>);
    await userEvent.click(screen.getByRole("button", { name: "Mark all as read" }));
    expect(apiRequest).toHaveBeenCalledWith("/notifications/read-all", { method: "PATCH" });
    expect(await screen.findByText(/couldn’t update your notifications/)).toBeInTheDocument();
    expect(refresh).not.toHaveBeenCalled();
  });
});
