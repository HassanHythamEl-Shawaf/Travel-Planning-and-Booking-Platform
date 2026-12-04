import type { BudgetCategory, BudgetLine, BudgetSummary, Totals } from "./types";

export const CATEGORY_LABELS: Record<BudgetCategory, string> = {
  food: "Food",
  accommodation: "Accommodation",
  in_city_transport: "In-city transport",
  activities: "Activities",
};

export const LINE_LABELS: Record<BudgetLine, string> = {
  ...CATEGORY_LABELS,
  intercity_transport: "Intercity transport",
};

export const BUDGET_LINES: BudgetLine[] = [
  "food",
  "accommodation",
  "in_city_transport",
  "activities",
  "intercity_transport",
];

/** 1250.5, "EGP" → "1,250.50 EGP" (fixed format, same on server and browser). */
export function formatMoney(amount: number, currency: string): string {
  const [whole, cents] = Math.abs(amount).toFixed(2).split(".");
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return `${amount < 0 ? "-" : ""}${grouped}.${cents} ${currency}`;
}

/** "120.00 EGP + 30.00 USD", or "—" when there is nothing. */
export function formatAmounts(totals: Totals): string {
  return totals.amounts.length
    ? totals.amounts.map((m) => formatMoney(m.amount, m.currency)).join(" + ")
    : "—";
}

/**
 * The ITN-18 converted value of a total, or null when the budget was not
 * converted (no rates) or the total is empty.
 */
export function convertedText(totals: Totals, budget: BudgetSummary): string | null {
  const currency = budget.conversion?.currency;
  if (!currency || totals.converted == null || totals.amounts.length === 0) return null;
  // A total already in the display currency only would repeat itself.
  if (totals.amounts.length === 1 && totals.amounts[0].currency === currency) return null;
  return formatMoney(totals.converted, currency);
}

/** "Converted to USD at the rates of 2026-12-04." (ITN-18: show the rate date). */
export function conversionNote(budget: BudgetSummary): string | null {
  const conversion = budget.conversion;
  if (conversion) {
    return `Converted to ${conversion.currency} at the exchange rates of ${conversion.rateDate}${
      conversion.usingCachedRates
        ? " (the rate service is unavailable right now, so the last saved rates are used)"
        : ""
    }.`;
  }
  return null;
}
