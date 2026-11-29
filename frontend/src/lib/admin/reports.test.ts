import { describe, expect, it } from "vitest";

import { moderationRequest } from "@/lib/admin/reports";

const target = { reportId: "r1", type: "post" as const, id: "p1" };

describe("moderationRequest", () => {
  it("dismisses and hides through the report", () => {
    expect(moderationRequest("dismiss", target, "")).toEqual({
      path: "/admin/reports/r1",
      init: { method: "PATCH", body: JSON.stringify({ action: "dismiss" }) },
    });
    expect(moderationRequest("hide", target, " Spam ")).toEqual({
      path: "/admin/reports/r1",
      init: { method: "PATCH", body: JSON.stringify({ action: "hide", note: "Spam" }) },
    });
  });

  it("deletes with the note as a query parameter", () => {
    expect(moderationRequest("delete", target, "Spam link & more")).toEqual({
      path: "/admin/content/post/p1?note=Spam+link+%26+more",
      init: { method: "DELETE" },
    });
    expect(moderationRequest("delete", target, "").path).toBe("/admin/content/post/p1");
  });

  it("hides and unhides content directly when there is no report", () => {
    const direct = { type: "comment" as const, id: "c1" };
    expect(moderationRequest("hide", direct, "")).toEqual({
      path: "/admin/content/comment/c1/hide",
      init: { method: "PATCH", body: "{}" },
    });
    expect(moderationRequest("unhide", direct, "Appeal").init.body).toBe(JSON.stringify({ note: "Appeal" }));
  });
});
