import { describe, expect, it } from "vitest";

import { actionLabel, detailLines } from "@/lib/admin/audit";

describe("actionLabel", () => {
  it("gives every known action a readable label and handles unknown ones", () => {
    expect(actionLabel("PASSWORD_RESET_BY_ADMIN")).toBe("Password reset");
    expect(actionLabel("CONTENT_DELETED")).toBe("Content deleted");
    expect(actionLabel("SOMETHING_NEW")).toBe("Something new");
  });
});

describe("detailLines", () => {
  it("turns details into label/value pairs, flattening the snapshot and counting lists", () => {
    expect(
      detailLines({
        reportIds: ["r1", "r2"],
        snapshot: { title: "Five days in Aswan", excerpt: "Visit our shop", authorId: "u1" },
        note: "Spam link",
        alreadyHidden: false,
        reason: null,
      }),
    ).toEqual([
      ["Reports", "2"],
      ["Title", "Five days in Aswan"],
      ["Excerpt", "Visit our shop"],
      ["Author id", "u1"],
      ["Note", "Spam link"],
      ["Was already hidden", "No"],
    ]);
  });

  it("labels provider details and copes with empty input", () => {
    expect(detailLines({ providerName: "Nile Air", notifiedUsers: 4 })).toEqual([
      ["Provider", "Nile Air"],
      ["People notified", "4"],
    ]);
    expect(detailLines({})).toEqual([]);
    expect(detailLines(null)).toEqual([]);
  });

  it("shortens very long values", () => {
    const [[, value]] = detailLines({ note: "a".repeat(300) });
    expect(value).toHaveLength(118);
  });
});
