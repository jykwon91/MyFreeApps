/**
 * Resistance only matters in specific fights, so no PvE upgrade score may count it. PvP still does, and so
 * do the views that ask for it by name (compare's "not scored" rows, the By stat search, raid resistance gear).
 */
import { describe, expect, it } from "vitest";
import { DRAIN_TANK_WEIGHTS, WARLOCK_PVP_WEIGHTS } from "@mygamingassistant/api-client/wow/data/builds/playstyleWeights";
import enchantingFile from "@mygamingassistant/api-client/wow/data/professions/crafting/enchanting.json";
import { PROFESSION_SKILL_LINES } from "@mygamingassistant/api-client/wow/data/professions/professionSkillLines";
import { LEVELING_SPEC_ID, WOW_CLASSES } from "@mygamingassistant/api-client/wow/data/classes";
import { RESISTANCE_STATS } from "@mygamingassistant/api-client/wow/data/statKeys";
import { PAWN_CLASSIC_WEIGHTS } from "@mygamingassistant/api-client/wow/data/weights/pawnClassicWeights";
import type { StatWeights } from "@mygamingassistant/api-client/wow/data/weights/statWeights";
import { surviveWeights } from "@mygamingassistant/api-client/wow/lib/builds/surviveWeights";
import { computeEnchantMatches } from "@mygamingassistant/api-client/wow/lib/guild/guildEnchantMatches";
import { guildHelpWeights } from "@mygamingassistant/api-client/wow/lib/guild/guildHelpWeights";
import { weightsScorer } from "@mygamingassistant/api-client/wow/gear/rankGear";
import { fromClientData } from "@mygamingassistant/api-client/wow/lib/toCompareItem";
import { compareItems } from "@mygamingassistant/api-client/wow/scoring/compareItems";
import { resolveWeights } from "@mygamingassistant/api-client/wow/scoring/resolveWeights";
import type { ClientItem } from "@mygamingassistant/api-client/wow/types/clientItem";
import type { CraftingFile } from "@mygamingassistant/api-client/wow/types/crafting";
import type { GuildHelpMember } from "@mygamingassistant/api-client/wow/types/guild/guildHelpMember";

/** What every PvE score is built from: each spec at 60, each class leveling, and the PvE builds. */
const PVE_WEIGHTS: [string, StatWeights][] = [
  ...WOW_CLASSES.flatMap((c) =>
    [...c.specs.map((s) => s.id), LEVELING_SPEC_ID].map((specId): [string, StatWeights] => [
      `${c.id}/${specId}`,
      resolveWeights({ classId: c.id, specId, bracket: "level60", currentHitPct: null }).weights,
    ]),
  ),
  ...WOW_CLASSES.map((c): [string, StatWeights] => [`survive/${c.id}`, surviveWeights(c.id)]),
  ["drain-tank", DRAIN_TANK_WEIGHTS],
];

/** Protection (tree 257), so the guild pages score him with the tank's level 60 weights. */
const PROT_WARRIOR: GuildHelpMember = {
  slug: "tank",
  name: "Tank",
  surname: "",
  class_name: "Warrior",
  level: 60,
  talents: [{ tree_id: 257, points: 31 }],
  equipped: [{ slot: "BACK", item_id: 1, name: "Plain Cloak", item_level: 55, inventory_type: "CLOAK", enchantments: [], permanently_enchanted: false }],
  recipe_ability_ids: [],
  professions: [],
  professions_known: true,
};
const ENCHANTER: GuildHelpMember = {
  ...PROT_WARRIOR,
  slug: "enchanter",
  equipped: [],
  recipe_ability_ids: [11375], // Enchant Cloak - Greater Resistance (spell 20014)
  professions: [{ profession_id: PROFESSION_SKILL_LINES.enchanting, name: "Enchanting", skill: 300, max_skill: 300 }],
};

function item(id: number, name: string, stats: ClientItem["stats"]): ClientItem {
  return {
    id, name, quality: "rare", slot: "off_hand", itemType: "Miscellaneous", itemLevel: 55, requiredLevel: 50,
    armor: null, weapon: null, stats, classes: null,
    damageUnknown: false, spellPowerUnknown: false, otherEffects: 0, randomSuffix: false,
  };
}

const ENCHANTS = enchantingFile as unknown as Pick<CraftingFile, "recipes">;
const PLAIN_ORB = item(1, "Worn Orb", { intellect: 5 });
const RESIST_ORB = item(2, "Molten Orb", { intellect: 5, fire_resistance: 20, all_resistance: 5 });

describe("resistance in PvE scoring", () => {
  it.each(PVE_WEIGHTS)("%s weighs no resistance", (_name, weights) => {
    expect(RESISTANCE_STATS.filter((stat) => weights.stats[stat] !== undefined)).toEqual([]);
  });

  it("never offers a tank Greater Resistance on a cloak", () => {
    expect(computeEnchantMatches([ENCHANTER, PROT_WARRIOR], ENCHANTS, new Map())).toEqual([]);
  });

  it("gives an item no extra score for its resistance", () => {
    for (const specId of ["frost", LEVELING_SPEC_ID]) {
      const score = weightsScorer(resolveWeights({ classId: "mage", specId, bracket: "level60", currentHitPct: null }).weights, "caster");
      expect(score(RESIST_ORB, "1")).toBe(score(PLAIN_ORB, "1"));
    }
  });

  it("still lists resistance in item compare, as not scored", () => {
    const toCompare = (name: string, stats: ClientItem["stats"]) => fromClientData(name, item(1, name, stats), "1");
    const result = compareItems(
      [toCompare("plain", { intellect: 6 }), toCompare("resistant", { intellect: 5, fire_resistance: 30 })],
      { classId: "mage", specId: "frost", bracket: "level60", currentHitPct: null },
    );
    expect(result.winner?.name).toBe("plain");
    const row = result.breakdown.find((line) => line.key === "fire_resistance");
    expect(row?.scored).toBe(false);
    expect(row?.cells.some((cell) => cell?.amount === 30 && cell.points === null)).toBe(true);
  });
});

describe("resistance in PvP scoring", () => {
  it("still offers a tank Greater Resistance on a cloak", () => {
    const matches = computeEnchantMatches([ENCHANTER, PROT_WARRIOR], ENCHANTS, new Map(), undefined, "pvp");
    expect(matches.map((m) => m.proposed.name)).toEqual(["Enchant Cloak - Greater Resistance"]);
  });

  it("keeps a member's spec resistance weights", () => {
    const weights = guildHelpWeights(PROT_WARRIOR, "pvp")!;
    for (const stat of RESISTANCE_STATS) expect(weights.stats[stat], stat).toBe(PAWN_CLASSIC_WEIGHTS["warrior/protection"].stats[stat]);
    const score = weightsScorer(weights, "tank");
    expect(score(RESIST_ORB, "1")).toBeGreaterThan(score(PLAIN_ORB, "1"));
  });

  it("still counts in the Warlock PvP build", () => {
    const score = weightsScorer(WARLOCK_PVP_WEIGHTS, "caster");
    expect(score(RESIST_ORB, "1")).toBeGreaterThan(score(PLAIN_ORB, "1"));
  });
});
