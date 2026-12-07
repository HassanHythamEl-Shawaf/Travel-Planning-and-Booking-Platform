import { SelectField, TextField } from "@/components/ui/text-field";
import {
  CHILD_AGES,
  limitsLabel,
  occupancyStatus,
  withChildren,
  type RoomDraft,
  type RoomErrors,
} from "@/lib/hotel-bookings/guests";
import type { AvailableRoom } from "@/lib/hotel-bookings/types";

/** HTL-16: the adults and children (with ages) staying in one room. */
export function RoomGuestsBlock({
  index,
  room,
  draft,
  errors,
  onChange,
}: {
  index: number;
  room: AvailableRoom;
  draft: RoomDraft;
  errors: RoomErrors;
  onChange: (next: RoomDraft) => void;
}) {
  const id = `room-${index}`;
  const details = [
    room.type,
    room.beds ? `${room.beds} ${room.beds === 1 ? "bed" : "beds"}` : null,
    limitsLabel(room),
  ].filter(Boolean);
  const emptyAge = draft.childrenAges.some((age) => age === "");
  const status = occupancyStatus(draft, room);

  return (
    <section className="panel form-stack" aria-labelledby={`${id}-title`}>
      <div>
        <h3 id={`${id}-title`}>
          Room {index + 1}: {room.name}
        </h3>
        <p className="field-hint">{details.join(" · ")}</p>
      </div>

      <div className="form-grid">
        <TextField
          label="Adults"
          id={`${id}-adults`}
          type="number"
          inputMode="numeric"
          min={0}
          max={room.occupancy.maxAdults}
          value={draft.adults}
          error={errors.adults}
          onChange={(event) => onChange({ ...draft, adults: event.target.value })}
        />
        <TextField
          label="Children (ages 0–17)"
          id={`${id}-children`}
          type="number"
          inputMode="numeric"
          min={0}
          max={room.occupancy.maxChildren}
          value={draft.children}
          error={errors.children}
          onChange={(event) => onChange(withChildren(draft, event.target.value))}
        />
      </div>

      {draft.childrenAges.length > 0 ? (
        <div className="form-grid">
          {draft.childrenAges.map((age, child) => (
            <SelectField
              key={child}
              label={`Child ${child + 1} age`}
              id={`${id}-age-${child}`}
              value={age}
              error={errors.ages && age === "" ? "Choose an age." : undefined}
              onChange={(event) =>
                onChange({
                  ...draft,
                  childrenAges: draft.childrenAges.map((current, i) =>
                    i === child ? event.target.value : current,
                  ),
                })
              }
            >
              <option value="">Choose age</option>
              {CHILD_AGES.map((value) => (
                <option key={value} value={value}>
                  {value === 0 ? "Under 1" : value}
                </option>
              ))}
            </SelectField>
          ))}
        </div>
      ) : null}

      {errors.ages && !emptyAge ? (
        <p className="field-error" role="alert">
          {errors.ages}
        </p>
      ) : null}

      <p className="field-hint" aria-live="polite">
        {status}
      </p>
    </section>
  );
}
