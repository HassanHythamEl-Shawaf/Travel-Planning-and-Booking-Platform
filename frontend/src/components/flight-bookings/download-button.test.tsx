import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { DownloadButton } from "@/components/flight-bookings/download-button";
import { moderatorFlightBookingsHref, passengerExportPath } from "@/lib/flight-bookings/routes";

describe("passenger CSV export (FLT-29)", () => {
  const fetchMock = vi.fn();
  let saved: string[] = [];

  beforeEach(() => {
    fetchMock.mockReset();
    saved = [];
    vi.stubGlobal("fetch", fetchMock);
    URL.createObjectURL = vi.fn(() => "blob:csv");
    URL.revokeObjectURL = vi.fn();
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) {
      saved.push(this.download);
    });
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  function renderExport() {
    render(
      <DownloadButton
        path={passengerExportPath("f1")}
        fileName="passengers-NA101.csv"
        label="Export passenger list (CSV)"
        busyLabel="Preparing CSV…"
      />,
    );
  }

  it("points at the moderator routes from Yahia's dashboard hand-off", () => {
    expect(moderatorFlightBookingsHref("f1")).toBe("/moderator/flights/f1/bookings");
    expect(passengerExportPath("f1")).toBe("/flights/f1/passengers/export");
  });

  it("saves the CSV under the flight's name", async () => {
    fetchMock.mockResolvedValue(new Response("bookingReference,passengers\n", { status: 200 }));
    renderExport();

    await userEvent.click(screen.getByRole("button", { name: "Export passenger list (CSV)" }));

    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringMatching(/\/flights\/f1\/passengers\/export$/),
      expect.objectContaining({ credentials: "include" }),
    );
    expect(saved).toEqual(["passengers-NA101.csv"]);
  });

  it("refreshes an expired session once, then retries", async () => {
    fetchMock
      .mockResolvedValueOnce(new Response(null, { status: 401 }))
      .mockResolvedValueOnce(new Response(null, { status: 200 }))
      .mockResolvedValueOnce(new Response("csv", { status: 200 }));
    renderExport();

    await userEvent.click(screen.getByRole("button", { name: "Export passenger list (CSV)" }));

    expect(fetchMock.mock.calls[1][0]).toMatch(/\/auth\/refresh$/);
    expect(saved).toHaveLength(1);
  });

  it("shows the backend message when the moderator may not export", async () => {
    fetchMock.mockResolvedValue(Response.json({ message: "You can only manage your assigned airline" }, { status: 403 }));
    renderExport();

    await userEvent.click(screen.getByRole("button", { name: "Export passenger list (CSV)" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("You can only manage your assigned airline");
    expect(saved).toHaveLength(0);
  });
});
