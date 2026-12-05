import { describe, expect, it } from "vitest";
import { spellFirstLevelLine } from "../wow/lib/spellbook/spellFirstLevelLine";
import { spellRankFacts } from "../wow/lib/spellbook/spellRankFacts";
import { spellsByTab } from "../wow/lib/spellbook/spellsByTab";
import type { SpellbookRank } from "../wow/types/spellbook/spellbookRank";
import type { SpellbookSpell } from "../wow/types/spellbook/spellbookSpell";

const rank = (patch: Partial<SpellbookRank>) => ({ level: 4, levelClassic: false, learnedBy: null, cost: null, ...patch }) as SpellbookRank;
const spell = (patch: Partial<SpellbookSpell>) => ({ tab: 1, firstLevel: 4, talent: null, ranks: [rank({})], ...patch }) as SpellbookSpell;
const said = (patch: Partial<SpellbookRank>) => spellRankFacts(rank(patch)).map((fact) => [fact.kind, fact.text, fact.classicDetail !== null]);

describe("what's said about a spell rank", () => {
  it("gives the level and the trainer's cost, which is Classic's", () => {
    expect(said({ learnedBy: "trainer", cost: 100 })).toEqual([
      ["level", "Level 4", false],
      ["cost", "Trainer: 1s", true],
    ]);
    expect(said({ learnedBy: "trainer", cost: 0 })[1][1]).toBe("Trainer: free");
  });

  it("marks a level only Classic gives, and says when there's none", () => {
    expect(said({ levelClassic: true })).toEqual([["level", "Level 4", true]]);
    expect(said({ level: null })).toEqual([["levelUnknown", "Level unknown", false]]);
  });

  it("gives a talent point no level, and tags a quest or a book as Classic's", () => {
    expect(said({ learnedBy: "talent" })).toEqual([["talent", "Talent point", false]]);
    expect(said({ learnedBy: "quest" })[1]).toEqual(["quest", "From a quest", true]);
    expect(said({ learnedBy: "book" })[1]).toEqual(["book", "From a book", true]);
  });
});

describe("the line under a spell's name", () => {
  it("gives the first level and how many ranks, Classic's level marked", () => {
    const ranks = [rank({ levelClassic: true }), rank({ level: 10 })];
    expect(spellFirstLevelLine(spell({ ranks }))).toEqual({ lead: "From Level 4", ranks: "2 ranks", isClassic: true });
  });

  it("sends a talent to its tree, and otherwise says the level is unknown", () => {
    expect(spellFirstLevelLine(spell({ firstLevel: null, talent: 7 })).lead).toBe("Opens in the talent tree");
    expect(spellFirstLevelLine(spell({ firstLevel: null }))).toEqual({ lead: "Level unknown", ranks: null, isClassic: false });
  });
});

describe("spells under their tabs", () => {
  it("keeps the tabs' order and leaves out empty ones", () => {
    const tabs = [
      { id: 2, name: "B" },
      { id: 3, name: "Empty" },
      { id: 1, name: "A" },
    ];
    const groups = spellsByTab(tabs, [spell({ tab: 1 }), spell({ tab: 2 })]);
    expect(groups.map((group) => [group.tab.name, group.spells.length])).toEqual([
      ["B", 1],
      ["A", 1],
    ]);
  });
});
