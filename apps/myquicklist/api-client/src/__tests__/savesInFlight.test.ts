import { describe, expect, it } from "vitest";
import { beginSave, endSave, fieldsOnlyThisSaveSet, isSaving } from "../store/savesInFlight";

describe("savesInFlight", () => {
  it("keeps a later save's fields while an earlier one is in flight, and forgets the note once all end", () => {
    const first = beginSave("n-1", new Set(["list_id", "category_status"]));
    const second = beginSave("n-1", new Set(["list_id", "category_status", "consume_tag"]));
    endSave(second);
    expect(isSaving("n-1")).toBe(true);
    expect(fieldsOnlyThisSaveSet(first)).toEqual(new Set());
    endSave(first);
    expect(isSaving("n-1")).toBe(false);
  });

  it("gives a save all its fields when no later save touched them", () => {
    const only = beginSave("n-2", new Set(["done"]));
    beginSave("n-3", new Set(["done"]));
    expect(fieldsOnlyThisSaveSet(only)).toEqual(new Set(["done"]));
  });
});
