import { TextField } from "@/components/ui/text-field";
import {
  NAME_MAX,
  TYPE_HINT,
  type PassengerDraft,
  type PassengerErrors,
} from "@/lib/flight-bookings/passengers";

/** FLT-19: one traveller's identity fields. */
export function PassengerBlock({
  index,
  passenger,
  errors,
  travelDate,
  onChange,
}: {
  index: number;
  passenger: PassengerDraft;
  errors: PassengerErrors;
  travelDate: string;
  onChange: (patch: Partial<PassengerDraft>) => void;
}) {
  const id = (field: string) => `passenger-${index}-${field}`;
  return (
    <section className="panel form-stack" role="group" aria-labelledby={id("title")}>
      <h3 id={id("title")}>
        Passenger {index + 1} · {passenger.type}
      </h3>
      <p className="field-hint">{TYPE_HINT[passenger.type]}</p>
      <TextField
        id={id("name")}
        label="Full name"
        autoComplete="name"
        maxLength={NAME_MAX}
        value={passenger.fullName}
        error={errors.fullName}
        hint="As shown on the passport or ID"
        onChange={(e) => onChange({ fullName: e.target.value })}
      />
      <div className="form-grid">
        <TextField
          id={id("dob")}
          label="Date of birth"
          type="date"
          max={travelDate}
          value={passenger.dateOfBirth}
          error={errors.dateOfBirth}
          onChange={(e) => onChange({ dateOfBirth: e.target.value })}
        />
        <TextField
          id={id("document")}
          label="Passport or ID number"
          autoComplete="off"
          maxLength={30}
          value={passenger.documentNumber}
          error={errors.documentNumber}
          onChange={(e) => onChange({ documentNumber: e.target.value })}
        />
      </div>
    </section>
  );
}
