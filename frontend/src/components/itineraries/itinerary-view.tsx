import Image from "next/image";

import { EmptyState } from "@/components/ui/states";
import { API_BASE_URL } from "@/lib/api/config";
import { TRANSPORT_MODE_OPTIONS } from "@/lib/itineraries/entries";
import { countryNames, formatDay } from "@/lib/itineraries/form";
import {
  BUDGET_LINES,
  CATEGORY_LABELS,
  LINE_LABELS,
  conversionNote,
  convertedText,
  formatAmounts,
  formatMoney,
} from "@/lib/itineraries/money";
import type { BudgetSummary, Itinerary, Totals } from "@/lib/itineraries/types";

export function imageSrc(url: string): string {
  return url.startsWith("http") ? url : new URL(url, API_BASE_URL).toString();
}

/** A total in its own currencies, plus the converted value when there is one. */
export function TotalText({ totals, budget }: { totals: Totals; budget: BudgetSummary }) {
  const converted = convertedText(totals, budget);
  return (
    <span>
      {formatAmounts(totals)}
      {converted ? <span className="text-[var(--ink-soft)]"> ≈ {converted}</span> : null}
    </span>
  );
}

/** ITN-18: the rate date, or a clear message when no rates are available. */
export function ConversionNotice({ budget }: { budget: BudgetSummary }) {
  const note = conversionNote(budget);
  if (note) return <p className="field-hint">{note}</p>;
  if (budget.conversionError) {
    return (
      <p className="form-alert" role="status">
        Amounts are shown in their own currencies only: exchange rates are unavailable right
        now ({budget.conversionError}). Please try again later.
      </p>
    );
  }
  return null;
}

/** ITN-14: totals by category, by day and overall, converted (ITN-18). */
export function BudgetSummaryPanel({ budget }: { budget: BudgetSummary }) {
  return (
    <section className="panel form-stack" aria-labelledby="budget-heading">
      <h2 id="budget-heading" className="card-title">Budget</h2>
      <ConversionNotice budget={budget} />
      <div className="table-scroll">
        <table className="data-table">
          <caption className="visually-hidden">Budget by category</caption>
          <thead>
            <tr><th scope="col">Category</th><th scope="col">Amount</th></tr>
          </thead>
          <tbody>
            {BUDGET_LINES.map((line) => (
              <tr key={line}>
                <th scope="row">{LINE_LABELS[line]}</th>
                <td><TotalText totals={budget.byCategory[line]} budget={budget} /></td>
              </tr>
            ))}
            <tr>
              <th scope="row">Total</th>
              <td><strong><TotalText totals={budget.total} budget={budget} /></strong></td>
            </tr>
          </tbody>
        </table>
      </div>
      {budget.byDay.length > 0 ? (
        <div className="table-scroll">
          <table className="data-table">
            <caption className="visually-hidden">Budget by day</caption>
            <thead>
              <tr><th scope="col">Day</th><th scope="col">Date</th><th scope="col">Total</th></tr>
            </thead>
            <tbody>
              {budget.byDay.map((day) => (
                <tr key={day.dayId}>
                  <th scope="row">Day {day.dayNumber}</th>
                  <td>{formatDay(day.date)}</td>
                  <td><TotalText totals={day.total} budget={budget} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
    </section>
  );
}

/** The itinerary header facts: dates, days, countries, author, clone credit. */
export function ItineraryFacts({ itinerary }: { itinerary: Itinerary }) {
  return (
    <dl className="grid gap-x-6 gap-y-2 sm:grid-cols-2 text-sm">
      <div><dt className="field-label">Dates</dt><dd>{formatDay(itinerary.startDate)}{itinerary.endDate ? ` – ${formatDay(itinerary.endDate)}` : ""}</dd></div>
      <div><dt className="field-label">Days</dt><dd>{itinerary.dayCount}</dd></div>
      <div><dt className="field-label">Countries</dt><dd>{countryNames(itinerary.countries)}</dd></div>
      <div><dt className="field-label">Author</dt><dd>{itinerary.author.name}</dd></div>
      {itinerary.clonedFrom ? (
        <div className="sm:col-span-2">
          <dt className="field-label">Based on</dt>
          <dd>An itinerary by {itinerary.clonedFrom.author.name}</dd>
        </div>
      ) : null}
    </dl>
  );
}

/**
 * Read-only itinerary (ITN-03, ITN-21): city groups, days with activities
 * and budget entries, intercity transport and the budget summary.
 */
export function ItineraryView({ itinerary }: { itinerary: Itinerary }) {
  const { budget } = itinerary;
  if (itinerary.days.length === 0) {
    return (
      <EmptyState
        title="No days yet"
        message="This itinerary has no days planned yet."
      />
    );
  }

  return (
    <div className="form-stack">
      {itinerary.cityGroups.map((group) => {
        const days = itinerary.days.filter(
          (d) => d.dayNumber >= group.firstDayNumber && d.dayNumber <= group.lastDayNumber,
        );
        return (
          <section className="panel form-stack" key={`${group.cityId}-${group.firstDayNumber}`}>
            <header className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="card-title">
                {group.cityName ?? group.cityId}
                <span className="text-[var(--ink-soft)] text-sm font-normal">
                  {" "}· {group.dayCount} day{group.dayCount === 1 ? "" : "s"}
                </span>
              </h2>
              <p className="text-sm">Subtotal: <TotalText totals={group.subtotal} budget={budget} /></p>
            </header>
            {days.map((day) => {
              const transport = itinerary.transportEntries.filter((t) => t.dayId === day.id);
              return (
                <article className="form-stack border-t border-[var(--line)] pt-4" key={day.id}>
                  <h3 className="font-semibold">
                    Day {day.dayNumber} · {formatDay(day.date)}
                  </h3>
                  {day.notes ? <p className="whitespace-pre-line">{day.notes}</p> : null}
                  {day.activities.length > 0 ? (
                    <ul className="grid gap-3">
                      {day.activities.map((activity) => (
                        <li key={activity.id} className="grid gap-1">
                          <p>
                            {activity.time ? <strong>{activity.time} </strong> : null}
                            {activity.name}
                            {activity.cost !== null && activity.currency
                              ? ` · ${formatMoney(activity.cost, activity.currency)}`
                              : ""}
                          </p>
                          {activity.description ? (
                            <p className="text-sm text-[var(--ink-soft)] whitespace-pre-line">{activity.description}</p>
                          ) : null}
                          {activity.images.length > 0 ? (
                            <ul className="image-grid">
                              {activity.images.map((image) => (
                                <li className="image-card" key={image.imageId}>
                                  <Image src={imageSrc(image.url)} alt={`Photo of ${activity.name}`} width={400} height={300} unoptimized />
                                </li>
                              ))}
                            </ul>
                          ) : null}
                        </li>
                      ))}
                    </ul>
                  ) : null}
                  {day.budgetEntries.length > 0 ? (
                    <ul className="text-sm text-[var(--ink-soft)]">
                      {day.budgetEntries.map((entry) => (
                        <li key={entry.id}>
                          {CATEGORY_LABELS[entry.category]}: {formatMoney(entry.amount, entry.currency)}
                          {entry.note ? ` · ${entry.note}` : ""}
                        </li>
                      ))}
                    </ul>
                  ) : null}
                  {transport.length > 0 ? (
                    <ul className="text-sm text-[var(--ink-soft)]">
                      {transport.map((entry) => (
                        <li key={entry.id}>
                          {TRANSPORT_MODE_OPTIONS.find((m) => m.value === entry.mode)?.label ?? entry.mode} from{" "}
                          {entry.fromCityName ?? entry.fromCityId} to{" "}
                          {entry.toCityName ?? entry.toCityId}: {formatMoney(entry.amount, entry.currency)}
                          {entry.note ? ` · ${entry.note}` : ""}
                        </li>
                      ))}
                    </ul>
                  ) : null}
                  {day.activities.length === 0 &&
                  day.budgetEntries.length === 0 &&
                  transport.length === 0 &&
                  !day.notes ? (
                    <p className="field-hint">Nothing planned for this day yet.</p>
                  ) : null}
                </article>
              );
            })}
          </section>
        );
      })}
      <BudgetSummaryPanel budget={budget} />
    </div>
  );
}
