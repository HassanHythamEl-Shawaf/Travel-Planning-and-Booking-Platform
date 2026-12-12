import { describe, expect, it } from "vitest";

import { parseAmount, validateActivity, validateEntry } from "./entries";

describe("parseAmount", () => {
  it("accepts 0 or more with at most 2 decimals", () => {
    expect(parseAmount("0")).toEqual({ value: 0 });
    expect(parseAmount("12.5")).toEqual({ value: 12.5 });
    expect(parseAmount(" 99.99 ")).toEqual({ value: 99.99 });
  });

  it("rejects empty, negative, too precise and too large amounts", () => {
    expect(parseAmount("").error).toBe("Enter an amount.");
    expect(parseAmount("-1").error).toMatch(/0 or more/);
    expect(parseAmount("1.234").error).toMatch(/2 decimals/);
    expect(parseAmount("abc").error).toBeDefined();
    expect(parseAmount("100000001").error).toMatch(/too large/);
  });
});

describe("validateActivity (ITN-10)", () => {
  const base = { name: "Egyptian Museum", description: "", time: "", cost: "", currency: "" };

  it("needs only a name; time, cost and currency are optional", () => {
    expect(validateActivity(base).body).toEqual({
      name: "Egyptian Museum",
      description: "",
      time: null,
      cost: null,
      currency: null,
    });
  });

  it("sends cost and currency together", () => {
    expect(validateActivity({ ...base, cost: "450", currency: "EGP" }).body).toMatchObject({
      cost: 450,
      currency: "EGP",
    });
    expect(validateActivity({ ...base, cost: "450" }).errors.currency).toBeDefined();
    expect(validateActivity({ ...base, currency: "EGP" }).errors.cost).toBeDefined();
  });

  it("checks the name, the time and the description length", () => {
    expect(validateActivity({ ...base, name: " " }).errors.name).toBeDefined();
    expect(validateActivity({ ...base, time: "9:30" }).errors.time).toBeDefined();
    expect(validateActivity({ ...base, time: "21:45" }).errors.time).toBeUndefined();
    expect(validateActivity({ ...base, description: "x".repeat(1001) }).errors.description).toBeDefined();
  });
});

describe("validateEntry (ITN-14, ITN-16)", () => {
  it("needs an amount and a currency; the note is optional", () => {
    expect(validateEntry({ amount: "350", currency: "EGP", note: "" })).toEqual({ errors: {}, amount: 350 });
    const { errors } = validateEntry({ amount: "", currency: "", note: "x".repeat(201) });
    expect(Object.keys(errors).sort()).toEqual(["amount", "currency", "note"]);
  });
});
