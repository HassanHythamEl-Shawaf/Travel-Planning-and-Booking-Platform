import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ProviderStatusAction } from "@/components/admin/provider-status-action";
import { ToastProvider } from "@/components/ui/toast-provider";
import { ApiError } from "@/lib/api/errors";

const apiRequest = vi.fn();
const refresh = vi.fn();
vi.mock("@/lib/api/client", () => ({
  apiRequest: (...args: unknown[]) => apiRequest(...args),
  isApiError: (error: unknown) => error instanceof Error && error.name === "ApiError",
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));

const renderIt = (isActive: boolean) =>
  render(
    <ToastProvider>
      <ProviderStatusAction provider={{ id: "a1", type: "airline", name: "Nile Air", isActive }} />
    </ToastProvider>,
  );

describe("ProviderStatusAction", () => {
  beforeEach(() => {
    apiRequest.mockReset();
    refresh.mockReset();
  });

  it("explains that Confirmed bookings stay valid, then deactivates and reports who was notified", async () => {
    apiRequest.mockResolvedValue({ providerType: "airline", providerId: "a1", isActive: false, notifiedUsers: 4 });
    renderIt(true);
    await userEvent.click(screen.getByRole("button", { name: "Deactivate Nile Air" }));
    expect(screen.getByRole("dialog")).toHaveTextContent("Existing Confirmed bookings stay valid.");
    await userEvent.click(screen.getByRole("button", { name: "Deactivate" }));
    expect(apiRequest).toHaveBeenCalledWith("/admin/providers/airline/a1/deactivate", { method: "PATCH" });
    expect(await screen.findByText("Nile Air is deactivated. 4 people notified.")).toBeInTheDocument();
    expect(refresh).toHaveBeenCalled();
  });

  it("reactivates and shows a 409 inside the dialog", async () => {
    apiRequest.mockRejectedValue(new ApiError("Airline is already active", 409));
    renderIt(false);
    await userEvent.click(screen.getByRole("button", { name: "Reactivate Nile Air" }));
    await userEvent.click(screen.getByRole("button", { name: "Reactivate" }));
    expect(apiRequest).toHaveBeenCalledWith("/admin/providers/airline/a1/reactivate", { method: "PATCH" });
    expect(await screen.findByRole("alert")).toHaveTextContent("Airline is already active");
  });
});
