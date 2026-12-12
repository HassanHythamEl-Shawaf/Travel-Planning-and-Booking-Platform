import { describe, expect, it } from "vitest";

import { conversionNote, convertedText, formatAmounts, formatMoney } from "./money";
import type { BudgetSummary } from "./types";

const empty = { amounts: [] };
const budget = (conversion: BudgetSummary["conversion"]): BudgetSummary => ({
  byCategory: {
    food: empty,
    accommodation: empty,
    in_city_transport: empty,
    activities: empty,
    intercity_transport: empty,
  },
  byDay: [],
  total: empty,
  conversion,
});

describe("money formatting (ITN-14, ITN-18)", () => {
  it("formats amounts with two decimals and thousands separators", () => {
    expect(formatMoney(1250.5, "EGP")).toBe("1,250.50 EGP");
    expect(formatMoney(0, "USD")).toBe("0.00 USD");
    expect(formatMoney(1234567.891, "JOD")).toBe("1,234,567.89 JOD");
  });

  it("keeps currencies apart in a total", () => {
    expect(
      formatAmounts({ amounts: [{ currency: "EGP", amount: 120 }, { currency: "USD", amount: 30 }] }),
    ).toBe("120.00 EGP + 30.00 USD");
    expect(formatAmounts(empty)).toBe("—");
  });

  it("shows the converted total only when it adds something", () => {
    const usd = budget({ currency: "USD", rateDate: "2026-12-04", usingCachedRates: false });
    expect(convertedText({ amounts: [{ currency: "EGP", amount: 400 }], converted: 10 }, usd)).toBe("10.00 USD");
    expect(convertedText({ amounts: [{ currency: "USD", amount: 10 }], converted: 10 }, usd)).toBeNull();
    expect(convertedText({ amounts: [{ currency: "EGP", amount: 400 }], converted: null }, budget(null))).toBeNull();
  });

  it("states the rate date and when cached rates are used", () => {
    expect(conversionNote(budget({ currency: "USD", rateDate: "2026-12-04", usingCachedRates: false }))).toBe(
      "Converted to USD at the exchange rates of 2026-12-04.",
    );
    expect(conversionNote(budget({ currency: "EGP", rateDate: "2026-12-03", usingCachedRates: true }))).toMatch(
      /last saved rates/,
    );
    expect(conversionNote(budget(null))).toBeNull();
  });
});
