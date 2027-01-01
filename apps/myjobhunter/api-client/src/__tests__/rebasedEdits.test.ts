import { describe, expect, it } from "vitest";
import { rebasedEdits } from "../utils/rebasedEdits";

describe("rebasedEdits", () => {
  it("shows what changed elsewhere and keeps what was typed everywhere else", () => {
    const base = { title: "Engineer", notes: "Met at a meetup", email: "" };
    const typed = { title: "Engineer", notes: "Met at a meetup, again", email: "ada@example.com" };
    const current = { title: "Manager", notes: "Met at a meetup", email: "" };

    expect(rebasedEdits(typed, base, current)).toEqual({ title: "Manager", notes: "Met at a meetup, again", email: "ada@example.com" });
  });

  it("puts the new value over an edit of the same field", () => {
    expect(rebasedEdits({ notes: "Mine" }, { notes: "Old" }, { notes: "Theirs" })).toEqual({ notes: "Theirs" });
  });
});
