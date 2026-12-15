/**
 * Two things an upgrade suggestion must not get wrong: calling something better than a worn weapon
 * whose damage or spell power the game files leave out, and offering an item that needs a
 * profession to someone without it. Real game data throughout.
 */
import { describe, expect, it } from "vitest";
import itemsFile from "@mygamingassistant/api-client/wow/data/items/items.json";
import gearFactsFile from "@mygamingassistant/api-client/wow/data/gear/gearFacts.json";
import gearSourcesFile from "@mygamingassistant/api-client/wow/data/gear/classic/gearSources.json";
import blacksmithingFile from "@mygamingassistant/api-client/wow/data/professions/crafting/blacksmithing.json";
import engineeringFile from "@mygamingassistant/api-client/wow/data/professions/crafting/engineering.json";
import recipeSpellsFile from "@mygamingassistant/api-client/wow/data/character/recipeSpells.json";
import { DEFAULT_GEAR_SETTINGS } from "@mygamingassistant/api-client/wow/gear/gearSettings";
import { decodeGearData } from "@mygamingassistant/api-client/wow/gear/decodeGearData";
import { rankLeveling } from "@mygamingassistant/api-client/wow/gear/rankGear";
import { PROFESSION_SKILL_LINES } from "@mygamingassistant/api-client/wow/data/professions/professionSkillLines";
import { LEVELING_WEIGHTS } from "@mygamingassistant/api-client/wow/data/weights/levelingWeights";
import { PAWN_CLASSIC_WEIGHTS } from "@mygamingassistant/api-client/wow/data/weights/pawnClassicWeights";
import { computeBisPicks } from "@mygamingassistant/api-client/wow/lib/auctionHouse/bisPicks";
import { upgradeFor } from "@mygamingassistant/api-client/wow/lib/auctionHouse/auctionUpgrade";
import { decodeClientItems } from "@mygamingassistant/api-client/wow/lib/decodeClientItems";
import { computeGearMatches } from "@mygamingassistant/api-client/wow/lib/guild/guildGearMatches";
import { equippedComparisons } from "@mygamingassistant/api-client/wow/lib/itemCompare/equippedComparisons";
import { verdictScoring } from "@mygamingassistant/api-client/wow/lib/itemCompare/verdictScoring";
import { missesWeightedStats } from "@mygamingassistant/api-client/wow/scoring/missesWeightedStats";
import type { CharacterItem } from "@mygamingassistant/api-client/wow/types/character/characterItem";
import type { CharacterResponse } from "@mygamingassistant/api-client/wow/types/character/characterResponse";
import type { ClientItem } from "@mygamingassistant/api-client/wow/types/clientItem";
import type { CraftingFile } from "@mygamingassistant/api-client/wow/types/crafting";
import type { GearFactsFile } from "@mygamingassistant/api-client/wow/types/gearFactsFile";
import type { GearSourcesFile } from "@mygamingassistant/api-client/wow/types/gearSourcesFile";
import type { GuildHelpMember } from "@mygamingassistant/api-client/wow/types/guild/guildHelpMember";

const list = decodeClientItems(itemsFile as never, []);
const gear = decodeGearData(gearFactsFile as unknown as GearFactsFile, gearSourcesFile as unknown as GearSourcesFile);
const real = (id: number): ClientItem => list.byId.get(id)!;
/** The Blizzard ability id a member's sheet lists for a crafting spell. */
const abilityOf = (spell: number) =>
  Number(Object.entries(recipeSpellsFile.spells).find(([, value]) => value === spell)![0]);

const MASTERSMITHS_HAMMER = 18048;
const DAZZLING_MITHRIL_RAPIER = 7944;
const PARACHUTE_CLOAK = 10518;
const GREEN_LENS = 10504;
const ENGINEERING = PROFESSION_SKILL_LINES.engineering;
const BLACKSMITHING = PROFESSION_SKILL_LINES.blacksmithing;

const engineering = (skill: number) => ({ id: ENGINEERING, name: "Engineering", skill, max_skill: 300, recipes: [] });

function worn(slot: string, id: number): CharacterItem {
  return { slot, item_id: id, name: real(id).name, inventory_type: slot, weapon: null, stats: [], enchantments: [] } as unknown as CharacterItem;
}

function character(items: CharacterItem[], professions: CharacterResponse["professions"]): CharacterResponse {
  return { class_name: "Paladin", level: 60, items, professions } as unknown as CharacterResponse;
}

const paladinScoring = () => verdictScoring("paladin", "protection", 60, list.clientBuild, gear);

describe("a weapon whose damage or spell power the game files leave out", () => {
  const hammer = real(MASTERSMITHS_HAMMER);

  it("is what Mastersmith's Hammer is", () => {
    expect(hammer).toMatchObject({ damageUnknown: true, spellPowerUnknown: true, weapon: null });
  });

  it("matters only to weights that count the missing number", () => {
    const damageOnly = { ...hammer, spellPowerUnknown: false };
    expect(missesWeightedStats(damageOnly, PAWN_CLASSIC_WEIGHTS["paladin/protection"])).toBe(true);
    expect(missesWeightedStats(damageOnly, LEVELING_WEIGHTS.druid)).toBe(false);
    expect(missesWeightedStats({ ...damageOnly, spellPowerUnknown: true }, LEVELING_WEIGHTS.druid)).toBe(true);
    expect(missesWeightedStats({ ...hammer, damageUnknown: false }, PAWN_CLASSIC_WEIGHTS["warrior/arms"])).toBe(false);
  });

  it("gets no verdict in Item compare or the Auction house, though the other item scores higher", () => {
    const rapier = real(DAZZLING_MITHRIL_RAPIER);
    const items = [worn("MAIN_HAND", MASTERSMITHS_HAMMER)];
    expect(equippedComparisons(rapier, items, list.byId, paladinScoring())[0]).toMatchObject({ kind: "known", verdict: null });
    expect(upgradeFor(rapier, character(items, null), list.byId, paladinScoring())).toMatchObject({ kind: "verdict", verdict: null });
    // Unlisted damage alone is enough: the same weapon with its spell power listed.
    const damageOnly = new Map(list.byId).set(MASTERSMITHS_HAMMER, { ...hammer, spellPowerUnknown: false });
    expect(equippedComparisons(rapier, items, damageOnly, paladinScoring())[0]).toMatchObject({ kind: "known", verdict: null });
  });

  it("is not offered a guild craft in its place (Critgem's Mastersmith's Hammer)", () => {
    const smith = member("smith", {
      recipe_ability_ids: [abilityOf(10005)],
      professions: [{ profession_id: BLACKSMITHING, name: "Blacksmithing", skill: 300, max_skill: 300 }],
    });
    const critgem = member("critgem", {
      talents: [{ tree_id: 267, points: 35 }, { tree_id: 184, points: 16 }],
      equipped: [equippedEntry("MAIN_HAND", MASTERSMITHS_HAMMER)],
    });
    const files = new Map([[BLACKSMITHING, blacksmithingFile as unknown as CraftingFile]]);
    const offered = computeGearMatches([smith, critgem], files, list, gear).filter((m) => m.beneficiary.slug === "critgem");
    expect(offered).toEqual([]);
  });
});

describe("an item that needs a profession to wear", () => {
  const files = new Map([[ENGINEERING, engineeringFile as unknown as CraftingFile]]);
  const tinker = member("tinker", {
    recipe_ability_ids: [abilityOf(12616)],
    professions: [{ profession_id: ENGINEERING, name: "Engineering", skill: 300, max_skill: 300 }],
  });
  const offeredTo = (overrides: Partial<GuildHelpMember>) =>
    computeGearMatches([tinker, member("buddy", { equipped: [equippedEntry("BACK", CHEAP_CLOAK)], ...overrides })], files, list, gear).filter(
      (m) => m.beneficiary.slug === "buddy",
    );

  it("is what Parachute Cloak is", () => {
    expect(gear.facts.get(PARACHUTE_CLOAK)?.requires).toEqual({ skill: "Engineering", rank: 225 });
  });

  it("is offered by the guild only to someone whose skill reaches it", () => {
    expect(offeredTo({ professions: [] })).toEqual([]);
    expect(offeredTo({ professions: [{ profession_id: ENGINEERING, name: "Engineering", skill: 224, max_skill: 300 }] })).toEqual([]);
    const [match] = offeredTo({ professions: [{ profession_id: ENGINEERING, name: "Engineering", skill: 225, max_skill: 300 }] });
    expect(match.proposed).toMatchObject({ item_id: PARACHUTE_CLOAK, needs: null });
  });

  it("is offered with what it needs when the member's professions aren't known", () => {
    const [match] = offeredTo({ professions: [], professions_known: false });
    expect(match.proposed).toMatchObject({ item_id: PARACHUTE_CLOAK, needs: "Needs Engineering 225" });
  });

  it("is not called an upgrade in the Auction house without the skill", () => {
    const items = [worn("BACK", CHEAP_CLOAK)];
    const cloak = real(PARACHUTE_CLOAK);
    const scoring = paladinScoring();
    const without = character(items, { primaries: [], secondaries: [] });
    expect(upgradeFor(cloak, without, list.byId, scoring)).toEqual({ kind: "needs-skill", needs: "Needs Engineering 225" });
    const skilled = character(items, { primaries: [engineering(300)], secondaries: [] });
    expect(upgradeFor(cloak, skilled, list.byId, scoring)).toMatchObject({ kind: "verdict", needs: null });
    expect(upgradeFor(cloak, character(items, null), list.byId, scoring)).toMatchObject({ kind: "verdict", needs: "Needs Engineering 225" });
  });

  it("gets no best-in-slot badge for someone without the skill, and says what it needs when that isn't known", () => {
    const settings = { ...DEFAULT_GEAR_SETTINGS, classId: "mage" as const, specId: "fire" };
    const pool = [real(GREEN_LENS)].map((item) => ({ ...item, stats: { intellect: 30 }, requiredLevel: 0 }));
    expect(computeBisPicks(pool, gear, settings, 60, []).size).toBe(0);
    expect(computeBisPicks(pool, gear, settings, 60, [engineering(300)]).get(GREEN_LENS)).toMatchObject({ rank: 1, needs: null });
    expect(computeBisPicks(pool, gear, settings, 60, null).get(GREEN_LENS)).toMatchObject({ needs: "Needs Engineering 245" });
  });

  it("is left out of the Best gear next upgrade without the profession, at any skill with it", () => {
    const settings = { ...DEFAULT_GEAR_SETTINGS, classId: "mage" as const, specId: "fire", level: 20 };
    const goggles = { ...real(GREEN_LENS), stats: { intellect: 30 }, requiredLevel: 30 };
    const next = (skills: Parameters<typeof rankLeveling>[5]) =>
      rankLeveling([goggles], gear, settings, 20, undefined, skills).slots.find((s) => s.group.id === "head")?.nextUpgrade?.item.id ?? null;
    expect(next([])).toBeNull();
    expect(next([engineering(1)])).toBe(GREEN_LENS);
    expect(next(null)).toBe(GREEN_LENS);
  });
});

/** A plain cloak any level 60 would replace with the Parachute Cloak. */
const CHEAP_CLOAK = [...list.byId.values()].find(
  (i) => i.slot === "back" && i.itemLevel < 10 && !i.randomSuffix,
)!.id;

function equippedEntry(slot: string, id: number): GuildHelpMember["equipped"][number] {
  return { slot, item_id: id, name: real(id).name, item_level: real(id).itemLevel, inventory_type: slot, enchantments: [], permanently_enchanted: false };
}

function member(slug: string, overrides: Partial<GuildHelpMember> = {}): GuildHelpMember {
  return {
    slug,
    name: slug,
    surname: "",
    class_name: "Paladin",
    level: 60,
    equipped: [],
    recipe_ability_ids: [],
    professions: [],
    professions_known: true,
    talents: null,
    ...overrides,
  };
}
