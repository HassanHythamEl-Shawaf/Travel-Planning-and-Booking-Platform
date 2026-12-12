import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ReportActions } from "@/components/admin/report-actions";
import { ToastProvider } from "@/components/ui/toast-provider";
import { ApiError } from "@/lib/api/errors";

const apiRequest = vi.fn();
const refresh = vi.fn();
vi.mock("@/lib/api/client", () => ({
  apiRequest: (...args: unknown[]) => apiRequest(...args),
  isApiError: (error: unknown) => error instanceof Error && error.name === "ApiError",
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));

const target = { reportId: "r1", type: "post" as const, id: "p1" };
const renderIt = () =>
  render(<ToastProvider><ReportActions actions={["dismiss", "hide", "delete"]} target={target} /></ToastProvider>);

describe("ReportActions", () => {
  beforeEach(() => {
    apiRequest.mockReset();
    refresh.mockReset();
  });

  it("hides after confirmation and reports how many reports were resolved", async () => {
    apiRequest.mockResolvedValue({ id: "r1", status: "content_hidden", resolvedReports: 2 });
    renderIt();
    await userEvent.click(screen.getByRole("button", { name: "Hide content" }));
    expect(apiRequest).not.toHaveBeenCalled();
    await userEvent.type(screen.getByLabelText(/Internal note/), "Spam");
    await userEvent.click(screen.getByRole("dialog").querySelector("button[type=submit]") as HTMLElement);
    expect(apiRequest).toHaveBeenCalledWith("/admin/reports/r1", {
      method: "PATCH",
      body: JSON.stringify({ action: "hide", note: "Spam" }),
    });
    expect(await screen.findByText("Content hidden. 2 reports resolved.")).toBeInTheDocument();
    expect(refresh).toHaveBeenCalled();
  });

  it("warns that delete is permanent and sends DELETE", async () => {
    apiRequest.mockResolvedValue({ deleted: true, resolvedReports: 1 });
    renderIt();
    await userEvent.click(screen.getByRole("button", { name: "Delete permanently" }));
    expect(screen.getByRole("dialog")).toHaveTextContent("This cannot be undone.");
    await userEvent.click(screen.getByRole("dialog").querySelector("button[type=submit]") as HTMLElement);
    expect(apiRequest).toHaveBeenCalledWith("/admin/content/post/p1", { method: "DELETE" });
  });

  it("refreshes with a message when another admin already resolved it (409)", async () => {
    apiRequest.mockRejectedValue(new ApiError("Report is already resolved", 409));
    renderIt();
    await userEvent.click(screen.getByRole("button", { name: "Dismiss" }));
    await userEvent.click(screen.getByRole("dialog").querySelector("button[type=submit]") as HTMLElement);
    expect(await screen.findByText("Report is already resolved")).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(refresh).toHaveBeenCalled();
  });

  it("keeps the dialog open with the message for other errors", async () => {
    apiRequest.mockRejectedValue(new ApiError("Content not found", 404));
    renderIt();
    await userEvent.click(screen.getByRole("button", { name: "Hide content" }));
    await userEvent.click(screen.getByRole("dialog").querySelector("button[type=submit]") as HTMLElement);
    expect(await screen.findByRole("alert")).toHaveTextContent("Content not found");
  });
});
