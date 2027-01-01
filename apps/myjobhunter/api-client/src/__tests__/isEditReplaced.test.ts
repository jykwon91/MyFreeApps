import { describe, expect, it } from "vitest";
import { isEditReplaced } from "../utils/isEditReplaced";

describe("isEditReplaced", () => {
  it("is true when a field typed here was changed elsewhere to something else", () => {
    expect(isEditReplaced({ notes: "Mine" }, { notes: "Old" }, { notes: "Theirs" })).toBe(true);
  });

  it("is false when the field changed elsewhere wasn't touched here", () => {
    expect(isEditReplaced({ notes: "Old", title: "Mine" }, { notes: "Old", title: "Old" }, { notes: "Theirs", title: "Old" })).toBe(false);
  });

  it("is false when both sides made the same change", () => {
    expect(isEditReplaced({ notes: "Same" }, { notes: "Old" }, { notes: "Same" })).toBe(false);
  });

  it("is false when nothing changed elsewhere", () => {
    expect(isEditReplaced({ notes: "Mine" }, { notes: "Old" }, { notes: "Old" })).toBe(false);
  });
});
