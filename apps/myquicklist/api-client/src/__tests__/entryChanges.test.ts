import { describe, expect, it } from "vitest";
import { entryMatches, openCountDeltas, optimisticEntry, staysListed, withChanges } from "../utils/entryChanges";
import { listsById } from "../utils/listsById";
import { APPS, GROCERIES, UNSORTED, WATCH, entryOf } from "./fixtures/quickListFixtures";

const LISTS = listsById([UNSORTED, GROCERIES, WATCH, APPS]);

describe("withChanges", () => {
  it("makes a move the owner's decision and drops the categorizer's guess", () => {
    const entry = entryOf({ category_status: "failed", category_error: "low_confidence", suggested_list_id: GROCERIES.id });
    const moved = withChanges(entry, { list_id: GROCERIES.id }, LISTS);
    expect(moved).toMatchObject({
      list_id: GROCERIES.id,
      category_status: "corrected",
      category_error: null,
      suggested_list_id: null,
    });
  });

  it("confirms the current list of a note still waiting on the categorizer", () => {
    const kept = withChanges(entryOf({ category_status: "failed" }), { list_id: UNSORTED.id }, LISTS);
    expect(kept.category_status).toBe("corrected");
  });

  it("leaves a settled note alone when its own list is named again", () => {
    const entry = entryOf({ category_status: "sorted", list_id: APPS.id });
    expect(withChanges(entry, { list_id: APPS.id }, LISTS).category_status).toBe("sorted");
  });

  it("drops the tag when a note leaves a watch-and-listen list, and ignores a tag elsewhere", () => {
    const podcast = entryOf({ category_status: "sorted", list_id: WATCH.id, consume_tag: "podcast" });
    expect(withChanges(podcast, { list_id: APPS.id }, LISTS).consume_tag).toBeNull();
    expect(withChanges(podcast, { consume_tag: "movie" }, LISTS).consume_tag).toBe("movie");
    expect(withChanges(podcast, { consume_tag: null }, LISTS).consume_tag).toBeNull();
    const plain = entryOf({ category_status: "sorted", list_id: APPS.id });
    expect(withChanges(plain, { consume_tag: "movie" }, LISTS).consume_tag).toBeNull();
  });

  it("toggles done without touching anything else", () => {
    const entry = entryOf({ category_status: "sorted", list_id: GROCERIES.id });
    expect(withChanges(entry, { done: true }, LISTS)).toEqual({ ...entry, done: true });
  });
});

describe("entryMatches", () => {
  const entry = entryOf({ list_id: GROCERIES.id, text: "Oat Milk" });

  it("checks the list, done and a case-blind search", () => {
    expect(entryMatches(entry, { listId: GROCERIES.id, done: false })).toBe(true);
    expect(entryMatches(entry, { listId: APPS.id })).toBe(false);
    expect(entryMatches(entry, { done: true })).toBe(false);
    expect(entryMatches(entry, { q: " milk " })).toBe(true);
    expect(entryMatches(entry, { q: "bread" })).toBe(false);
  });
});

describe("staysListed", () => {
  it("keeps a just-ticked note in the open listing but drops one moved to another list", () => {
    const ticked = entryOf({ list_id: GROCERIES.id, done: true });
    expect(staysListed(ticked, { listId: GROCERIES.id, done: false })).toBe(true);
    expect(staysListed({ ...ticked, list_id: APPS.id }, { listId: GROCERIES.id, done: false })).toBe(false);
  });
});

describe("openCountDeltas", () => {
  it("moves an open note's count from one list to the other", () => {
    const before = entryOf({ list_id: UNSORTED.id });
    expect(openCountDeltas(before, { ...before, list_id: GROCERIES.id })).toEqual({ [UNSORTED.id]: -1, [GROCERIES.id]: 1 });
  });

  it("takes a note that is now done off its list's count, and puts an undone one back", () => {
    const open = entryOf({ list_id: GROCERIES.id });
    expect(openCountDeltas(open, { ...open, done: true })).toEqual({ [GROCERIES.id]: -1 });
    expect(openCountDeltas({ ...open, done: true }, open)).toEqual({ [GROCERIES.id]: 1 });
  });
});

describe("optimisticEntry", () => {
  it("shows a pending note on Unsorted under its client id", () => {
    const shown = optimisticEntry({ text: " eggs ", client_id: "c-9", captured_at: "2026-12-27T11:00:00Z" }, UNSORTED.id);
    expect(shown).toMatchObject({ id: "unsaved:c-9", client_id: "c-9", text: "eggs", list_id: UNSORTED.id, category_status: "pending" });
  });
});
