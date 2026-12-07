import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ToastProvider } from "@/components/ui/toast-provider";
import { getCurrentUser } from "@/lib/session";
import ChangePasswordPage from "./page";

vi.mock("@/lib/session", () => ({
  getCurrentUser: vi.fn(),
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: vi.fn(), refresh: vi.fn() }),
}));

describe("ChangePasswordPage (ACC-08)", () => {
  beforeEach(() => {
    vi.mocked(getCurrentUser).mockReset();
  });

  it("explains voluntary password changes for regular accounts", async () => {
    vi.mocked(getCurrentUser).mockResolvedValue({
      id: "user-1",
      name: "Test User",
      email: "test@example.com",
      role: "user",
      status: "active",
      mustChangePassword: false,
    });

    render(
      <ToastProvider>
        {await ChangePasswordPage()}
      </ToastProvider>,
    );

    expect(
      screen.getByRole("heading", { name: "Change your password" }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Update your password using your current password/),
    ).toBeInTheDocument();
    expect(
      screen.queryByText(/Your account needs a new password before you can continue/),
    ).not.toBeInTheDocument();
  });

  it("keeps the forced-change explanation for temporary-password accounts", async () => {
    vi.mocked(getCurrentUser).mockResolvedValue({
      id: "user-1",
      name: "Test User",
      email: "test@example.com",
      role: "user",
      status: "active",
      mustChangePassword: true,
    });

    render(
      <ToastProvider>
        {await ChangePasswordPage()}
      </ToastProvider>,
    );

    expect(
      screen.getByRole("heading", { name: "Choose a new password" }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Your account needs a new password before you can continue/),
    ).toBeInTheDocument();
  });
});
