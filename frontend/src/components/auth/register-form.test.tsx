import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { RegisterForm } from "@/components/auth/register-form";
import { ApiError } from "@/lib/api/errors";

const apiRequest = vi.fn();
const replace = vi.fn();

vi.mock("@/lib/api/client", () => ({
  apiRequest: (...args: unknown[]) => apiRequest(...args),
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace }),
}));

describe("RegisterForm field errors (ACC-01, GEN-02)", () => {
  beforeEach(() => {
    apiRequest.mockReset();
    replace.mockReset();
  });

  it("shows a duplicate-email message once beside the email field", async () => {
    const user = userEvent.setup();
    apiRequest.mockRejectedValue(
      new ApiError("Email is already registered", 409, {
        email: ["Email is already registered"],
      }),
    );
    render(<RegisterForm />);

    await user.type(screen.getByLabelText("Full name"), "Test User");
    await user.type(screen.getByLabelText("Email address"), "used@example.com");
    await user.type(screen.getByLabelText("Password"), "Password123");
    await user.click(
      screen.getByRole("checkbox", {
        name: /I agree to the Terms and Conditions/,
      }),
    );
    await user.click(screen.getByRole("button", { name: "Create account" }));

    expect(
      await screen.findByText("Email is already registered"),
    ).toBeInTheDocument();
    expect(screen.getAllByText("Email is already registered")).toHaveLength(1);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });
});
