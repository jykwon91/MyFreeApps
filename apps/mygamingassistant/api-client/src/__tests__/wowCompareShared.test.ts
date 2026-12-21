import { describe, expect, it } from "vitest";
import { COMPARE_COPY } from "../wow/data/compare/compareCopy";
import { ITEM_SEARCH_FILTER_SLOTS, MAX_HIT_PCT } from "../wow/data/compare/compareConfig";
import { breakdownAmountText, breakdownCellText, bestCellIndex, isOverHitCap } from "../wow/lib/compare/breakdownText";
import { compareHeadline } from "../wow/lib/compare/compareHeadline";
import { editedNumberCount } from "../wow/lib/compare/editedNumberCount";
import { itemSourceText } from "../wow/lib/compare/itemSourceText";
import { hitPctFromText } from "../wow/lib/compare/parseHitPct";
import { firstUnusedStat, presentStatKeys, removedStatKeys, renamedStat, statAmountText, statChoices, withoutStat } from "../wow/lib/compare/statEdits";
import { draftAfterOutsideChange, toWeaponDraft, weaponFromDraft } from "../wow/lib/compare/weaponDraft";
import { newCompareItem } from "../wow/lib/newCompareItem";
import type { BreakdownLine, ScoreRow } from "../wow/scoring/scoreTypes";
import type { CompareItem } from "../wow/types/compareItem";

function row(patch: Partial<ScoreRow>): ScoreRow {
  return { key: "strength", label: "Strength", amount: 10, countedAmount: 10, weight: 1, points: 10, ...patch };
}

function fromGameFiles(patch: Partial<CompareItem> = {}): CompareItem {
  const item = newCompareItem("Lionheart Helm", "database");
  const baseline = { armor: 565, weapon: null, stats: { strength: 18, stamina: 10 } };
  return { ...item, ...baseline, origin: { itemId: 12640, clientBuild: "1.60.1", baseline }, ...patch };
}

describe("the hit % typed in the settings", () => {
  it.each([
    ["", null],
    ["   ", null],
    ["6", 6],
    ["6.5", 6.5],
    ["0", 0],
    [String(MAX_HIT_PCT), MAX_HIT_PCT],
  ])("%j means %s", (text, expected) => expect(hitPctFromText(text)).toBe(expected));

  it.each(["-1", String(MAX_HIT_PCT + 1), "abc", "6%"])("%j changes nothing", (text) => expect(hitPctFromText(text)).toBeUndefined());
});

describe("a weapon typed in three fields", () => {
  const sword = { minDamage: 20, maxDamage: 38, speed: 2.6 };

  it("is a weapon only once damage and speed are all valid", () => {
    expect(weaponFromDraft(toWeaponDraft(sword))).toEqual(sword);
    expect(weaponFromDraft({ minDamage: 20, maxDamage: null, speed: 2.6 })).toBeNull();
    expect(weaponFromDraft({ minDamage: 20, maxDamage: 38, speed: 0 })).toBeNull();
    expect(weaponFromDraft({ minDamage: 40, maxDamage: 38, speed: 2.6 })).toBeNull();
    expect(weaponFromDraft({ minDamage: -1, maxDamage: 38, speed: 2.6 })).toBeNull();
  });

  it("keeps a half-typed draft when the weapon is still none, and follows a weapon or a reset from outside", () => {
    const halfTyped = { minDamage: 20, maxDamage: null, speed: null };
    expect(draftAfterOutsideChange(null, halfTyped)).toBe(halfTyped);
    expect(draftAfterOutsideChange(sword, halfTyped)).toEqual(toWeaponDraft(sword));
    expect(draftAfterOutsideChange(null, toWeaponDraft(sword))).toEqual({ minDamage: null, maxDamage: null, speed: null });
  });
});

describe("editing an item's stats", () => {
  const stats = { strength: 18, stamina: 10 };

  it("lists the stats an item has, in the editor's order, and offers each row its own and the unused ones", () => {
    expect(presentStatKeys(stats)).toEqual(["strength", "stamina"]);
    expect(statChoices(stats, "stamina")).toContain("stamina");
    expect(statChoices(stats, "stamina")).not.toContain("strength");
    expect(statChoices(stats, "stamina")).toContain("agility");
  });

  it("adds the first stat not yet there", () => {
    expect(firstUnusedStat(stats)).toBe("agility");
    expect(firstUnusedStat({ ...Object.fromEntries(statChoices({}, "strength").map((key) => [key, 1])) })).toBeUndefined();
  });

  it("renames a stat keeping its amount, and leaves the stats alone for the same or an unknown name", () => {
    expect(renamedStat(stats, "stamina", "agility")).toEqual({ strength: 18, agility: 10 });
    expect(renamedStat(stats, "stamina", "stamina")).toBe(stats);
    expect(renamedStat(stats, "stamina", "luck")).toBe(stats);
  });

  it("removes one without touching the original, and says what the game files had", () => {
    expect(withoutStat(stats, "strength")).toEqual({ stamina: 10 });
    expect(stats).toEqual({ strength: 18, stamina: 10 });
    expect(statAmountText("stamina", 10)).toBe("10 Stamina");
    expect(statAmountText("stamina", undefined)).toBe("no Stamina");
  });

  it("lists the baseline stats that were taken out", () => {
    expect(removedStatKeys({ strength: 18 }, new Set(["stamina", "strength"]))).toEqual(["stamina"]);
  });
});

describe("how many numbers of a game-file item were edited", () => {
  it("is 0 for an item not from the files and for one left as picked", () => {
    expect(editedNumberCount(newCompareItem("By hand"))).toBe(0);
    expect(editedNumberCount(fromGameFiles())).toBe(0);
  });

  it("counts each changed stat, the armor and the weapon", () => {
    expect(editedNumberCount(fromGameFiles({ armor: 600 }))).toBe(1);
    expect(editedNumberCount(fromGameFiles({ armor: 600, stats: { strength: 20 } }))).toBe(1 + 2);
    expect(editedNumberCount(fromGameFiles({ weapon: { minDamage: 1, maxDamage: 2, speed: 2 } }))).toBe(1);
  });
});

describe("the words about where an item came from", () => {
  it("name the source, and say so when the numbers are edited", () => {
    expect(itemSourceText(newCompareItem("By hand"))).toBe(COMPARE_COPY.sourceLabels.manual);
    expect(itemSourceText(fromGameFiles())).toBe(COMPARE_COPY.sourceLabels.database);
    expect(itemSourceText(fromGameFiles({ armor: 1 }))).toBe(COMPARE_COPY.sourceEdited);
  });
});

describe("the result's words", () => {
  it("name the winner, or a tie", () => {
    expect(compareHeadline({ winner: newCompareItem("Strong Helm") })).toBe("Strong Helm is the better pick");
    expect(compareHeadline({ winner: null })).toBe("It's a tie");
  });

  it("count the items found, closest matches included", () => {
    expect(COMPARE_COPY.searchCount(1, false)).toBe("1 item match");
    expect(COMPARE_COPY.searchCount(3, false)).toBe("3 items match");
    expect(COMPARE_COPY.searchCount(1, true)).toBe("Closest matches: 1 item");
    expect(COMPARE_COPY.clearFilters(0)).toBe("Clear filters");
    expect(COMPARE_COPY.clearFilters(4)).toBe("Clear filters (4 hidden)");
    expect(COMPARE_COPY.searchHint([])).not.toContain("like");
    expect(COMPARE_COPY.searchHint(["A", "B"])).toContain("like “A” or “B”");
  });

  it("leave the cosmetic slots out of the search's slot filter", () => {
    expect(ITEM_SEARCH_FILTER_SLOTS).not.toContain("shirt");
    expect(ITEM_SEARCH_FILTER_SLOTS).not.toContain("tabard");
    expect(ITEM_SEARCH_FILTER_SLOTS).not.toContain("other");
    expect(ITEM_SEARCH_FILTER_SLOTS).toContain("head");
  });
});

describe("a breakdown line in words", () => {
  const line = (cells: (ScoreRow | null)[]): BreakdownLine => ({ key: "strength", label: "Strength", cells, scored: true });

  it("says what each item has and what it scores, or that it isn't scored, or that it lacks the stat", () => {
    expect(breakdownCellText(null)).toBe("—");
    expect(breakdownCellText(row({ points: null, weight: null }))).toBe("+10 (not scored)");
    expect(breakdownCellText(row({ points: 12.34 }))).toBe("+10 = 12.3 pts");
  });

  it("writes a stat's amount as the item shows it, and other rows to a tenth", () => {
    expect(breakdownAmountText(row({ key: "weapon_dps", amount: 14.26 }))).toBe("14.3");
    expect(breakdownAmountText(row({ key: "crit_pct", amount: 2 }))).toBe("+2%");
  });

  it("notices hit that went past the cap", () => {
    expect(isOverHitCap(row({ amount: 10, countedAmount: 6 }))).toBe(true);
    expect(isOverHitCap(row({}))).toBe(false);
    expect(isOverHitCap(row({ amount: 10, countedAmount: 6, points: null }))).toBe(false);
  });

  it("marks the one item with the most points, and no one in a tie or with a single scorer", () => {
    expect(bestCellIndex(line([row({ points: 5 }), row({ points: 9 }), null]))).toBe(1);
    expect(bestCellIndex(line([row({ points: 9 }), row({ points: 9 })]))).toBeNull();
    expect(bestCellIndex(line([row({ points: 9 }), null]))).toBeNull();
    expect(bestCellIndex(line([row({ points: 9 }), row({ points: null })]))).toBeNull();
  });
});
