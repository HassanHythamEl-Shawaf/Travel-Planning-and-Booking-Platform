"use client";

import { useId } from "react";

import { SelectField, TextAreaField, TextField } from "@/components/ui/text-field";
import {
  readModeratorRoomForm,
  readModeratorRoomRange,
  type HotelRoomDates,
  type HotelRoomRange,
  type ModeratorHotelRoom,
  type RangeEditorField,
  type RoomEditorField,
} from "@/lib/hotels/rooms";
import { HotelEditorForm } from "./hotel-editor-form";

export function HotelRoomEditor({ room, save }: {
  room?: ModeratorHotelRoom;
  save: (value: ReturnType<typeof readModeratorRoomForm>["value"]) => Promise<void>;
}) {
  const id = useId();
  return (
    <HotelEditorForm label={room ? "Save room" : "Create room"} parse={readModeratorRoomForm} save={save}>
      {(errors) => {
        const field = (name: RoomEditorField) => ({ id: `${id}-${name}`, name, error: errors[name] });
        return (
          <>
            <TextField {...field("name")} label="Room name" defaultValue={room?.name} required />
            <TextField {...field("type")} label="Room type" defaultValue={room?.type ?? "Standard"} required />
            <TextField {...field("pricePerNight")} label="Nightly price (USD)" type="number" min="0.01" step="any" defaultValue={room?.pricePerNight} required />
            <TextField {...field("beds")} label="Beds" type="number" min={1} defaultValue={room?.beds ?? 1} required />
            <TextField {...field("maxAdults")} label="Maximum adults" type="number" min={1} defaultValue={room?.occupancy?.maxAdults ?? 1} required />
            <TextField {...field("maxChildren")} label="Maximum children" type="number" min={0} defaultValue={room?.occupancy?.maxChildren ?? 0} required />
            <div className="col-span-full">
              <TextAreaField {...field("amenities")} label="Room amenities" hint="Enter one amenity per line." rows={3} defaultValue={room?.amenities?.join("\n")} />
            </div>
          </>
        );
      }}
    </HotelEditorForm>
  );
}

export function HotelRoomRangeEditor({ range, initialDates, today, save }: {
  range?: HotelRoomRange;
  initialDates: HotelRoomDates;
  today: string;
  save: (value: ReturnType<typeof readModeratorRoomRange>["value"]) => Promise<void>;
}) {
  const id = useId();
  return (
    <HotelEditorForm
      label={range ? "Save range changes" : "Add date range"}
      parse={(form) => readModeratorRoomRange(form, today)}
      save={save}
    >
      {(errors) => {
        const field = (name: RangeEditorField) => ({ id: `${id}-${name}`, name, error: errors[name] });
        return (
          <>
            <TextField {...field("checkIn")} label="Range check-in" type="date" min={today} required defaultValue={range?.startDate.slice(0, 10) ?? initialDates.checkIn} />
            <TextField {...field("checkOut")} label="Range check-out" type="date" required defaultValue={range?.endDate.slice(0, 10) ?? initialDates.checkOut} />
            <SelectField {...field("status")} label="Range type" defaultValue={range?.status ?? "available"}>
              <option value="available">Available</option>
              <option value="maintenance">Blocked</option>
            </SelectField>
          </>
        );
      }}
    </HotelEditorForm>
  );
}
