/**
 * The Help each other tab's ranking, as the website and the phone share it: what the filters keep, how the cards are ordered and
 * keyed, the unenchanted slots left without a card, and what an option costs. All data is made up.
 *
 * Ability 4289 maps to spell 7418 "Enchant Bracer - Inferior Stamina" (recipeSpells.json).
 */
import { describe, expect, it } from "vitest";
import { MAX_LEVEL } from "../wow/data/levelCap";
import { PROFESSION_SKILL_LINES } from "../wow/data/professions/professionSkillLines";
import { matchCost, matchCostText } from "../wow/lib/guild/matchCost";
import { helpEmptySlots, helpPickKey, helpSlotFilter, pickHelpCards, rankHelpSlots } from "../wow/lib/guild/helpRanking";
import type { CraftRecipe } from "../wow/types/crafting";
import type { AuctionPrices } from "../wow/types/auctionPrices";
import type { GuildHelpFilters } from "../wow/types/guild/guildHelpFilters";
import type { GuildHelpMember } from "../wow/types/guild/guildHelpMember";
import type { GuildMatch } from "../wow/types/guild/guildMatch";
import type { GuildSlotOptions } from "../wow/types/guild/guildSlotOptions";

const ENCHANTING = PROFESSION_SKILL_LINES.enchanting;
const ALL: GuildHelpFilters = { type: "all", mode: "pve", forSlug: null, bySlug: null, maxLevelOnly: false };
const NO_SIM = { simulated: new Map(), notes: [] };

function member(slug: string, patch: Partial<GuildHelpMember> = {}): GuildHelpMember {
  return { slug, name: slug, surname: "", class_name: "Warlock", level: MAX_LEVEL, equipped: [], recipe_ability_ids: [], professions: [], professions_known: true, talents: null, ...patch };
}

const bracers = { slot: "WRIST", item_id: 1001, name: "Test Bracers", item_level: 10, inventory_type: "WRIST", enchantments: [], permanently_enchanted: false };
const enchanter = member("ann", {
  class_name: "Mage",
  recipe_ability_ids: [4289],
  professions: [{ profession_id: ENCHANTING, name: "Enchanting", skill: 100, max_skill: 300 }],
});
const recipe: CraftRecipe = {
  spell: 7418,
  name: "Enchant Bracer - Inferior Stamina",
  yellow: 0,
  grey: 0,
  reagents: [{ id: 2840, name: "Strange Dust", count: 3 }],
  enchant: true,
  learn: { source: "trainer" },
  effect: "Permanently enchant bracers to give +5 Stamina.",
};
const FILES = new Map([[ENCHANTING, { recipes: [recipe] }]]);

function slotOf(wearer: GuildHelpMember, patch: Partial<GuildMatch["beneficiary"]> = {}, type: GuildMatch["type"] = "enchant"): GuildSlotOptions {
  const match = {
    type,
    crafter: null,
    applier: null,
    beneficiary: { slug: wearer.slug, name: wearer.name, surname: "", class_name: wearer.class_name, level: wearer.level, ...patch },
    slot: { blizzard_slot: "WRIST", slot_label: "Bracers" },
    worn: null,
    proposed: { spell: 1, name: "x", item_id: null, item_level: null, reagents: [], effect: null, needs: null },
    upgrade: { stat: "stamina", points: 2 },
    score: 2,
    sim: null,
  } as GuildMatch;
  return { options: [match] };
}

describe("rankHelpSlots", () => {
  const input = { members: [member("bo", { equipped: [bracers] }), enchanter], sim: NO_SIM, craftingFiles: FILES, itemList: null, gear: null, crafters: [enchanter], isMadeByPicked: true, mode: "pve" as const };

  it("offers an enchanter's recipe for a worn slot with none, and no gear while the item list is out", () => {
    const { enchant, gear, notes } = rankHelpSlots(input);
    expect(enchant.map(({ options: [best] }) => [best.beneficiary.slug, best.slot.blizzard_slot, best.crafter?.slug, best.proposed.spell])).toEqual([["bo", "WRIST", "ann", 7418]]);
    expect(gear).toEqual([]);
    expect(notes).toEqual([]);
  });

  it("counts only the recipes of the crafters named", () => {
    expect(rankHelpSlots({ ...input, crafters: [member("cy")] }).enchant).toEqual([]);
  });

  it("carries the notes about who the simulation left out", () => {
    const note = { slug: "bo", kind: "quick" as const, reason: { kind: "noResults" as const } };
    expect(rankHelpSlots({ ...input, sim: { simulated: new Map(), notes: [note] } }).notes).toEqual([note]);
  });
});

describe("helpSlotFilter", () => {
  const slot = (patch: Partial<GuildMatch["beneficiary"]>, type: GuildMatch["type"] = "enchant") => slotOf(member("bo"), patch, type);

  it.each([
    ["everything with no filter", ALL, slot({}), true],
    ["a card of the type picked", { ...ALL, type: "enchant" as const }, slot({}), true],
    ["no card of the other type", { ...ALL, type: "gear" as const }, slot({}), false],
    ["the member helped", { ...ALL, forSlug: "bo" }, slot({}), true],
    ["no other member", { ...ALL, forSlug: "cy" }, slot({}), false],
    ["a member at the level cap with Level 60 only", { ...ALL, maxLevelOnly: true }, slot({ level: MAX_LEVEL }), true],
    ["no member below it with Level 60 only", { ...ALL, maxLevelOnly: true }, slot({ level: MAX_LEVEL - 1 }), false],
    ["a member below the cap without it", ALL, slot({ level: MAX_LEVEL - 1 }), true],
  ])("keeps %s", (_, filters, candidate, kept) => {
    expect(helpSlotFilter(filters)(candidate)).toBe(kept);
  });
});

describe("pickHelpCards", () => {
  it("lists the enchants, then the gear, each biggest first, one card per member, slot and type", () => {
    const small = slotOf(member("bo"));
    small.options[0].upgrade = { stat: "stamina", points: 0.4 };
    small.options[0].score = 0.4;
    const big = slotOf(member("cy"));
    const gear = slotOf(member("bo"), {}, "gear");
    const picks = pickHelpCards({ enchant: [small, big], gear: [gear] }, () => true);
    expect(picks.map(helpPickKey)).toEqual(["enchant-cy-WRIST", "enchant-bo-WRIST", "gear-bo-WRIST"]);
  });

  it("drops the slots the filter drops", () => {
    expect(pickHelpCards({ enchant: [slotOf(member("bo")), slotOf(member("cy"))], gear: [] }, helpSlotFilter({ ...ALL, forSlug: "cy" })).map(helpPickKey)).toEqual(["enchant-cy-WRIST"]);
  });
});

describe("helpEmptySlots", () => {
  const wearer = member("bo", { equipped: [{ ...bracers, slot: "NECK", inventory_type: "NECK" }] });
  const base = { members: [wearer, enchanter], slots: { enchant: [], gear: [] }, craftingFiles: FILES, itemList: null, filters: ALL, crafter: null };

  it("names a worn, unenchanted slot with no card, and why", () => {
    expect(helpEmptySlots(base).map(({ beneficiary, blizzardSlot }) => [beneficiary.slug, blizzardSlot])).toEqual([["bo", "NECK"]]);
  });

  it.each([
    ["one crafter's list", { ...base, crafter: enchanter }],
    ["gear only", { ...base, filters: { ...ALL, type: "gear" as const } }],
    ["another member helped", { ...base, filters: { ...ALL, forSlug: "ann" } }],
    ["Level 60 only with a member below it", { ...base, members: [{ ...wearer, level: MAX_LEVEL - 1 }, enchanter], filters: { ...ALL, maxLevelOnly: true } }],
  ])("says nothing for %s", (_, args) => {
    expect(helpEmptySlots(args)).toEqual([]);
  });
});

describe("matchCost", () => {
  const prices = { byId: new Map([[2840, { marketValue: 500 }]]) } as unknown as AuctionPrices;
  const option = (reagents: GuildMatch["proposed"]["reagents"], applier: GuildMatch["applier"] = null): GuildMatch => ({ ...slotOf(member("bo")).options[0], applier, proposed: { ...slotOf(member("bo")).options[0].proposed, reagents } });
  const dust = [{ id: 2840, name: "Strange Dust", count: 3 }];

  it.each([
    ["the reagents at auction prices", option(dust), prices, { kind: "copper", copper: 1500 }],
    ["nothing to buy as free", option([]), prices, { kind: "free" }],
    ["a reagent with no price as not known", option([{ id: 9, name: "Rare Moss", count: 1 }]), prices, { kind: "unknown" }],
    ["nothing to say while prices are out", option(dust), null, null],
    ["a vendor enchant with no turn-ins as nothing: it costs its price", option([], { how: { type: "vendor" } } as GuildMatch["applier"]), prices, null],
  ])("tells %s", (_, match, known, cost) => {
    expect(matchCost(match, known)).toEqual(cost);
  });

  it("puts each in words, never 0", () => {
    expect(matchCostText({ kind: "free" })).toBe("free (self-farmed)");
    expect(matchCostText({ kind: "unknown" })).toBe("unknown");
    expect(matchCostText({ kind: "copper", copper: 1500 })).toMatch(/15/);
  });
});
