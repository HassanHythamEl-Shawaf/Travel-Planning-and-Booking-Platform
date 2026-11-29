import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { CreateModeratorForm } from "@/components/admin/create-moderator-form";
import { ToastProvider } from "@/components/ui/toast-provider";
import { ApiError } from "@/lib/api/errors";

const apiRequest = vi.fn();
const push = vi.fn();
vi.mock("@/lib/api/client", () => ({
  apiRequest: (...args: unknown[]) => apiRequest(...args),
  isApiError: (error: unknown) => error instanceof Error && error.name === "ApiError",
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push, refresh: vi.fn() }) }));

const providers = [
  { id: "a1", type: "airline" as const, name: "Nile Air", isActive: true },
  { id: "a2", type: "airline" as const, name: "Zed Air", isActive: false },
  { id: "h1", type: "hotel" as const, name: "Nile View", isActive: true },
];
const renderIt = () => render(<ToastProvider><CreateModeratorForm providers={providers} /></ToastProvider>);

async function fillModerator() {
  await userEvent.type(screen.getByLabelText("Full name"), "Yara Moderator");
  await userEvent.type(screen.getByLabelText("Email"), "yara@x.test");
  await userEvent.type(screen.getByLabelText("Temporary password"), "Temp-1");
}

describe("CreateModeratorForm", () => {
  beforeEach(() => {
    apiRequest.mockReset();
    push.mockReset();
  });

  it("lists only active providers of the chosen type", async () => {
    renderIt();
    const select = screen.getByLabelText("Airline");
    expect(select).toHaveTextContent("Nile Air");
    expect(select).not.toHaveTextContent("Zed Air");
    await userEvent.click(screen.getByRole("button", { name: "Hotel" }));
    expect(screen.getByLabelText("Hotel")).toHaveTextContent("Nile View");
  });

  it("requires a provider and valid fields before calling the API", async () => {
    renderIt();
    await userEvent.click(screen.getByRole("button", { name: "Create moderator" }));
    expect(screen.getByText("Choose or create the provider first.")).toBeInTheDocument();
    expect(screen.getByText("Enter a valid email address.")).toBeInTheDocument();
    expect(apiRequest).not.toHaveBeenCalled();
  });

  it("creates the moderator for an existing airline and goes to the moderators list", async () => {
    apiRequest.mockResolvedValue({ id: "m1" });
    renderIt();
    await userEvent.selectOptions(screen.getByLabelText("Airline"), "a1");
    await fillModerator();
    await userEvent.click(screen.getByRole("button", { name: "Create moderator" }));
    expect(apiRequest).toHaveBeenCalledWith("/admin/moderators", {
      method: "POST",
      body: JSON.stringify({ name: "Yara Moderator", email: "yara@x.test", temporaryPassword: "Temp-1", providerType: "airline", providerId: "a1" }),
    });
    expect(push).toHaveBeenCalledWith("/admin/accounts?role=moderator");
  });

  it("keeps a newly created airline when the moderator step fails, so a retry creates no second airline", async () => {
    apiRequest.mockImplementation((path: string) => {
      if (path === "/airlines") return Promise.resolve({ id: "new1", name: "Blue Air", code: "BA", logoUrl: null, isActive: true });
      return Promise.reject(new ApiError("Email is already registered", 409));
    });
    renderIt();
    await userEvent.click(screen.getByRole("button", { name: "+ Create a new airline" }));
    await userEvent.type(screen.getByLabelText("Airline name"), "Blue Air");
    await userEvent.type(screen.getByLabelText("Airline code"), "BA");
    await userEvent.click(screen.getByRole("button", { name: "Create airline" }));
    expect(await screen.findByText("Linked to Blue Air (airline).")).toBeInTheDocument();

    await fillModerator();
    await userEvent.click(screen.getByRole("button", { name: "Create moderator" }));
    expect(await screen.findByText("Email is already registered")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Create moderator" }));
    expect(apiRequest.mock.calls.filter(([path]) => path === "/airlines")).toHaveLength(1);
    expect(screen.getByText("Linked to Blue Air (airline).")).toBeInTheDocument();
  });
});

describe("CreateModeratorForm after a page refresh", () => {
  it("lists a newly created airline once even when the server list already has it", async () => {
    apiRequest.mockResolvedValue({ id: "a1", name: "Nile Air", code: "NA", logoUrl: null, isActive: true });
    renderIt();
    await userEvent.click(screen.getByRole("button", { name: "+ Create a new airline" }));
    await userEvent.type(screen.getByLabelText("Airline name"), "Nile Air");
    await userEvent.type(screen.getByLabelText("Airline code"), "NA");
    await userEvent.click(screen.getByRole("button", { name: "Create airline" }));
    await screen.findByText("Linked to Nile Air (airline).");
    expect(screen.getAllByRole("option", { name: "Nile Air" })).toHaveLength(1);
  });
});
