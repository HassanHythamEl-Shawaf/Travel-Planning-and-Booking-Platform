import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { apiRequest } from "@/lib/api/client";
import { ApiError } from "@/lib/api/errors";
import type { HotelRoomRange, HotelRoomStatus, ModeratorHotelRoom } from "@/lib/hotels/rooms";
import { HotelRoomManagement } from "./hotel-room-management";

vi.mock("@/lib/api/client", () => ({ apiRequest: vi.fn() }));

const hotelId = "65f1c2e9b1e8a0012a4b7c10";
const roomId = "65f1c2e9b1e8a0012a4b7c11";
const otherId = "65f1c2e9b1e8a0012a4b7c12";
const inactiveId = "65f1c2e9b1e8a0012a4b7c13";
const newId = "65f1c2e9b1e8a0012a4b7c14";
const rangeId = "65f1c2e9b1e8a0012a4b7c15";
const today = "2099-12-06";
const base = `/hotels/${hotelId}`;
const bedroom: ModeratorHotelRoom = {
  _id: roomId, hotelId, name: "Double", type: "Standard", beds: 2, pricePerNight: 80,
  occupancy: { maxAdults: 2, maxChildren: 0 }, amenities: ["Balcony"], isActive: true,
};

let rooms: ModeratorHotelRoom[];
let range: HotelRoomRange | undefined;
let deleteConflict: boolean;
let deactivateConflict: boolean;
let rangeConflict: boolean;
let rangeReadError: boolean;
let statusError: boolean;

function roomCard(name: string) {
  return within(screen.getByRole("heading", { name }).closest("li")!);
}

function requestPayload(body: BodyInit | null | undefined) {
  if (typeof body !== "string") throw new Error("Expected a JSON body");
  return JSON.parse(body);
}

function methodCount(method: string) {
  return vi.mocked(apiRequest).mock.calls.filter(([, init]) => init?.method === method).length;
}

async function loadDashboard() {
  const view = render(<HotelRoomManagement hotelId={hotelId} today={today} />);
  await screen.findByRole("heading", { name: "Double" });
  await screen.findByRole("heading", { name: "Old room" });
  return view;
}

beforeEach(() => {
  rooms = [
    bedroom,
    { ...bedroom, _id: otherId, name: "Booked room" },
    { ...bedroom, _id: inactiveId, name: "Old room", isActive: false },
  ];
  range = undefined;
  deleteConflict = false;
  deactivateConflict = false;
  rangeConflict = false;
  rangeReadError = false;
  statusError = false;
  vi.mocked(apiRequest).mockReset();
  vi.mocked(apiRequest).mockImplementation(async (path, init) => {
    const url = new URL(path, "https://example.test");
    const method = init?.method ?? "GET";
    if (path === `${base}/rooms` && method === "GET") return rooms.filter((room) => room.isActive !== false);
    if (url.pathname.endsWith("/availability-ranges") && method === "GET") {
      if (rangeReadError) throw new ApiError("Could not load saved ranges", 503);
      return range && path === `${base}/rooms/${range.roomId}/availability-ranges` ? [range] : [];
    }
    if (url.pathname === `${base}/availability` && method === "GET") {
      if (statusError) throw new ApiError("Room status could not be loaded", 503);
      const statuses: HotelRoomStatus[] = rooms.map((room) => ({
        roomId: room._id, name: room.name,
        status: room._id === otherId ? "Booked" : room.isActive === false || range?.status === "maintenance" && range.roomId === room._id ? "Blocked" : "Available",
        reservationReference: room._id === otherId ? "HTL-123" : null,
      }));
      return { hotelId, startDate: url.searchParams.get("checkIn"), endDate: url.searchParams.get("checkOut"), rooms: statuses };
    }
    if (path === `${base}/rooms` && method === "POST") {
      const created = { ...requestPayload(init?.body), _id: newId, isActive: true, hotelId };
      rooms = [...rooms, created];
      return created;
    }
    if (path === `${base}/rooms/${roomId}/availability` && method === "POST"
        || path === `${base}/rooms/${roomId}/availability/${rangeId}` && method === "PATCH") {
      if (rangeConflict) throw new ApiError("Room date ranges cannot overlap", 409);
      const { checkIn, checkOut, status } = requestPayload(init?.body);
      range = {
        _id: rangeId, roomId,
        startDate: checkIn === undefined ? range!.startDate : `${checkIn}T00:00:00.000Z`,
        endDate: checkOut === undefined ? range!.endDate : `${checkOut}T00:00:00.000Z`,
        status: status ?? range!.status,
      };
      return range;
    }
    const matched = rooms.find((room) => path === `${base}/rooms/${room._id}`);
    if (matched && method === "PATCH") {
      const update = requestPayload(init?.body);
      if (update.isActive === false && deactivateConflict) throw new ApiError("Cannot deactivate room while a reservation overlaps it.", 409);
      const patched = { ...matched, ...update };
      rooms = rooms.map((room) => room._id === matched._id ? patched : room);
      return patched;
    }
    if (matched && method === "DELETE") {
      if (deleteConflict) throw new ApiError("A room can only be deleted if it has never been reserved or scheduled.", 409);
      rooms = rooms.filter((room) => room._id !== matched._id);
      return { deleted: true, roomId: matched._id };
    }
    throw new Error(`Unexpected request: ${method} ${path}`);
  });
});

describe("hotel room management", () => {
  it("shows the initial reads and the empty inventory and status states", async () => {
    rooms = [];
    render(<HotelRoomManagement hotelId={hotelId} today={today} />);
    expect(screen.getByText(/Loading rooms/)).toBeInTheDocument();
    expect(screen.getByText(/Checking room status/)).toBeInTheDocument();
    expect(await screen.findByRole("heading", { name: "No rooms found" })).toBeInTheDocument();
    expect(screen.getByText("No rooms to show for this range.")).toBeInTheDocument();
  });

  it("validates creation and edits the room through the assigned hotel's endpoints", async () => {
    const user = userEvent.setup();
    await loadDashboard();
    await user.click(screen.getByRole("button", { name: "Add room" }));
    await user.click(screen.getByRole("button", { name: "Create room" }));
    expect(screen.getByLabelText("Room name")).toHaveAccessibleDescription("Enter the room name.");
    expect(methodCount("POST")).toBe(0);
    await user.type(screen.getByLabelText("Room name"), "Suite");
    await user.type(screen.getByLabelText("Nightly price (USD)"), "110.50");
    await user.click(screen.getByRole("button", { name: "Create room" }));
    expect(await screen.findByText("Room created.")).toBeInTheDocument();
    await screen.findByRole("heading", { name: "Suite" });
    const created = vi.mocked(apiRequest).mock.calls.find(([, init]) => init?.method === "POST");
    expect(created?.[0]).toBe(`${base}/rooms`);
    expect(requestPayload(created?.[1]?.body)).toMatchObject({ name: "Suite", pricePerNight: 110.5, occupancy: { maxAdults: 1, maxChildren: 0 } });

    await user.click(roomCard("Double").getByRole("button", { name: "Edit room" }));
    await user.clear(screen.getByLabelText("Maximum adults"));
    await user.type(screen.getByLabelText("Maximum adults"), "3");
    await user.click(screen.getByRole("button", { name: "Save room" }));
    expect(await screen.findByText("Room updated.")).toBeInTheDocument();
    const patched = vi.mocked(apiRequest).mock.calls.find(([, init]) => init?.method === "PATCH");
    expect(patched?.[0]).toBe(`${base}/rooms/${roomId}`);
    expect(requestPayload(patched?.[1]?.body).occupancy).toEqual({ maxAdults: 3, maxChildren: 0 });
  });

  it("handles deactivation, reactivation and deletion through the backend with confirmations and conflicts", async () => {
    const user = userEvent.setup();
    await loadDashboard();
    expect(roomCard("Old room").getByText("Inactive", { exact: true })).toBeInTheDocument();
    expect(roomCard("Old room").queryByRole("button", { name: "Edit room" })).not.toBeInTheDocument();

    await user.click(roomCard("Double").getByRole("button", { name: "Deactivate" }));
    expect(screen.getByRole("alertdialog")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Keep room" }));
    expect(methodCount("PATCH")).toBe(0);
    deactivateConflict = true;
    await user.click(roomCard("Double").getByRole("button", { name: "Deactivate" }));
    await user.click(screen.getByRole("button", { name: "Confirm deactivation" }));
    expect(await screen.findByText("Cannot deactivate room while a reservation overlaps it.")).toBeInTheDocument();
    expect(roomCard("Double").getByText("Active", { exact: true })).toBeInTheDocument();
    deactivateConflict = false;
    await user.click(roomCard("Double").getByRole("button", { name: "Deactivate" }));
    await user.click(screen.getByRole("button", { name: "Confirm deactivation" }));
    await waitFor(() => expect(roomCard("Double").getByText("Inactive", { exact: true })).toBeInTheDocument());
    await user.click(roomCard("Double").getByRole("button", { name: "Reactivate" }));
    await waitFor(() => expect(roomCard("Double").getByText("Active", { exact: true })).toBeInTheDocument());

    deleteConflict = true;
    await user.click(roomCard("Old room").getByRole("button", { name: "Delete room" }));
    await user.click(screen.getByRole("button", { name: "Confirm deletion" }));
    expect(await screen.findByText("A room can only be deleted if it has never been reserved or scheduled.")).toBeInTheDocument();
    deleteConflict = false;
    await user.click(roomCard("Old room").getByRole("button", { name: "Delete room" }));
    await user.click(screen.getByRole("button", { name: "Confirm deletion" }));
    expect(await screen.findByText("Room deleted.")).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole("heading", { name: "Old room" })).not.toBeInTheDocument());
  });

  it("loads a saved range after remount and edits its dates using the persisted ID", async () => {
    const user = userEvent.setup();
    const { unmount } = await loadDashboard();
    await user.click(roomCard("Double").getByRole("button", { name: "Manage dates" }));
    const end = await screen.findByLabelText("Range check-out");
    expect(screen.getByText("No saved ranges for this room.")).toBeInTheDocument();
    fireEvent.change(end, { target: { value: today } });
    await user.click(screen.getByRole("button", { name: "Add date range" }));
    expect(end).toHaveAccessibleDescription("Check-out must be after check-in.");
    expect(methodCount("POST")).toBe(0);

    fireEvent.change(end, { target: { value: "2099-12-09" } });
    await user.click(screen.getByRole("button", { name: "Add date range" }));
    await screen.findByRole("button", { name: /Edit available range/ });
    expect(vi.mocked(apiRequest)).toHaveBeenCalledWith(`${base}/rooms/${roomId}/availability`, {
      method: "POST", body: JSON.stringify({ checkIn: today, checkOut: "2099-12-09", status: "available" }),
    });
    unmount();
    const reopened = await loadDashboard();
    await user.click(roomCard("Double").getByRole("button", { name: "Manage dates" }));
    expect(vi.mocked(apiRequest)).toHaveBeenCalledWith(`${base}/rooms/${roomId}/availability-ranges`, { signal: expect.any(AbortSignal) });
    await user.click(await screen.findByRole("button", { name: /Edit available range/ }));
    expect(screen.getByLabelText("Range check-out")).toHaveValue("2099-12-09");
    fireEvent.change(screen.getByLabelText("Range check-in"), { target: { value: "2099-12-07" } });
    fireEvent.change(screen.getByLabelText("Range check-out"), { target: { value: "2099-12-10" } });
    await user.selectOptions(screen.getByLabelText("Range type"), "maintenance");
    rangeConflict = true;
    await user.click(screen.getByRole("button", { name: "Save range changes" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Room date ranges cannot overlap");
    rangeConflict = false;
    await user.click(screen.getByRole("button", { name: "Save range changes" }));
    expect(await screen.findByRole("button", { name: /Edit blocked range/ })).toBeInTheDocument();
    expect(vi.mocked(apiRequest)).toHaveBeenCalledWith(`${base}/rooms/${roomId}/availability/${rangeId}`, {
      method: "PATCH", body: JSON.stringify({ checkIn: "2099-12-07", checkOut: "2099-12-10", status: "maintenance" }),
    });
    reopened.unmount();
    await loadDashboard();
    await user.click(roomCard("Double").getByRole("button", { name: "Manage dates" }));
    await user.click(await screen.findByRole("button", { name: "Edit blocked range starting 2099-12-07" }));
    expect(screen.getByLabelText("Range check-in")).toHaveValue("2099-12-07");
    expect(screen.getByLabelText("Range check-out")).toHaveValue("2099-12-10");
  });

  it.each([
    { label: "status", field: "Range type", value: "maintenance", payload: { status: "maintenance" }, expectedEnd: "2099-12-10", expectedStatus: "Blocked" },
    { label: "checkout", field: "Range check-out", value: "2099-12-11", payload: { checkOut: "2099-12-11" }, expectedEnd: "2099-12-11", expectedStatus: "Available" },
  ])("only patches $label when another moderator changed the dates after the editor opened", async ({ field, value, payload, expectedEnd, expectedStatus }) => {
    const user = userEvent.setup();
    range = { _id: rangeId, roomId, startDate: "2099-12-06", endDate: "2099-12-09", status: "available" };
    await loadDashboard();
    await user.click(roomCard("Double").getByRole("button", { name: "Manage dates" }));
    await user.click(await screen.findByRole("button", { name: /Edit available range/ }));
    range = { ...range, startDate: "2099-12-07", endDate: "2099-12-10" };

    fireEvent.change(screen.getByLabelText(field), { target: { value } });
    await user.click(screen.getByRole("button", { name: "Save range changes" }));

    expect(await screen.findByText("Date range updated.")).toBeInTheDocument();
    expect(vi.mocked(apiRequest)).toHaveBeenCalledWith(`${base}/rooms/${roomId}/availability/${rangeId}`, {
      method: "PATCH", body: JSON.stringify(payload),
    });
    expect(screen.getByText(`${expectedStatus} · 2099-12-07 to ${expectedEnd}`)).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("shows a list error and retries the selected room", async () => {
    const user = userEvent.setup();
    await loadDashboard();
    rangeReadError = true;
    await user.click(roomCard("Double").getByRole("button", { name: "Manage dates" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Could not load saved ranges");

    rangeReadError = false;
    await user.click(screen.getByRole("button", { name: "Retry saved ranges" }));
    expect(await screen.findByText("No saved ranges for this room.")).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("ignores a late response after opening another room's range editor", async () => {
    const user = userEvent.setup();
    await loadDashboard();
    let finish!: (ranges: HotelRoomRange[]) => void;
    let signal: AbortSignal | null | undefined;
    vi.mocked(apiRequest).mockImplementationOnce((_path, init) => {
      signal = init?.signal;
      return new Promise((resolve) => { finish = resolve; });
    });
    await user.click(roomCard("Double").getByRole("button", { name: "Manage dates" }));
    expect(screen.getByText(/Loading saved ranges/)).toBeInTheDocument();
    range = { _id: rangeId, roomId: otherId, startDate: "2099-12-10", endDate: "2099-12-12", status: "maintenance" };
    await user.click(roomCard("Booked room").getByRole("button", { name: "Manage dates" }));
    const editor = screen.getByRole("region", { name: "Date ranges for Booked room" });
    await within(editor).findByRole("button", { name: "Edit blocked range starting 2099-12-10" });
    expect(signal?.aborted).toBe(true);

    await act(async () => { finish([{ ...range!, roomId, startDate: "2099-12-07", status: "available" }]); });
    expect(within(editor).getByRole("button", { name: "Edit blocked range starting 2099-12-10" })).toBeInTheDocument();
    expect(within(editor).queryByRole("button", { name: /Edit available range/ })).not.toBeInTheDocument();
  });

  it("loads status for the selected range and recovers from a status lookup error", async () => {
    const user = userEvent.setup();
    await loadDashboard();
    expect(screen.getByRole("table")).toHaveTextContent("HTL-123");
    expect(screen.getByRole("table")).toHaveTextContent("Available");
    expect(screen.getByRole("table")).toHaveTextContent("Booked");
    expect(screen.getByRole("table")).toHaveTextContent("Blocked");

    fireEvent.change(screen.getByLabelText("Status check-out"), { target: { value: "2099-12-10" } });
    statusError = true;
    await user.click(screen.getByRole("button", { name: "Check room status" }));
    expect(await screen.findByText("Room status could not be loaded")).toBeInTheDocument();
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
    statusError = false;
    await user.click(screen.getByRole("button", { name: "Check room status" }));
    expect(await screen.findByText("Status for 2099-12-06 to 2099-12-10")).toBeInTheDocument();
    expect(vi.mocked(apiRequest)).toHaveBeenCalledWith(`${base}/availability?checkIn=${today}&checkOut=2099-12-10`, expect.anything());
  });

  it("shows the actual saved range when an update returns success without applying the requested dates", async () => {
    const user = userEvent.setup();
    await loadDashboard();
    await user.click(roomCard("Double").getByRole("button", { name: "Manage dates" }));
    fireEvent.change(await screen.findByLabelText("Range check-out"), { target: { value: "2099-12-09" } });
    await user.click(screen.getByRole("button", { name: "Add date range" }));
    await user.click(await screen.findByRole("button", { name: /Edit available range/ }));

    range = { ...range!, startDate: "2099-12-07T00:00:00.000Z" };
    vi.mocked(apiRequest).mockResolvedValueOnce(range);
    fireEvent.change(screen.getByLabelText("Range check-out"), { target: { value: "2099-12-10" } });
    await user.click(screen.getByRole("button", { name: "Save range changes" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("The API returned a different date range than requested.");
    expect(screen.getByText(/Available · 2099-12-07 to 2099-12-09/)).toBeInTheDocument();
    expect(screen.getByLabelText("Range check-out")).toHaveValue("2099-12-10");
    expect(screen.queryByText("Date range updated.")).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Save range changes" }));
    expect(await screen.findByText("Date range updated.")).toBeInTheDocument();
    const attempts = vi.mocked(apiRequest).mock.calls.filter(([, init]) => init?.method === "PATCH");
    expect(attempts.map(([, init]) => requestPayload(init?.body))).toEqual([
      { checkOut: "2099-12-10" }, { checkOut: "2099-12-10" },
    ]);
  });

  it("refreshes active inventory with a status check before classifying newly added rooms", async () => {
    const user = userEvent.setup();
    await loadDashboard();
    rooms = [...rooms, { ...bedroom, _id: newId, name: "New active room" }];
    await user.click(screen.getByRole("button", { name: "Check room status" }));
    await screen.findByRole("heading", { name: "New active room" });
    expect(roomCard("New active room").getByText("Active", { exact: true })).toBeInTheDocument();
    expect(roomCard("New active room").getByRole("button", { name: "Edit room" })).toBeInTheDocument();
  });
});
