import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { DirectModerationPanel } from "@/components/admin/direct-moderation-panel";
import { ToastProvider } from "@/components/ui/toast-provider";

const apiRequest = vi.fn();
vi.mock("@/lib/api/client", () => ({
  apiRequest: (...args: unknown[]) => apiRequest(...args),
  isApiError: (error: unknown) => error instanceof Error && error.name === "ApiError",
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));

describe("DirectModerationPanel", () => {
  beforeEach(() => {
    apiRequest.mockReset();
  });

  it("asks for a valid id before showing actions", async () => {
    render(<ToastProvider><DirectModerationPanel /></ToastProvider>);
    await userEvent.type(screen.getByLabelText("Content id"), "abc");
    expect(screen.getByText("Enter the 24-character id.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Unhide" })).not.toBeInTheDocument();
  });

  it("unhides the chosen content type directly", async () => {
    apiRequest.mockResolvedValue({ isHidden: false, resolvedReports: 0 });
    render(<ToastProvider><DirectModerationPanel /></ToastProvider>);
    await userEvent.selectOptions(screen.getByLabelText("Content type"), "comment");
    await userEvent.type(screen.getByLabelText("Content id"), "6650f1c2a1b2c3d4e5f60718");
    await userEvent.click(screen.getByRole("button", { name: "Unhide" }));
    await userEvent.click(screen.getByRole("dialog").querySelector("button[type=submit]") as HTMLElement);
    expect(apiRequest).toHaveBeenCalledWith("/admin/content/comment/6650f1c2a1b2c3d4e5f60718/unhide", {
      method: "PATCH",
      body: "{}",
    });
    expect(await screen.findByText("Content is visible again.")).toBeInTheDocument();
  });
});
