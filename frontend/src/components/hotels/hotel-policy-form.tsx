"use client";

import { useId } from "react";

import { TextAreaField, TextField } from "@/components/ui/text-field";
import { apiRequest } from "@/lib/api/client";
import type { HotelProfile } from "@/lib/hotels/details";
import { hotelPolicyDefaults, readHotelPolicyForm, type HotelPolicyField } from "@/lib/hotels/moderator";
import { HotelEditorForm } from "./hotel-editor-form";

export function HotelPolicyForm({ hotel }: { hotel: HotelProfile }) {
  const id = useId();
  const values = hotelPolicyDefaults(hotel);

  return (
    <section className="panel form-stack" aria-labelledby={`${id}-heading`}>
      <h2 className="card-title" id={`${id}-heading`}>Hotel policies</h2>
      <HotelEditorForm
        label="Save hotel policies"
        savedMessage="Hotel policies saved."
        parse={readHotelPolicyForm}
        save={async (value) => {
          await apiRequest<HotelProfile>(`/hotels/${encodeURIComponent(hotel._id)}/policies`, {
            method: "PUT",
            body: JSON.stringify(value),
          });
        }}
      >
        {(errors) => {
          const field = (name: HotelPolicyField) => ({
            id: `${id}-${name}`, name, error: errors[name], defaultValue: values[name],
          });
          return (
            <>
              <TextField {...field("checkInTime")} label="Check-in time" type="time" required />
              <TextField {...field("checkOutTime")} label="Check-out time" type="time" required />
              <TextField
                {...field("freeCancellationHours")} label="Free cancellation cutoff (hours before check-in)"
                hint="Guests receive a full refund up to this cutoff." type="number" min={0} step="any" required
              />
              <TextField
                {...field("refundPercentageAfterDeadline")} label="Refund after cutoff (%)"
                type="number" min={0} max={100} step="any" required
              />
              <div className="col-span-full">
                <TextAreaField
                  {...field("cancellationTiers")}
                  label="Cancellation tiers (days before check-in: refund %)"
                  hint="Optional. Enter one tier per line, for example 7:100, 3:50, 1:20."
                  rows={3}
                />
              </div>
              <div className="col-span-full">
                <TextAreaField {...field("policyDescription")} label="Cancellation policy description" hint="Add any other policy details. The cutoff and refund are displayed from the fields above." rows={3} />
              </div>
              <div className="col-span-full">
                <TextAreaField {...field("houseRules")} label="House rules" hint="Enter one rule per line." rows={3} />
              </div>
            </>
          );
        }}
      </HotelEditorForm>
    </section>
  );
}
