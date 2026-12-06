import { validateHotelStayDates } from "./search";
import type { HotelEditorErrors } from "./moderator";

export interface ModeratorHotelRoom {
  _id: string;
  hotelId: string;
  name: string;
  type: string;
  beds: number;
  pricePerNight: number;
  occupancy?: { maxAdults?: number; maxChildren?: number };
  amenities?: string[];
  isActive?: boolean;
}

export interface HotelRoomDates {
  checkIn: string;
  checkOut: string;
}

export interface HotelRoomStatus {
  roomId: string;
  name: string;
  status: "Available" | "Booked" | "Blocked";
  reservationReference: string | null;
}

export interface HotelRoomStatusResult {
  hotelId: string;
  startDate: string;
  endDate: string;
  rooms: HotelRoomStatus[];
}

export type AvailabilityKind = "available" | "maintenance";

/** Records returned by the range POST and PATCH endpoints. */
export interface HotelRoomRange {
  _id: string;
  roomId: string;
  startDate: string;
  endDate: string;
  status: AvailabilityKind;
}

export type RoomEditorField = "name" | "type" | "beds" | "pricePerNight" | "maxAdults" | "maxChildren" | "amenities";
export type RangeEditorField = keyof HotelRoomDates | "status";

function fieldValue(form: FormData, name: string) {
  return String(form.get(name) ?? "").trim();
}

function numericValue(form: FormData, name: string) {
  const value = fieldValue(form, name);
  return value ? Number(value) : Number.NaN;
}

export function readModeratorRoomForm(form: FormData) {
  const name = fieldValue(form, "name");
  const type = fieldValue(form, "type");
  const beds = numericValue(form, "beds");
  const pricePerNight = numericValue(form, "pricePerNight");
  const maxAdults = numericValue(form, "maxAdults");
  const maxChildren = numericValue(form, "maxChildren");
  const amenities = fieldValue(form, "amenities").split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  const errors: HotelEditorErrors<RoomEditorField> = {};

  if (!name) errors.name = "Enter the room name.";
  if (!type) errors.type = "Enter the room type.";
  if (!Number.isSafeInteger(beds) || beds < 1) errors.beds = "Enter at least one bed as a whole number.";
  if (!Number.isFinite(pricePerNight) || pricePerNight < 0.01) errors.pricePerNight = "Enter a nightly price of at least $0.01.";
  if (!Number.isSafeInteger(maxAdults) || maxAdults < 1) errors.maxAdults = "Enter at least one adult as a whole number.";
  if (!Number.isSafeInteger(maxChildren) || maxChildren < 0) errors.maxChildren = "Enter a whole number of children (0 or more).";

  return {
    value: { name, type, beds, pricePerNight, occupancy: { maxAdults, maxChildren }, amenities },
    errors,
  };
}

export function readModeratorRoomDates(form: FormData, today: string) {
  const value = { checkIn: fieldValue(form, "checkIn"), checkOut: fieldValue(form, "checkOut") };
  return { value, errors: validateHotelStayDates(value, today) };
}

export function readModeratorRoomRange(form: FormData, today: string) {
  const { value: dates, errors: dateErrors } = readModeratorRoomDates(form, today);
  const errors: HotelEditorErrors<RangeEditorField> = { ...dateErrors };
  const input = fieldValue(form, "status");
  if (input !== "available" && input !== "maintenance") errors.status = "Choose an availability status.";
  const status: AvailabilityKind = input === "maintenance" ? "maintenance" : "available";
  return { value: { ...dates, status }, errors };
}

export function initialModeratorRoomDates(today: string): HotelRoomDates {
  const end = new Date(`${today}T00:00:00.000Z`);
  end.setUTCDate(end.getUTCDate() + 1);
  return { checkIn: today, checkOut: end.toISOString().slice(0, 10) };
}

export interface ModeratorRoomRow {
  id: string;
  name: string;
  activity: "Active" | "Inactive" | "Unknown";
  room?: ModeratorHotelRoom;
}

/** The active inventory carries details. Status rows provide inactive room IDs and names. */
export function moderatorRoomRows(activeRooms?: ModeratorHotelRoom[], statusRows?: HotelRoomStatus[]) {
  const rows = new Map<string, ModeratorRoomRow>();
  for (const room of activeRooms ?? []) {
    rows.set(room._id, { id: room._id, name: room.name, activity: room.isActive === false ? "Inactive" : "Active", room });
  }
  for (const { roomId, name } of statusRows ?? []) {
    if (!rows.has(roomId)) rows.set(roomId, { id: roomId, name, activity: activeRooms ? "Inactive" : "Unknown" });
  }
  return [...rows.values()].sort((a, b) => a.name.localeCompare(b.name));
}
