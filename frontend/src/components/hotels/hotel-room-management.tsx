"use client";

import { useEffect, useId, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { DataTable, type TableColumn } from "@/components/ui/data-table";
import { EmptyState, LoadingState } from "@/components/ui/states";
import { TextField } from "@/components/ui/text-field";
import { apiRequest } from "@/lib/api/client";
import { formatMoney } from "@/lib/flight-bookings/money";
import { HOTEL_ID_PATTERN } from "@/lib/hotels/details";
import {
  initialModeratorRoomDates,
  moderatorRoomRows,
  readModeratorRoomDates,
  readModeratorRoomForm,
  readModeratorRoomRange,
  type HotelRoomDates,
  type HotelRoomRange,
  type HotelRoomStatus,
  type HotelRoomStatusResult,
  type ModeratorHotelRoom,
} from "@/lib/hotels/rooms";
import { HotelEditorForm } from "./hotel-editor-form";
import { HotelRoomEditor, HotelRoomRangeEditor } from "./hotel-room-editors";

type ReadResult<T> = { loading: true } | { loading: false; data: T } | { loading: false; error: string };
type RoomEditor =
  | { kind: "create" }
  | { kind: "edit"; room: ModeratorHotelRoom }
  | { kind: "ranges"; roomId: string; roomName: string };
type RoomAction = { kind: "deactivate" | "delete"; id: string; name: string };
type RangeRead = { draft: RoomEditor } & ({ data: HotelRoomRange[] } | { error: string });

function requestError(error: unknown) {
  return error instanceof Error ? error.message : "The request could not be completed. Try again.";
}

const statusClass: Record<HotelRoomStatus["status"], string> = {
  Available: "status-confirmed",
  Booked: "status-pending",
  Blocked: "status-cancelled",
};

const statusColumns: TableColumn<HotelRoomStatus>[] = [
  { key: "name", heading: "Room", render: ({ name }) => name },
  {
    key: "status", heading: "Status",
    render: ({ status }) => <span className={`status-badge ${statusClass[status]}`}>{status}</span>,
  },
  { key: "reference", heading: "Booking reference", render: ({ reservationReference }) => reservationReference ?? "—" },
];

export function HotelRoomManagement({ hotelId, today }: { hotelId: string; today: string }) {
  const id = useId();
  const editorHeading = useRef<HTMLHeadingElement>(null);
  const mutationLock = useRef(false);
  const [busy, setBusy] = useState(false);
  const [draft, setDraft] = useState<RoomEditor>();
  const [action, setAction] = useState<RoomAction>();
  const [notice, setNotice] = useState<{ text: string; error?: boolean }>();
  const [rangeRead, setRangeRead] = useState<RangeRead>();
  const [editingRange, setEditingRange] = useState<HotelRoomRange>();
  const [inventory, setInventory] = useState<ReadResult<ModeratorHotelRoom[]>>({ loading: true });
  const [statusQuery, setStatusQuery] = useState(() => initialModeratorRoomDates(today));
  const [statuses, setStatuses] = useState<ReadResult<HotelRoomStatusResult>>({ loading: true });
  const hotelPath = `/hotels/${encodeURIComponent(hotelId)}`;
  const roomsPath = hotelPath + "/rooms";

  useEffect(() => {
    const controller = new AbortController();
    void apiRequest<ModeratorHotelRoom[]>(roomsPath, { signal: controller.signal })
      .then((data) => {
        if (!controller.signal.aborted) setInventory({ loading: false, data });
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) setInventory({ loading: false, error: requestError(error) });
      });
    const query = new URLSearchParams({ ...statusQuery });
    void apiRequest<HotelRoomStatusResult>(`${hotelPath}/availability?${query}`, { signal: controller.signal })
      .then((data) => {
        if (!controller.signal.aborted) setStatuses({ loading: false, data });
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) setStatuses({ loading: false, error: requestError(error) });
      });
    return () => controller.abort();
  }, [hotelPath, roomsPath, statusQuery]);

  useEffect(() => {
    if (draft) editorHeading.current?.focus();
  }, [draft]);

  useEffect(() => {
    if (draft?.kind !== "ranges") return;
    const controller = new AbortController();
    const path = `${roomsPath}/${encodeURIComponent(draft.roomId)}/availability-ranges`;
    void apiRequest<HotelRoomRange[]>(path, { signal: controller.signal })
      .then((data) => {
        if (!controller.signal.aborted) setRangeRead({ draft, data });
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) setRangeRead({ draft, error: requestError(error) });
      });
    return () => controller.abort();
  }, [draft, roomsPath]);

  const activeRooms = "data" in inventory ? inventory.data : undefined;
  const statusResult = "data" in statuses ? statuses.data : undefined;
  const rows = moderatorRoomRows(activeRooms, statusResult?.rooms);
  const readForEditor = rangeRead?.draft === draft ? rangeRead : undefined;
  const currentRanges = readForEditor && "data" in readForEditor ? readForEditor.data : [];
  function openDraft(next?: RoomEditor) {
    setEditingRange(undefined);
    setNotice(undefined);
    setDraft(next);
  }

  function refreshRooms(dates?: HotelRoomDates) {
    // Read inventory and status together so the active list is current when labeling inactive rooms.
    setInventory({ loading: true });
    setStatuses({ loading: true });
    setStatusQuery((current) => ({ ...(dates ?? current) }));
  }

  async function mutate(operation: () => Promise<void>, success: string) {
    if (mutationLock.current) throw new Error("Wait for the current room change to finish.");
    mutationLock.current = true;
    setBusy(true);
    setNotice(undefined);
    try {
      await operation();
      setNotice({ text: success });
    } finally {
      mutationLock.current = false;
      setBusy(false);
    }
  }

  async function saveRoom(value: ReturnType<typeof readModeratorRoomForm>["value"]) {
    const room = draft?.kind === "edit" ? draft.room : undefined;
    await mutate(async () => {
      await apiRequest<ModeratorHotelRoom>(room ? `${roomsPath}/${encodeURIComponent(room._id)}` : roomsPath, {
        method: room ? "PATCH" : "POST",
        body: JSON.stringify(value),
      });
      setDraft(undefined);
      refreshRooms();
    }, room ? "Room updated." : "Room created.");
  }

  async function changeRoomState(roomId: string, kind: "reactivate" | RoomAction["kind"]) {
    try {
      await mutate(async () => {
        const path = `${roomsPath}/${encodeURIComponent(roomId)}`;
        if (kind === "delete") {
          const result = await apiRequest<{ deleted: boolean; roomId: string }>(path, { method: "DELETE" });
          if (!result.deleted || result.roomId !== roomId) throw new Error("The API did not confirm room deletion.");
        } else {
          await apiRequest<ModeratorHotelRoom>(path, {
            method: "PATCH", body: JSON.stringify({ isActive: kind === "reactivate" }),
          });
        }
        if ((draft?.kind === "ranges" && draft.roomId === roomId) || (draft?.kind === "edit" && draft.room._id === roomId)) {
          setEditingRange(undefined);
          setDraft(undefined);
        }
        refreshRooms();
      }, { reactivate: "Room reactivated.", deactivate: "Room deactivated.", delete: "Room deleted." }[kind]);
    } catch (error) {
      setNotice({ text: requestError(error), error: true });
    } finally {
      setAction(undefined);
    }
  }

  async function saveRange(roomId: string, value: ReturnType<typeof readModeratorRoomRange>["value"]) {
    const payload = editingRange ? {
      ...(value.checkIn !== editingRange.startDate.slice(0, 10) ? { checkIn: value.checkIn } : {}),
      ...(value.checkOut !== editingRange.endDate.slice(0, 10) ? { checkOut: value.checkOut } : {}),
      ...(value.status !== editingRange.status ? { status: value.status } : {}),
    } : value;
    if (Object.keys(payload).length === 0) {
      setNotice({ text: "No range changes to save." });
      return;
    }

    await mutate(async () => {
      const path = `${roomsPath}/${encodeURIComponent(roomId)}/availability`;
      const result = await apiRequest<HotelRoomRange>(editingRange ? `${path}/${encodeURIComponent(editingRange._id)}` : path, {
        method: editingRange ? "PATCH" : "POST", body: JSON.stringify(payload),
      });
      refreshRooms();
      if (!result || !HOTEL_ID_PATTERN.test(result._id) || result.roomId !== roomId || (editingRange && result._id !== editingRange._id)) {
        throw new Error("The API did not return a room range that can be edited. Check the room status before retrying.");
      }
      setRangeRead((previous) => {
        if (!previous || previous.draft !== draft || !("data" in previous)) return previous;
        const data = [...previous.data.filter((range) => range._id !== result._id), result]
          .sort((a, b) => a.startDate.localeCompare(b.startDate));
        return { draft: previous.draft, data };
      });
      if ((payload.checkIn !== undefined && result.startDate.slice(0, 10) !== payload.checkIn)
        || (payload.checkOut !== undefined && result.endDate.slice(0, 10) !== payload.checkOut)
        || (payload.status !== undefined && result.status !== payload.status)) {
        throw new Error("The API returned a different date range than requested. Review the saved range above.");
      }
      setEditingRange(undefined);
    }, editingRange ? "Date range updated." : "Date range created.");
  }

  return (
    <section className="form-stack" aria-labelledby={`${id}-rooms`}>
      <div>
        <h2 className="card-title" id={`${id}-rooms`}>Rooms and availability</h2>
        <Button onClick={() => openDraft({ kind: "create" })} disabled={busy}>Add room</Button>
      </div>
      {notice && (
        <p className={notice.error ? "form-alert" : "form-success"} role={notice.error ? "alert" : "status"}>{notice.text}</p>
      )}
      {draft && (
        <section className="panel form-stack" aria-labelledby={`${id}-editor`}>
          <div className="field-actions justify-between">
            <h3 ref={editorHeading} tabIndex={-1} className="card-title" id={`${id}-editor`}>
              {draft.kind === "ranges" ? `Date ranges for ${draft.roomName}` : draft.kind === "edit" ? `Edit ${draft.room.name}` : "Add a room"}
            </h3>
            <Button variant="secondary" onClick={() => openDraft()} disabled={busy}>Close editor</Button>
          </div>
          {draft.kind === "ranges" ? !readForEditor ? (
            <LoadingState label="Loading saved ranges" />
          ) : "error" in readForEditor ? (
            <div className="form-alert" role="alert">
              <p>{readForEditor.error}</p>
              <Button variant="secondary" size="small" onClick={() => openDraft({ ...draft })}>Retry saved ranges</Button>
            </div>
          ) : (
            <>
              {currentRanges.length === 0 ? <p className="field-hint">No saved ranges for this room.</p> : (
                <ul className="form-stack">
                  {currentRanges.map((range) => (
                    <li key={range._id} className="field-actions justify-between">
                      <span>{range.status === "maintenance" ? "Blocked" : "Available"} · {range.startDate.slice(0, 10)} to {range.endDate.slice(0, 10)}</span>
                      <Button
                        variant="secondary" size="small" disabled={busy}
                        aria-label={`Edit ${range.status === "maintenance" ? "blocked" : "available"} range starting ${range.startDate.slice(0, 10)}`}
                        onClick={() => setEditingRange(range)}
                      >
                        Edit range
                      </Button>
                    </li>
                  ))}
                </ul>
              )}
              {editingRange && <Button variant="ghost" onClick={() => setEditingRange(undefined)} disabled={busy}>Add another range instead</Button>}
              <HotelRoomRangeEditor
                key={editingRange
                  ? `${editingRange._id}:${editingRange.startDate}:${editingRange.endDate}:${editingRange.status}`
                  : `${draft.roomId}:new:${currentRanges.length}`}
                range={editingRange}
                initialDates={statusQuery}
                today={today}
                save={(value) => saveRange(draft.roomId, value)}
              />
            </>
          ) : (
            <HotelRoomEditor key={draft.kind === "edit" ? draft.room._id : "create"} room={draft.kind === "edit" ? draft.room : undefined} save={saveRoom} />
          )}
        </section>
      )}
      {inventory.loading ? <LoadingState label="Loading rooms" /> : (
        <>
          {"error" in inventory && (
            <div className="form-alert" role="alert">
              <p>{inventory.error}</p>
              <Button variant="secondary" size="small" onClick={() => refreshRooms()}>Retry room list</Button>
            </div>
          )}
          {rows.length === 0 && activeRooms && !statuses.loading && (
            statusResult ? (
              <EmptyState title="No rooms found" message="Add a room to begin managing hotel inventory." />
            ) : <p className="field-hint">No active rooms found. Check room status to look for inactive rooms.</p>
          )}
          {!statuses.loading && "error" in statuses && activeRooms && rows.length > 0 && (
            <p className="field-hint">Inactive rooms will appear when the status lookup is available.</p>
          )}
          <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {rows.map(({ id, name, activity, room }) => (
              <li className="panel form-stack min-w-0 break-words" key={id}>
                <div>
                  <h3 className="card-title">{name}</h3>
                  <span className={`status-badge ${activity === "Active" ? "status-confirmed" : "status-cancelled"}`}>{activity}</span>
                </div>
                {room ? (
                  <div className="text-sm">
                    <p>{room.type} · {room.beds} {room.beds === 1 ? "bed" : "beds"}</p>
                    <p>{formatMoney(room.pricePerNight, "USD")} per night</p>
                    <p>Occupancy limits: {room.occupancy?.maxAdults ?? 0} adults, {room.occupancy?.maxChildren ?? 0} children</p>
                    {room.amenities?.length ? <p>{room.amenities.join(", ")}</p> : null}
                  </div>
                ) : (
                  <p className="field-hint">{activity === "Inactive" ? "Reactivate this room to load its profile details." : "Room details unavailable."}</p>
                )}
                {activeRooms && (
                  <div className="field-actions">
                    {room && <Button variant="secondary" size="small" disabled={busy} onClick={() => openDraft({ kind: "edit", room })}>Edit room</Button>}
                    <Button variant="secondary" size="small" disabled={busy} onClick={() => openDraft({ kind: "ranges", roomId: id, roomName: name })}>Manage dates</Button>
                    {activity === "Active" ? (
                      <Button variant="ghost" size="small" disabled={busy} onClick={() => setAction({ kind: "deactivate", id, name })}>Deactivate</Button>
                    ) : (
                      <Button variant="ghost" size="small" disabled={busy} onClick={() => void changeRoomState(id, "reactivate")}>Reactivate</Button>
                    )}
                    <Button variant="danger" size="small" disabled={busy} onClick={() => setAction({ kind: "delete", id, name })}>Delete room</Button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        </>
      )}
      <section className="panel form-stack" aria-labelledby={`${id}-status`}>
        <h3 className="card-title" id={`${id}-status`}>Room status by date</h3>
        <HotelEditorForm
          label="Check room status" pendingLabel="Checking…"
          parse={(form) => readModeratorRoomDates(form, today)}
          save={async (dates) => refreshRooms(dates)}
        >
          {(errors) => (
            <>
              <TextField id={`${id}-status-start`} name="checkIn" label="Status check-in" type="date" min={today} required defaultValue={statusQuery.checkIn} error={errors.checkIn} />
              <TextField id={`${id}-status-end`} name="checkOut" label="Status check-out" type="date" required defaultValue={statusQuery.checkOut} error={errors.checkOut} />
            </>
          )}
        </HotelEditorForm>
        {statuses.loading ? <LoadingState label="Checking room status" /> : "error" in statuses ? (
          <p className="form-alert" role="alert">{statuses.error}</p>
        ) : (
          <>
            <p className="field-hint">Status for {statuses.data.startDate} to {statuses.data.endDate}</p>
            <DataTable columns={statusColumns} rows={statuses.data.rooms} rowKey={(room) => room.roomId} emptyMessage="No rooms to show for this range." />
          </>
        )}
      </section>
      <ConfirmDialog
        open={action !== undefined}
        title={action?.kind === "delete" ? `Delete ${action.name}?` : `Deactivate ${action?.name}?`}
        message={action?.kind === "delete"
          ? "This permanently removes the room. The backend only allows deletion if the room has never been reserved or scheduled."
          : "Travelers will no longer see this room in availability results. A room with overlapping reservations may be rejected."}
        confirmLabel={action?.kind === "delete" ? "Confirm deletion" : "Confirm deactivation"}
        cancelLabel="Keep room"
        busy={busy}
        onCancel={() => setAction(undefined)}
        onConfirm={() => { if (action) void changeRoomState(action.id, action.kind); }}
      />
    </section>
  );
}
