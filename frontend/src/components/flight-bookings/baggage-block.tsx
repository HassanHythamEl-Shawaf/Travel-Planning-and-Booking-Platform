import { SelectField, TextField } from "@/components/ui/text-field";
import { formatMoney } from "@/lib/flight-bookings/money";
import type {
  baggageLimits,
  PassengerDraft,
  PassengerErrors,
} from "@/lib/flight-bookings/passengers";

/** FLT-19 / FLT-08: optional extra bags for one traveller, with the fee. */
export function BaggageBlock({
  index,
  passenger,
  errors,
  limits,
  currency,
  onChange,
}: {
  index: number;
  passenger: PassengerDraft;
  errors: PassengerErrors;
  limits: ReturnType<typeof baggageLimits>;
  currency: string;
  onChange: (patch: Partial<PassengerDraft>) => void;
}) {
  const id = (field: string) => `baggage-${index}-${field}`;
  const fee = passenger.extraBags * limits.pricePerBagForTrip;
  return (
    <section className="panel form-stack" role="group" aria-labelledby={id("title")}>
      <h3 id={id("title")}>
        {passenger.fullName.trim() || `Passenger ${index + 1}`} · {passenger.type}
      </h3>
      <div className="form-grid">
        <SelectField
          id={id("bags")}
          label="Extra bags"
          value={String(passenger.extraBags)}
          error={errors.extraBags}
          onChange={(e) =>
            onChange({
              extraBags: Number(e.target.value),
              ...(e.target.value === "0" && { extraBaggageWeightKg: "" }),
            })
          }
        >
          {Array.from({ length: limits.maxBags + 1 }, (_, n) => (
            <option key={n} value={n}>
              {n === 0 ? "No extra bags" : `${n} extra bag${n > 1 ? "s" : ""}`}
            </option>
          ))}
        </SelectField>
        <TextField
          id={id("weight")}
          label="Total weight (kg)"
          type="number"
          inputMode="decimal"
          min={0}
          step={0.1}
          disabled={passenger.extraBags === 0}
          value={passenger.extraBaggageWeightKg}
          error={errors.extraBaggageWeightKg}
          hint={
            passenger.extraBags > 0
              ? `Up to ${passenger.extraBags * limits.maxWeightPerBagKg} kg in total`
              : "Add a bag to enter its weight"
          }
          onChange={(e) => onChange({ extraBaggageWeightKg: e.target.value })}
        />
      </div>
      <p aria-live="polite">
        Extra baggage fee: <strong>{formatMoney(fee, currency)}</strong>
      </p>
    </section>
  );
}
