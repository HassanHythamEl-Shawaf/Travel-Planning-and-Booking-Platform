import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { AccountActions } from "@/components/admin/account-actions";
import { ToastProvider } from "@/components/ui/toast-provider";
import { ApiError } from "@/lib/api/errors";
import type { AccountItem } from "@/lib/admin/types";

const apiRequest = vi.fn();
const refresh = vi.fn();
vi.mock("@/lib/api/client", () => ({
  apiRequest: (...args: unknown[]) => apiRequest(...args),
  isApiError: (error: unknown) => error instanceof Error && error.name === "ApiError",
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));

const account = (over: Partial<AccountItem> = {}): AccountItem => ({
  id: "u1", name: "Sara Ali", email: "sara@x.test", role: "user", status: "active",
  mustChangePassword: false, lockUntil: null, createdAt: "2026-11-01T00:00:00Z", assignment: null, ...over,
});

const renderActions = (a: AccountItem) =>
  render(<ToastProvider><AccountActions account={a} /></ToastProvider>);

describe("AccountActions", () => {
  beforeEach(() => {
    apiRequest.mockReset();
    refresh.mockReset();
  });

  it("offers nothing on admin or deactivated accounts", () => {
    renderActions(account({ role: "admin" }));
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("suspends after confirmation with the optional reason, then refreshes", async () => {
    apiRequest.mockResolvedValue({ id: "u1", status: "suspended" });
    renderActions(account());
    await userEvent.click(screen.getByRole("button", { name: "Suspend Sara Ali" }));
    expect(apiRequest).not.toHaveBeenCalled();
    await userEvent.type(screen.getByLabelText(/Reason/), "Spam");
    await userEvent.click(screen.getByRole("button", { name: "Suspend" }));
    expect(apiRequest).toHaveBeenCalledWith("/admin/accounts/u1/suspend", {
      method: "PATCH",
      body: JSON.stringify({ reason: "Spam" }),
    });
    expect(refresh).toHaveBeenCalled();
    expect(await screen.findByText("Sara Ali is suspended.")).toBeInTheDocument();
  });

  it("reactivates with an empty body and shows a 409 from the backend", async () => {
    apiRequest.mockRejectedValue(new ApiError("Account is not suspended", 409));
    renderActions(account({ status: "suspended" }));
    await userEvent.click(screen.getByRole("button", { name: "Reactivate Sara Ali" }));
    await userEvent.click(screen.getByRole("button", { name: "Reactivate" }));
    expect(apiRequest).toHaveBeenCalledWith("/admin/accounts/u1/reactivate", { method: "PATCH", body: "{}" });
    expect(await screen.findByRole("alert")).toHaveTextContent("Account is not suspended");
    expect(refresh).not.toHaveBeenCalled();
  });

  it("cancels without calling the API", async () => {
    renderActions(account());
    await userEvent.click(screen.getByRole("button", { name: "Suspend Sara Ali" }));
    await userEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(apiRequest).not.toHaveBeenCalled();
  });
});
