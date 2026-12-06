"use client";

import { useId, useState } from "react";

import { TextAreaField, TextField } from "@/components/ui/text-field";
import { apiRequest } from "@/lib/api/client";
import type { HotelProfile } from "@/lib/hotels/details";
import { readHotelProfileForm, type HotelProfileField } from "@/lib/hotels/moderator";
import { HotelEditorForm } from "./hotel-editor-form";
import { HotelPhotoManager } from "./hotel-photo-manager";

export function HotelProfileForm({ hotel, onSaved }: {
  hotel?: HotelProfile;
  onSaved?: (hotel: HotelProfile) => void;
}) {
  const id = useId();
  const [saved, setSaved] = useState<HotelProfile>();
  const current = saved ?? hotel;
  const editMode = hotel !== undefined;

  if (!editMode && saved) {
    return <p className="form-success" role="status">Created {saved.name}.</p>;
  }

  return (
    <section className="panel form-stack" aria-labelledby={`${id}-heading`}>
      <h2 className="card-title" id={`${id}-heading`}>{editMode ? "Hotel profile" : "Create hotel"}</h2>
      <HotelEditorForm
        label={editMode ? "Save hotel profile" : "Create hotel"}
        savedMessage="Hotel profile saved."
        parse={readHotelProfileForm}
        save={async (value) => {
          const result = await apiRequest<HotelProfile>(editMode ? `/hotels/${encodeURIComponent(hotel._id)}` : "/hotels", {
            method: editMode ? "PATCH" : "POST",
            body: JSON.stringify(value),
          });
          setSaved(result);
          onSaved?.(result);
        }}
      >
        {(errors) => {
          const field = (name: HotelProfileField) => ({ id: `${id}-${name}`, name, error: errors[name] });
          return (
            <>
              <TextField {...field("name")} label="Hotel name" defaultValue={current?.name} required />
              <TextField {...field("starClass")} label="Star classification" type="number" step="any" min={1} max={5} defaultValue={current?.starClass} />
              <div className="col-span-full">
                <TextField {...field("address")} label="Street address" defaultValue={current?.address} required />
              </div>
              <TextField {...field("city")} label="City" defaultValue={current?.city} required />
              <TextField {...field("country")} label="Country" defaultValue={current?.country} required />
              <div className="col-span-full">
                <TextAreaField {...field("description")} label="Hotel description" defaultValue={current?.description} rows={4} required />
              </div>
              <div className="col-span-full">
                <TextAreaField {...field("amenities")} label="Amenities" hint="Enter one amenity per line." defaultValue={current?.amenities?.join("\n")} rows={3} />
              </div>
            </>
          );
        }}
      </HotelEditorForm>
      {hotel && <HotelPhotoManager hotel={hotel} />}
    </section>
  );
}
