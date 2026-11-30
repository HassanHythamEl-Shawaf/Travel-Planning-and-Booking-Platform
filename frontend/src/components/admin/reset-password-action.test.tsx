import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ResetPasswordAction } from "@/components/admin/reset-password-action";
import { ToastProvider } from "@/components/ui/toast-provider";
import { ApiError } from "@/lib/api/errors";
import type { AccountItem } from "@/lib/admin/types";

const apiRequest = vi.fn();
vi.mock("@/lib/api/client", () => ({
  apiRequest: (...args: unknown[]) => apiRequest(...args),
  isApiError: (error: unknown) => error instanceof Error && error.name === "ApiError",
}));

const account = (over: Partial<AccountItem> = {}): AccountItem => ({
  id: "m1", name: "Yara", email: "y@x.test", role: "moderator", status: "suspended",
  mustChangePassword: false, lockUntil: null, createdAt: "2026-11-01T00:00:00Z", assignment: null, ...over,
});
const renderIt = (a: AccountItem) => render(<ToastProvider><ResetPasswordAction account={a} /></ToastProvider>);

describe("ResetPasswordAction", () => {
  beforeEach(() => {
    apiRequest.mockReset();
  });

  it("is not offered for admins or deactivated accounts", () => {
    renderIt(account({ role: "admin" }));
    renderIt(account({ status: "deactivated" }));
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("requires a temporary password before calling the API", async () => {
    renderIt(account());
    await userEvent.click(screen.getByRole("button", { name: "Reset password for Yara" }));
    await userEvent.click(screen.getByRole("button", { name: "Reset password" }));
    expect(screen.getByText("Enter a temporary password.")).toBeInTheDocument();
    expect(apiRequest).not.toHaveBeenCalled();
  });

  it("posts the temporary password, then clears it and confirms", async () => {
    apiRequest.mockResolvedValue({ id: "m1", mustChangePassword: true });
    renderIt(account());
    await userEvent.click(screen.getByRole("button", { name: "Reset password for Yara" }));
    await userEvent.type(screen.getByLabelText("Temporary password"), "Temp-2026");
    await userEvent.click(screen.getByRole("button", { name: "Reset password" }));
    expect(apiRequest).toHaveBeenCalledWith("/admin/users/m1/reset-password", {
      method: "POST",
      body: JSON.stringify({ temporaryPassword: "Temp-2026" }),
    });
    expect(await screen.findByText(/must choose a new one at next login/)).toBeInTheDocument();
    expect(screen.queryByLabelText("Temporary password")).not.toBeInTheDocument();
  });

  it("shows the backend message on failure", async () => {
    apiRequest.mockRejectedValue(new ApiError("Account is deactivated", 409));
    renderIt(account());
    await userEvent.click(screen.getByRole("button", { name: "Reset password for Yara" }));
    await userEvent.type(screen.getByLabelText("Temporary password"), "x");
    await userEvent.click(screen.getByRole("button", { name: "Reset password" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Account is deactivated");
  });
});
