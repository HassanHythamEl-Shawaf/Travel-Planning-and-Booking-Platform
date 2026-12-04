import { formatInZone } from "@/lib/flights/format-in-zone";
import { formatMoney } from "@/lib/flight-bookings/money";
import type { FlightBookingSummary } from "@/lib/flight-bookings/types";

/** FLT-21: flights, passengers, baggage and total, as priced by the backend. */
export function BookingSummary({ summary }: { summary: FlightBookingSummary }) {
  const money = (amount: number) => formatMoney(amount, summary.currency);
  return (
    <div className="form-stack">
      {summary.segments.map((segment) => (
        <section key={segment.direction} className="panel form-stack" aria-label={`${segment.direction} flight`}>
          <h3>
            {segment.direction === "return" ? "Return" : "Outbound"} · {segment.flightNumber} · {segment.cabinCategory}
          </h3>
          <p>
            {segment.departureAirportCode} · {formatInZone(segment.departureAt, segment.departureTimeZone)}
            <br />
            {segment.arrivalAirportCode} · {formatInZone(segment.arrivalAt, segment.arrivalTimeZone)}
          </p>
          <p className="field-hint">
            Included: {segment.freeBaggageAllowance} bag(s) per passenger, up to {segment.maxWeightPerBagKg} kg each
          </p>
        </section>
      ))}

      <section className="panel form-stack" aria-label="Passengers and price">
        <h3>Passengers</h3>
        <div className="table-scroll">
          <table className="data-table">
            <thead>
              <tr>
                <th scope="col">Name</th>
                <th scope="col">Type</th>
                <th scope="col">Extra bags</th>
                <th scope="col">Fare</th>
                <th scope="col">Baggage</th>
              </tr>
            </thead>
            <tbody>
              {summary.passengers.map((p) => (
                <tr key={p.documentNumber}>
                  <td>{p.fullName}</td>
                  <td>{p.type === "Infant" ? "Infant (no seat)" : p.type}</td>
                  <td>{p.extraBags > 0 ? `${p.extraBags} (${p.extraBaggageWeightKg} kg)` : "None"}</td>
                  <td>{money(p.fare)}</td>
                  <td>{money(p.baggageFee)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <dl className="form-stack">
          <div className="field-actions"><dt>Fares</dt><dd>{money(summary.baseFare)}</dd></div>
          <div className="field-actions"><dt>Extra baggage</dt><dd>{money(summary.baggageFees)}</dd></div>
          <div className="field-actions">
            <dt><strong>Total</strong></dt>
            <dd><strong>{money(summary.totalPrice)}</strong></dd>
          </div>
        </dl>
      </section>
    </div>
  );
}
