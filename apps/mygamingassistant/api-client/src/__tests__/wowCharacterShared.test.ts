import { describe, expect, it } from "vitest";
import { CHARACTER_API_BASE, CHARACTER_API_PATH } from "../wow/data/character/characterConfig";
import recipeColors from "../wow/data/character/recipeColors.json";
import recipeSpells from "../wow/data/character/recipeSpells.json";
import { skillColorKey } from "../wow/gathering/skillColorKey";
import { characterRenderUrl } from "../wow/lib/character/characterRenderUrl";
import { dungeonStatusTone } from "../wow/lib/character/characterDungeons";
import { formatSkill, groupKnownRecipes, professionsSummary, recipeGroupHeading } from "../wow/lib/character/characterProfessions";
import { characterReputationsNote, initiallyOpenReputationGroups, reputationsSummary, standingToneKey } from "../wow/lib/character/characterReputation";
import { characterTalentList, characterTalentSet, talentSetFacts, talentSplitText, talentsSummary } from "../wow/lib/character/characterTalents";
import type { CharacterProfession } from "../wow/types/character/characterProfession";
import type { Talent } from "../wow/types/talents/talent";
import type { TalentTree } from "../wow/types/talents/talentTree";

describe("the character render's address", () => {
  it("is the website's API unless the app gives its own", () => {
    expect(CHARACTER_API_PATH).toBe("/wow/characters");
    expect(CHARACTER_API_BASE).toBe("/api/wow/characters");
    expect(characterRenderUrl("test-character")).toBe("/api/wow/characters/test-character/render.png");
    expect(characterRenderUrl("test-character", `https://example.test/api${CHARACTER_API_PATH}`)).toBe(
      "https://example.test/api/wow/characters/test-character/render.png",
    );
  });
});

describe("what a colour says", () => {
  it("reads a reputation standing's tier, keeping unknown tiers in range", () => {
    expect([-1, 0, 1, 2, 3, 4, 5, 6, 7, 8].map(standingToneKey)).toEqual([
      "danger", "danger", "danger", "warning", "caution", "success", "success", "success", "success", "success",
    ]);
  });

  it("gives each skill colour its own tone", () => {
    expect((["red", "orange", "yellow", "green", "grey"] as const).map(skillColorKey)).toEqual([
      "danger", "warning", "caution", "success", "muted",
    ]);
  });
});

function talent(id: number, tier: number, column: number, ranks: number): Talent {
  return { id, name: `Talent ${id}`, tier, column, icon: id, ranks: Array<string>(ranks).fill("text"), prereqs: [], newInForever: false, classicRanks: null };
}

describe("a saved talent set as a list", () => {
  const trees: TalentTree[] = [
    { id: 1, name: "Affliction", icon: 11, talents: [talent(101, 0, 0, 2), talent(102, 0, 1, 5), talent(103, 1, 0, 3)] },
    { id: 2, name: "Demonology", icon: 12, talents: [talent(201, 0, 0, 5)] },
  ];

  it("lists each tree's picked talents in grid order, with their rank and max", () => {
    const set = characterTalentSet(trees, [{ id: 103, rank: 3 }, { id: 101, rank: 1 }]);
    expect(characterTalentList(trees, set)).toEqual([
      { name: "Affliction", icon: 11, points: 4, talents: [{ talent: trees[0].talents[0], rank: 1, maxRank: 2 }, { talent: trees[0].talents[2], rank: 3, maxRank: 3 }] },
      { name: "Demonology", icon: 12, points: 0, talents: [] },
    ]);
  });
});

describe("the professions section's summary", () => {
  const profession = (id: number, name: string, skill: number): CharacterProfession => ({ id, name, skill, max_skill: 300, recipes: [] });

  it("names each profession and its skill, main ones first", () => {
    expect(professionsSummary({ primaries: [profession(197, "Tailoring", 225), profession(333, "Enchanting", 210)], secondaries: [profession(185, "Cooking", 40)] })).toBe(
      "Tailoring 225 · Enchanting 210 · Cooking 40",
    );
  });

  it("says when there are none, or Blizzard didn't send them", () => {
    expect(professionsSummary({ primaries: [], secondaries: [] })).toBe("None learned");
    expect(professionsSummary(null)).toBe("Couldn't load");
  });
});

describe("the rules the sections share between the website and the phone", () => {
  const group = (color: "orange" | null, count: number) => ({ color, recipes: Array.from({ length: count }, (_, id) => ({ id, name: `Recipe ${id}` })) });

  it("heads a recipe group with its colour's word and count, or the label of the uncoloured one", () => {
    expect(recipeGroupHeading(group("orange", 12), "Other")).toBe("Orange · 12");
    expect(recipeGroupHeading(group(null, 2), "Known recipes")).toBe("Known recipes · 2");
    expect(formatSkill({ skill: 204, max_skill: 225 })).toBe("204 / 225");
  });

  it("opens the first reputation group only, and sums the factions without the pane's header rows", () => {
    expect([...initiallyOpenReputationGroups([{ id: 469, name: "Alliance", reputations: [] }, { id: 169, name: "Steamwheedle Cartel", reputations: [] }])]).toEqual([469]);
    expect([...initiallyOpenReputationGroups([])]).toEqual([]);
    const reputation = (id: number) => ({ id, name: `Faction ${id}`, standing: "Neutral", tier: 3, value: 0, max: 3000 });
    // 469 is the Alliance header, not a faction.
    expect(reputationsSummary([reputation(469), reputation(47), reputation(54)])).toBe("2 factions");
    expect(reputationsSummary([reputation(47)])).toBe("1 faction");
    expect(reputationsSummary([])).toBe("None met yet");
    expect(reputationsSummary(null)).toBe("Couldn't load");
    // A header sent as a row is not listed, so a character with only those has none to show: the note and the summary agree.
    expect(reputationsSummary([reputation(469)])).toBe("None met yet");
    expect(characterReputationsNote([reputation(469)])).toBe("This character hasn't met any faction yet.");
    expect(characterReputationsNote([reputation(47)])).toBeNull();
  });

  it("counts the points spent in the set in use from Blizzard's picks, so no tree has to load", () => {
    expect(talentsSummary({ groups: [{ active: false, picks: [{ id: 1, rank: 9 }] }, { active: true, picks: [{ id: 2, rank: 5 }, { id: 3, rank: 1 }] }] })).toBe("6 points spent");
    expect(talentsSummary({ groups: [{ active: true, picks: [{ id: 2, rank: 1 }] }] })).toBe("1 point spent");
    expect(talentsSummary({ groups: [] })).toBe("None spent yet");
    expect(talentsSummary({ groups: [{ active: true, picks: [] }] })).toBe("None spent yet");
    expect(talentsSummary(null)).toBe("Couldn't load");
  });

  it("gives unspent points only to the set in use, and calls a set with nothing placed empty", () => {
    const trees: TalentTree[] = [{ id: 1, name: "Affliction", icon: 11, talents: [talent(101, 0, 0, 2)] }];
    const set = characterTalentSet(trees, [{ id: 101, rank: 2 }]);
    expect(talentSetFacts(set, { active: true, picks: [] }, 20)).toEqual({ unspent: 9, empty: false });
    expect(talentSetFacts(set, { active: false, picks: [] }, 20)).toEqual({ unspent: 0, empty: false });
    const nothing = characterTalentSet(trees, []);
    expect(talentSetFacts(nothing, { active: true, picks: [] }, 5)).toEqual({ unspent: 0, empty: true });
    // A pick MGA's trees lack is a talent placed somewhere, not an empty set.
    expect(talentSetFacts(characterTalentSet(trees, [{ id: 999, rank: 1 }]), { active: true, picks: [] }, 5).empty).toBe(false);
  });

  it("says the point split as players do", () => {
    expect(talentSplitText([{ name: "Affliction", points: 28 }, { name: "Demonology", points: 0 }, { name: "Destruction", points: 23 }])).toBe("Affliction 28 · Demonology 0 · Destruction 23");
  });

  it("colours a dungeon green once done, and nothing otherwise", () => {
    expect(["done", "not-done", "untracked"].map((status) => dungeonStatusTone(status as "done"))).toEqual(["success", "muted", "muted"]);
  });

  it("colours a known recipe from its Blizzard id alone, and leaves an id with no colours uncoloured", () => {
    const colors = { "2385": [120, 160] };
    const recipes = [{ id: 2385, name: "Shoulders" }, { id: 4, name: "Disenchant" }];
    expect(groupKnownRecipes(recipes, 148, colors)).toEqual([
      { color: "green", recipes: [{ id: 2385, name: "Shoulders" }] },
      { color: null, recipes: [{ id: 4, name: "Disenchant" }] },
    ]);
    expect(groupKnownRecipes(recipes, 148, null)).toEqual([{ color: null, recipes: [{ id: 4, name: "Disenchant" }, { id: 2385, name: "Shoulders" }] }]);
  });

  it("holds the generated recipe colours to [yellow, grey] pairs for known recipe ids, with Disenchant left out", () => {
    const entries = Object.entries(recipeColors.colors);
    expect(entries.length).toBeGreaterThan(1500);
    for (const [id, skills] of entries) {
      expect(skills).toHaveLength(2);
      expect(skills[0]).toBeLessThanOrEqual(skills[1]);
      expect(recipeSpells.spells).toHaveProperty(id);
    }
    const spellOf = recipeSpells.spells as Record<string, number>;
    expect(entries.filter(([id]) => spellOf[id] === 13262)).toEqual([]);
  });
});
