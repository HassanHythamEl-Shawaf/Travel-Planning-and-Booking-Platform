import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { AccountProfileForm } from "@/components/account/account-profile-form";
import { ApiError } from "@/lib/api/errors";

const apiRequest = vi.fn();
const refresh = vi.fn();

vi.mock("@/lib/api/client", () => ({
  apiRequest: (...args: unknown[]) => apiRequest(...args),
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh }),
}));

const profile = {
  id: "user-1",
  name: "Test User",
  email: "test@example.com",
  role: "user" as const,
  phone: "",
  preferredCurrency: "EGP",
};
const currencies = [{ id: "EGP", countryCodes: ["EG"] }];

describe("AccountProfileForm phone validation (ACC-09)", () => {
  beforeEach(() => {
    apiRequest.mockReset();
    refresh.mockReset();
  });

  it("rejects phone numbers containing letters before sending a profile update", async () => {
    const user = userEvent.setup();
    render(<AccountProfileForm profile={profile} currencies={currencies} />);

    await user.type(screen.getByLabelText("Phone number"), "abc");
    await user.click(screen.getByRole("button", { name: "Save changes" }));

    expect(
      screen.getByText("Use digits and spaces, with an optional leading +."),
    ).toBeInTheDocument();
    expect(apiRequest).not.toHaveBeenCalled();
  });

  it("allows an international phone number with spaces", async () => {
    const user = userEvent.setup();
    apiRequest.mockResolvedValue({ message: "Profile updated" });
    render(<AccountProfileForm profile={profile} currencies={currencies} />);

    await user.type(screen.getByLabelText("Phone number"), "+20 101 234 5678");
    await user.click(screen.getByRole("button", { name: "Save changes" }));

    expect(await screen.findByText("Profile updated")).toBeInTheDocument();
    expect(apiRequest).toHaveBeenCalledWith(
      "/users/me",
      expect.objectContaining({
        method: "PATCH",
        body: JSON.stringify({
          name: "Test User",
          phone: "+20 101 234 5678",
          preferredCurrency: "EGP",
        }),
      }),
    );
  });

  it("shows a mapped API validation message only beside its field", async () => {
    const user = userEvent.setup();
    const message = "Phone may contain digits and spaces, with an optional leading +.";
    apiRequest.mockRejectedValue(
      new ApiError(message, 400, { phone: [message] }),
    );
    render(<AccountProfileForm profile={profile} currencies={currencies} />);

    await user.click(screen.getByRole("button", { name: "Save changes" }));

    expect(await screen.findByText(message)).toBeInTheDocument();
    expect(screen.getAllByText(message)).toHaveLength(1);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });
});
