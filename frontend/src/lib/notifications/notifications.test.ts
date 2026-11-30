import { describe, expect, it } from "vitest";

import { badgeText, timeAgo } from "@/lib/notifications/notifications";

describe("badgeText", () => {
  it("hides at 0, shows 1 to 9, caps at 9+", () => {
    expect(badgeText(0)).toBe("");
    expect(badgeText(1)).toBe("1");
    expect(badgeText(9)).toBe("9");
    expect(badgeText(10)).toBe("9+");
    expect(badgeText(250)).toBe("9+");
  });
});

describe("timeAgo", () => {
  const now = new Date("2026-11-29T12:00:00Z");
  it("uses short relative times, then the date", () => {
    expect(timeAgo("2026-11-29T11:59:40Z", now)).toBe("just now");
    expect(timeAgo("2026-11-29T11:55:00Z", now)).toBe("5 min ago");
    expect(timeAgo("2026-11-29T09:00:00Z", now)).toBe("3 h ago");
    expect(timeAgo("2026-11-27T12:00:00Z", now)).toBe("2 d ago");
    expect(timeAgo("2026-10-01T12:00:00Z", now)).toBe("1 Oct 2026");
  });
});
