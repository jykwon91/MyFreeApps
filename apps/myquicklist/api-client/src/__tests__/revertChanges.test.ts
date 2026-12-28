import { describe, expect, it } from "vitest";
import { revertChanges } from "../utils/revertChanges";
import { entryOf } from "./fixtures/quickListFixtures";

describe("revertChanges", () => {
  const before = entryOf({ done: false, consume_tag: null });
  const after = { ...before, done: true };

  it("puts back the fields the save changed", () => {
    expect(revertChanges(after, before, after).done).toBe(false);
  });

  it("leaves fields the save didn't touch, and ones a later save moved on", () => {
    const later = { ...after, consume_tag: "movie" as const, done: true };
    expect(revertChanges(later, before, after)).toMatchObject({ done: false, consume_tag: "movie" });
    const doneAgainLater = { ...before, done: false };
    expect(revertChanges(doneAgainLater, before, after).done).toBe(false);
  });
});
