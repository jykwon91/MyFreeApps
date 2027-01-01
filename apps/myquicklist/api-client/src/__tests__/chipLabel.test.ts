import { describe, expect, it } from "vitest";
import { entryChip } from "../utils/chipLabel";
import { listsById } from "../utils/listsById";
import { GROCERIES, UNSORTED, entryOf } from "./fixtures/quickListFixtures";

const LISTS = listsById([UNSORTED, GROCERIES]);

describe("entryChip", () => {
  it("says Sorting… while pending, and Still sorting once the window has passed", () => {
    expect(entryChip(entryOf(), LISTS, false)).toEqual({ label: "Sorting…", tone: "pending", action: null });
    expect(entryChip(entryOf(), LISTS, true)).toEqual({ label: "Still sorting", tone: "stalled", action: null });
  });

  it("names the list a sorted or corrected note is on", () => {
    for (const status of ["sorted", "corrected"] as const) {
      const chip = entryChip(entryOf({ category_status: status, list_id: GROCERIES.id }), LISTS, false);
      expect(chip).toEqual({ label: "Groceries", tone: "filed", action: null });
    }
  });

  it("offers an unsure guess as a one-tap confirm", () => {
    const entry = entryOf({ category_status: "failed", category_error: "low_confidence", suggested_list_id: GROCERIES.id });
    expect(entryChip(entry, LISTS, false)).toEqual({
      label: "Unsorted",
      tone: "unsorted",
      action: { kind: "confirm", listId: GROCERIES.id, label: "Groceries?", ariaLabel: "Move to Groceries" },
    });
  });

  it("asks the owner to choose when the categorizer was unsure and had no guess", () => {
    const entry = entryOf({ category_status: "failed", category_error: "low_confidence" });
    expect(entryChip(entry, LISTS, false)).toEqual({ label: "Unsorted · choose a list", tone: "unsorted", action: null });
  });

  it("says the daily limit is spent, and still offers a retry for once it resets", () => {
    const entry = entryOf({ category_status: "failed", category_error: "daily_cap_reached" });
    expect(entryChip(entry, LISTS, false)).toEqual({
      label: "Daily limit reached, try again later",
      tone: "unsorted",
      action: { kind: "retry", label: "Try sorting again" },
    });
  });

  it("offers Try sorting again for any other failure, never the error code", () => {
    const entry = entryOf({ category_status: "failed", category_error: "overloaded_error" });
    const chip = entryChip(entry, LISTS, false);
    expect(chip).toEqual({ label: "Unsorted", tone: "unsorted", action: { kind: "retry", label: "Try sorting again" } });
    expect(JSON.stringify(chip)).not.toContain("overloaded");
  });

  it("keeps the list's name for a note that failed a re-sort on a real list", () => {
    const entry = entryOf({ category_status: "failed", category_error: "rate_limit_error", list_id: GROCERIES.id });
    expect(entryChip(entry, LISTS, false).label).toBe("Groceries");
  });
});
