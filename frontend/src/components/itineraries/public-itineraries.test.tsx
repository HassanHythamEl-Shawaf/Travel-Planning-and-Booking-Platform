import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { PublicItineraryActions } from "@/components/itineraries/public-itinerary-actions";
import { PublicSearchForm } from "@/components/itineraries/public-search-form";
import { ToastProvider } from "@/components/ui/toast-provider";
import { ApiError } from "@/lib/api/errors";

const apiRequest = vi.fn();
const push = vi.fn();
vi.mock("@/lib/api/client", () => ({
  apiRequest: (...args: unknown[]) => apiRequest(...args),
  isApiError: (error: unknown) => error instanceof Error && error.name === "ApiError",
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push, refresh: vi.fn() }),
  usePathname: () => "/itineraries/public/6650f1c2a1b2c3d4e5f60718",
}));
vi.mock("next/form", () => ({
  default: ({ children, ...props }: React.FormHTMLAttributes<HTMLFormElement>) => <form {...props}>{children}</form>,
}));

const ID = "6650f1c2a1b2c3d4e5f60718";
const shared = { id: ID, title: "Ten days in Egypt", author: { id: "author1", name: "Mona" } };
const me = (id: string, role: "user" | "admin" | "moderator" = "user") => ({
  id,
  name: "Viewer",
  email: "v@test",
  role,
  status: "active",
  mustChangePassword: false,
});

function renderActions() {
  return render(<ToastProvider><PublicItineraryActions itinerary={shared} /></ToastProvider>);
}

beforeEach(() => {
  apiRequest.mockReset();
  push.mockReset();
});

describe("PublicItineraryActions (ITN-21, GEN-09)", () => {
  it("sends guests to log in and come back", async () => {
    apiRequest.mockRejectedValue(new ApiError("Unauthorized", 401));
    renderActions();
    expect(await screen.findByRole("link", { name: "Log in to clone" })).toHaveAttribute(
      "href",
      `/login?returnTo=${encodeURIComponent(`/itineraries/public/${ID}`)}`,
    );
    expect(screen.getByRole("link", { name: "Report" })).toBeInTheDocument();
  });

  it("lets a traveller clone it and opens the private copy", async () => {
    apiRequest.mockImplementation((path: string) =>
      path === "/auth/me" ? Promise.resolve(me("reader1")) : Promise.resolve({ id: "copy1" }),
    );
    renderActions();
    await userEvent.click(await screen.findByRole("button", { name: "Clone to my itineraries" }));
    expect(apiRequest).toHaveBeenCalledWith(`/itineraries/${ID}/clone`, { method: "POST" });
    expect(push).toHaveBeenCalledWith("/itineraries/copy1/edit");
    expect(screen.getByRole("button", { name: "Report" })).toBeInTheDocument();
  });

  it("shows the author a link to edit, never report or clone", async () => {
    apiRequest.mockResolvedValue(me("author1"));
    renderActions();
    expect(await screen.findByRole("link", { name: "Edit it" })).toHaveAttribute("href", `/itineraries/${ID}/edit`);
    expect(screen.queryByRole("button", { name: "Report" })).not.toBeInTheDocument();
  });

  it("shows admins and moderators no buttons (the API would answer 403)", async () => {
    apiRequest.mockResolvedValue(me("admin1", "admin"));
    const { container } = renderActions();
    await vi.waitFor(() => expect(apiRequest).toHaveBeenCalled());
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
    expect(container.querySelector("a")).toBeNull();
  });
});

describe("PublicSearchForm (ITN-21)", () => {
  it("blocks a maximum below the minimum", async () => {
    render(<PublicSearchForm initial={{}} initialErrors={{}} initialCountry={null} initialCity={null} />);
    await userEvent.type(screen.getByLabelText("At least (days)"), "10");
    await userEvent.type(screen.getByLabelText("At most (days)"), "3");
    await userEvent.click(screen.getByRole("button", { name: "Search itineraries" }));
    expect(screen.getByText("The maximum can't be less than the minimum.")).toBeInTheDocument();
  });

  it("sends the chosen country and city as hidden fields", () => {
    const { container } = render(
      <PublicSearchForm
        initial={{ country: "EG", cityId: "cairo" }}
        initialErrors={{}}
        initialCountry={{ code: "EG", name: "Egypt" }}
        initialCity={{ id: "cairo", name: "Cairo" }}
      />,
    );
    expect(container.querySelector('input[type=hidden][name=country]')).toHaveValue("EG");
    expect(container.querySelector('input[type=hidden][name=cityId]')).toHaveValue("cairo");
    expect(screen.getByText("Egypt")).toBeInTheDocument();
  });
});
