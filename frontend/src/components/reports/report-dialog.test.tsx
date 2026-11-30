import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ReportDialog } from "@/components/reports/report-dialog";
import { ToastProvider } from "@/components/ui/toast-provider";
import { ApiError } from "@/lib/api/errors";

const apiRequest = vi.fn();
vi.mock("@/lib/api/client", () => ({
  apiRequest: (...args: unknown[]) => apiRequest(...args),
  isApiError: (error: unknown) => error instanceof Error && error.name === "ApiError",
}));
vi.mock("next/navigation", () => ({ usePathname: () => "/blog/posts/p1" }));

function renderDialog(isLoggedIn = true) {
  return render(
    <ToastProvider>
      <ReportDialog targetType="post" targetId="p1" isLoggedIn={isLoggedIn} />
    </ToastProvider>,
  );
}

async function openDialog() {
  await userEvent.click(screen.getByRole("button", { name: "Report" }));
  return screen.getByRole("dialog", { name: "Report this post" });
}

describe("ReportDialog", () => {
  beforeEach(() => {
    apiRequest.mockReset();
  });

  it("sends guests to login with returnTo and never calls the API", () => {
    renderDialog(false);
    expect(screen.getByRole("link", { name: "Report" })).toHaveAttribute(
      "href",
      "/login?returnTo=%2Fblog%2Fposts%2Fp1",
    );
    expect(apiRequest).not.toHaveBeenCalled();
  });

  it("blocks 'other' without details and shows the counter", async () => {
    renderDialog();
    await openDialog();
    await userEvent.selectOptions(screen.getByLabelText("Reason"), "other");
    await userEvent.click(screen.getByRole("button", { name: "Send report" }));
    expect(screen.getByText(/Details are required/)).toBeInTheDocument();
    expect(apiRequest).not.toHaveBeenCalled();

    await userEvent.type(screen.getByLabelText("Details"), "Fake");
    expect(screen.getByText("4 / 500")).toBeInTheDocument();
  });

  it("posts the report, closes and thanks the user", async () => {
    apiRequest.mockResolvedValue({ id: "r1", status: "open" });
    renderDialog();
    await openDialog();
    await userEvent.selectOptions(screen.getByLabelText("Reason"), "spam");
    await userEvent.click(screen.getByRole("button", { name: "Send report" }));

    expect(apiRequest).toHaveBeenCalledWith("/reports", {
      method: "POST",
      body: JSON.stringify({ targetType: "post", targetId: "p1", reason: "spam" }),
    });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(await screen.findByText(/report was sent/)).toBeInTheDocument();
  });

  it("explains a duplicate report (409) and stays open", async () => {
    apiRequest.mockRejectedValue(new ApiError("You have already reported this content", 409));
    renderDialog();
    await openDialog();
    await userEvent.selectOptions(screen.getByLabelText("Reason"), "harassment");
    await userEvent.click(screen.getByRole("button", { name: "Send report" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/already reported/);
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });

  it("closes on Escape and returns focus to the Report button", async () => {
    renderDialog();
    await openDialog();
    await userEvent.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Report" })).toHaveFocus();
  });
});
