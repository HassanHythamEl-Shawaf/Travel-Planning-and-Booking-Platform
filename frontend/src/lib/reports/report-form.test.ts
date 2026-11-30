import { describe, expect, it } from "vitest";

import { reportErrorMessage, validateReport } from "@/lib/reports/report-form";

describe("validateReport", () => {
  it("requires a reason", () => {
    expect(validateReport("", "")).toEqual({ reason: "Choose a reason." });
  });

  it("accepts a reason without details", () => {
    expect(validateReport("spam", "")).toEqual({});
  });

  it("requires details when the reason is other, ignoring spaces", () => {
    expect(validateReport("other", "   ").details).toMatch(/required/);
    expect(validateReport("other", "Fake offers")).toEqual({});
  });

  it("limits details to 500 characters", () => {
    expect(validateReport("spam", "a".repeat(500))).toEqual({});
    expect(validateReport("spam", "a".repeat(501)).details).toMatch(/500/);
  });
});

describe("reportErrorMessage", () => {
  it("explains 409, 403 and 404 and keeps other messages", () => {
    expect(reportErrorMessage(409, "x")).toMatch(/already reported/);
    expect(reportErrorMessage(403, "x")).toMatch(/your own content/);
    expect(reportErrorMessage(404, "x")).toMatch(/no longer available/);
    expect(reportErrorMessage(500, "Server down")).toBe("Server down");
  });
});
