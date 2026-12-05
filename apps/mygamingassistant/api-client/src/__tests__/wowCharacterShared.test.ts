import { describe, expect, it } from "vitest";
import { CHARACTER_API_BASE, CHARACTER_API_PATH } from "../wow/data/character/characterConfig";
import { skillColorKey } from "../wow/gathering/skillColorKey";
import { characterRenderUrl } from "../wow/lib/character/characterRenderUrl";
import { professionsSummary } from "../wow/lib/character/characterProfessions";
import { standingToneKey } from "../wow/lib/character/characterReputation";
import { characterTalentList, characterTalentSet } from "../wow/lib/character/characterTalents";
import type { CharacterProfession } from "../wow/types/character/characterProfession";
import type { Talent } from "../wow/types/talents/talent";
import type { TalentTree } from "../wow/types/talents/talentTree";

describe("the character render's address", () => {
  it("is the website's API unless the app gives its own", () => {
    expect(CHARACTER_API_PATH).toBe("/wow/characters");
    expect(CHARACTER_API_BASE).toBe("/api/wow/characters");
    expect(characterRenderUrl("jason-kwon")).toBe("/api/wow/characters/jason-kwon/render.png");
    expect(characterRenderUrl("jason-kwon", `https://example.test/api${CHARACTER_API_PATH}`)).toBe(
      "https://example.test/api/wow/characters/jason-kwon/render.png",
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
