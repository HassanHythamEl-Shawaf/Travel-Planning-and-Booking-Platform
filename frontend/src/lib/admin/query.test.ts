import { describe, expect, it } from "vitest";

import { apiQuery, formatDate, formatDateRange, formatMoney, pageParam, param } from "@/lib/admin/query";

describe("admin query helpers", () => {
  it("reads the first, trimmed value of a search param", () => {
    expect(param({ search: " sara " }, "search")).toBe("sara");
    expect(param({ role: ["user", "admin"] }, "role")).toBe("user");
    expect(param({}, "status")).toBe("");
  });

  it("turns invalid pages into page 1", () => {
    expect(pageParam({ page: "3" })).toBe(3);
    for (const bad of ["0", "-2", "abc", "1.5", undefined]) expect(pageParam({ page: bad })).toBe(1);
  });

  it("drops empty filters, adds page only above 1 and never sends limit", () => {
    expect(apiQuery({ search: "a b", role: "", status: "active" }, 2)).toBe("?search=a+b&status=active&page=2");
    expect(apiQuery({ role: "" }, 1)).toBe("");
    expect(apiQuery({ search: "x" })).not.toContain("limit");
  });

  it("formats dates and shows a dash for missing ones", () => {
    expect(formatDate("2026-11-29T10:00:00Z")).toBe("29 Nov 2026");
    expect(formatDate(null)).toBe("—");
  });
});

describe("booking formatters", () => {
  it("formats money and shows a dash when parts are missing", () => {
    expect(formatMoney(4200, "EGP")).toMatch(/4,200\.00/);
    expect(formatMoney(null, "EGP")).toBe("—");
    expect(formatMoney(10, null)).toBe("—");
  });
  it("formats a date range, a single date or a dash", () => {
    expect(formatDateRange("2027-01-01T00:00:00Z", "2027-01-08T00:00:00Z")).toBe("1 Jan 2027 → 8 Jan 2027");
    expect(formatDateRange("2027-01-01T00:00:00Z", null)).toBe("1 Jan 2027");
    expect(formatDateRange(null, null)).toBe("—");
  });
});
