import { describe, expect, it } from "vitest";

import { moderatorErrorField, validateModerator } from "@/lib/admin/moderator-form";

const ok = { name: "Yara", email: "yara@x.test", temporaryPassword: "Temp-1" };

describe("validateModerator", () => {
  it("accepts a complete form", () => {
    expect(validateModerator(ok, "p1")).toEqual({});
  });
  it("checks every field and the provider", () => {
    const errors = validateModerator({ name: " Y ", email: "nope", temporaryPassword: "" }, "");
    expect(Object.keys(errors).sort()).toEqual(["email", "name", "provider", "temporaryPassword"]);
  });
  it("limits name to 100 and password to 128 characters", () => {
    expect(validateModerator({ ...ok, name: "a".repeat(101) }, "p1").name).toBeDefined();
    expect(validateModerator({ ...ok, temporaryPassword: "a".repeat(129) }, "p1").temporaryPassword).toBeDefined();
  });
});

describe("moderatorErrorField", () => {
  it("maps backend messages to fields", () => {
    expect(moderatorErrorField("Email is already registered")).toBe("email");
    expect(moderatorErrorField("Airline not found")).toBe("provider");
    expect(moderatorErrorField("Hotel is deactivated")).toBe("provider");
    expect(moderatorErrorField("Internal error")).toBeUndefined();
  });
});
