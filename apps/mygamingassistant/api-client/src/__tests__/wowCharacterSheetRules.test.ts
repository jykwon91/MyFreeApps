import { describe, expect, it } from "vitest";
import { characterBadges } from "../wow/lib/character/characterBadges";
import { characterFullName } from "../wow/lib/character/characterFullName";
import { characterGuildTag } from "../wow/lib/character/characterGuildTag";
import { characterItemDetailLines } from "../wow/lib/character/characterItemDetailLines";
import { characterSlotLine } from "../wow/lib/character/characterSlotLine";
import { knownItemLevel } from "../wow/lib/character/knownItemLevel";
import { canRetryLookup } from "../wow/lib/character/characterLookupProblem";
import type { CharacterItem } from "../wow/types/character/characterItem";

const item: CharacterItem = {
  slot: "MAIN_HAND", item_id: 1155, name: "Rod of the Sleepwalker", quality: "rare", item_level: 32,
  inventory_type: "TWOHWEAPON", inventory_type_name: "Two-Hand", subclass_name: "Staff", binding: "Binds when picked up",
  armor: null, weapon: { damage: "54 - 81 Damage", speed: "Speed 3.40", dps: "(19.9 damage per second)" },
  stats: [], enchantments: ["Enchanted: +1 Intellect"], spells: ["Equip: More damage."], set_name: "A Set",
  requirements: ["Requires Level 27"], durability: "Durability 21 / 100", durability_low: true, description: "Zzz.",
};

describe("an equipped item's tooltip", () => {
  it("lists its lines in the game's order, each with how it is drawn", () => {
    expect(characterItemDetailLines(item).map((line) => [line.kind, line.text, line.aside])).toEqual([
      ["plain", "Binds when picked up", undefined],
      ["plain", "Two-Hand · Staff", undefined],
      ["plain", "54 - 81 Damage", "Speed 3.40"],
      ["plain", "(19.9 damage per second)", undefined],
      ["bonus", "Enchanted: +1 Intellect", undefined],
      ["bonus", "Equip: More damage.", undefined],
      ["highlight", "A Set", undefined],
      ["plain", "Requires Level 27", undefined],
      ["highlight", "Durability 21 / 100", undefined],
      ["muted", "Item level 32", undefined],
      ["flavour", "“Zzz.”", undefined],
    ]);
  });

  it("leaves out what the item hasn't got, and keys every line apart", () => {
    const bare = { ...item, binding: null, subclass_name: null, weapon: null, enchantments: [], spells: [], set_name: null, requirements: ["a", "a"], durability: null, description: null };
    const lines = characterItemDetailLines(bare);
    expect(lines.map((line) => line.text)).toEqual(["Two-Hand", "a", "a", "Item level 32"]);
    expect(new Set(lines.map((line) => line.key)).size).toBe(lines.length);
  });
});

describe("an item level", () => {
  it("is said only when there is one: Blizzard answers 0 where there is none", () => {
    expect([knownItemLevel(63), knownItemLevel(0), knownItemLevel(null)]).toEqual([63, null, null]);
    expect(characterSlotLine("Head", 63)).toBe("Head · ilvl 63");
    expect(characterSlotLine("Head", 0)).toBe("Head");
    expect(characterItemDetailLines({ ...item, item_level: 0 }).map((line) => line.text).join()).not.toMatch(/item level/i);
  });
});

describe("who a character is", () => {
  it("reads as a name, short facts and a guild", () => {
    expect(characterFullName({ name: "Test", surname: "Character" })).toBe("Test Character");
    expect(characterBadges({ faction: "alliance", ruleset: "PvP" })).toEqual(["Alliance", "PvP"]);
    expect(characterBadges({ faction: "other", ruleset: null })).toEqual([]);
    expect(characterGuildTag("topdeadcenter")).toBe("<topdeadcenter>");
    expect(characterGuildTag(null)).toBeNull();
  });
});

describe("a failed lookup", () => {
  it.each([
    [{ status: 400 }, false],
    [{ status: 404 }, false],
    [{ status: 429 }, true],
    [{ status: 502 }, true],
    [{ data: "Network Error" }, true],
  ])("%o can be tried again: %s", (error, expected) => {
    expect(canRetryLookup(error)).toBe(expected);
  });
});
