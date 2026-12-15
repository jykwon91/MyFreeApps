/**
 * The Help each other picks: every option per slot is kept best first; each slot shows the top two, and a cost
 * limit picks the top two within it. With no limit the best picks are exactly what computeEnchantMatches /
 * computeGearMatches return.
 *
 * Ability → spell pairs (recipeSpells.json): 4289 → 7418, 4293 → 7428 (bracer enchants);
 * 55423 → 1257368, 55424 → 1257369 (tailoring sashes, items 253885 / 253887).
 */
import { describe, expect, it } from "vitest";
import { PROFESSION_SKILL_LINES } from "@mygamingassistant/api-client/wow/data/professions/professionSkillLines";
import { rankEnchantOptions } from "@mygamingassistant/api-client/wow/lib/guild/guildEnchantMatches";
import { compareHelpMatches } from "@mygamingassistant/api-client/wow/lib/guild/compareHelpMatches";
import { rankGearOptions } from "@mygamingassistant/api-client/wow/lib/guild/guildGearMatches";
import { matchReagentCost } from "@mygamingassistant/api-client/wow/lib/guild/matchReagentCost";
import { selectHelpMatches } from "@mygamingassistant/api-client/wow/lib/guild/selectHelpMatches";
import type { AuctionPrices } from "@mygamingassistant/api-client/wow/types/auctionPrices";
import type { ClientItem } from "@mygamingassistant/api-client/wow/types/clientItem";
import type { ClientItemList } from "@mygamingassistant/api-client/wow/types/clientItemList";
import type { CraftRecipe, CraftingFile } from "@mygamingassistant/api-client/wow/types/crafting";
import type { GuildHelpMember } from "@mygamingassistant/api-client/wow/types/guild/guildHelpMember";
import type { GuildMatch } from "@mygamingassistant/api-client/wow/types/guild/guildMatch";

const GOLD = 10_000;
const ENCHANTING = PROFESSION_SKILL_LINES.enchanting;
const TAILORING = PROFESSION_SKILL_LINES.tailoring;

function member(slug: string, opts: Partial<GuildHelpMember> = {}): GuildHelpMember {
  return {
    slug,
    name: slug,
    surname: "",
    class_name: "Mage",
    level: 60,
    equipped: [],
    recipe_ability_ids: [],
    professions: [],
    professions_known: true,
    talents: null,
    ...opts,
  };
}

/** Reagent id → unit price in copper; ids missing from it have no auction price. */
function prices(unit: Record<number, number>): AuctionPrices {
  const byId = new Map(
    Object.entries(unit).map(([id, marketValue]) => [
      Number(id),
      { itemId: Number(id), name: `item ${id}`, marketValue, minBuyout: marketValue, quantity: 1, listings: 1 },
    ]),
  );
  return { server: "pvp", faction: "horde", sourceUpdatedAt: null, byId, byName: new Map() };
}

const costOf = (p: AuctionPrices | null) => (m: GuildMatch) => matchReagentCost(m, p);

const REAGENT_DEAR = 100; // 12g each
const REAGENT_CHEAP = 200; // 2g each
const REAGENT_FREE_NAMELESS = 300; // never priced
const PRICES = prices({ [REAGENT_DEAR]: 12 * GOLD, [REAGENT_CHEAP]: 2 * GOLD });

// ---------------------------------------------------------------------------
// Enchants: +4 Stamina (dear), +3 Stamina (cheap), +2 Stamina (no price known)
// ---------------------------------------------------------------------------

function enchant(spell: number, stamina: number, reagentId: number | null): CraftRecipe {
  return {
    spell,
    name: `Enchant Bracer - ${spell}`,
    yellow: 0,
    grey: 0,
    reagents: reagentId === null ? [] : [{ id: reagentId, name: "Reagent", count: 1 }],
    enchant: true,
    learn: { source: "trainer" },
    effect: `Permanently enchant bracers to give +${stamina} Stamina.`,
  };
}

const enchanter = member("enchanter", {
  recipe_ability_ids: [4289, 4293, 4360],
  professions: [{ profession_id: ENCHANTING, name: "Enchanting", skill: 100, max_skill: 300 }],
});
const wearer = member("wearer", {
  equipped: [{ slot: "WRIST", item_id: 1001, name: "Linen Bracers", item_level: 10, inventory_type: "WRIST", enchantments: [] }],
});
const NO_ITEMS: ReadonlyMap<number, ClientItem> = new Map();
const NO_GEAR = { equipStats: new Map(), facts: new Map() };
// 7418 → +4 (dear), 7428 → +3 (cheap), 7766 → +2 (price unknown)
const ENCHANT_FILE: Pick<CraftingFile, "recipes"> = {
  recipes: [enchant(7418, 4, REAGENT_DEAR), enchant(7428, 3, REAGENT_CHEAP), enchant(7766, 2, REAGENT_FREE_NAMELESS)],
};

describe("rankEnchantOptions + selectHelpMatches", () => {
  const slots = rankEnchantOptions([enchanter, wearer], ENCHANT_FILE, NO_ITEMS);

  it("keeps every option for a slot, best first", () => {
    expect(slots).toHaveLength(1);
    expect(slots[0].options.map((o) => o.proposed.spell)).toEqual([7418, 7428, 7766]);
  });

  it("with no limit, picks the top two of every slot and prices nothing", () => {
    const { picks, hiddenUnknownPrice } = selectHelpMatches(slots, () => { throw new Error("priced"); }, null);
    expect(picks.map((p) => [p.best.proposed.spell, p.second?.proposed.spell])).toEqual([[7418, 7428]]);
    expect(picks[0].skippedBest).toBeNull();
    expect(picks[0].sameGain).toBe(false);
    expect(hiddenUnknownPrice).toBe(0);
  });

  it("a limit under the top's cost drops it and takes the next two that fit, remembering the dropped cost", () => {
    const file: Pick<CraftingFile, "recipes"> = {
      recipes: [enchant(7418, 4, REAGENT_DEAR), enchant(7428, 3, REAGENT_CHEAP), enchant(7766, 2, null)],
    };
    const { picks } = selectHelpMatches(rankEnchantOptions([enchanter, wearer], file, NO_ITEMS), costOf(PRICES), 5 * GOLD);
    expect([picks[0].best.proposed.spell, picks[0].second?.proposed.spell]).toEqual([7428, 7766]);
    expect(picks[0].skippedBest).toEqual({ cost: 12 * GOLD });
  });

  it("has no second when only one option fits the limit", () => {
    const { picks } = selectHelpMatches(slots, costOf(PRICES), 5 * GOLD);
    expect(picks).toHaveLength(1);
    expect(picks[0].best.proposed.spell).toBe(7428);
    expect(picks[0].second).toBeNull();
    expect(picks[0].sameGain).toBe(false);
  });

  it("a limit at or over the top's cost keeps it as the best, with nothing skipped", () => {
    const { picks } = selectHelpMatches(slots, costOf(PRICES), 12 * GOLD);
    expect([picks[0].best.proposed.spell, picks[0].second?.proposed.spell]).toEqual([7418, 7428]);
    expect(picks[0].skippedBest).toBeNull();
  });

  it("has no second when a slot has one option", () => {
    const file: Pick<CraftingFile, "recipes"> = { recipes: [enchant(7418, 4, REAGENT_DEAR)] };
    const { picks } = selectHelpMatches(rankEnchantOptions([enchanter, wearer], file, NO_ITEMS), costOf(PRICES), null);
    expect(picks[0].second).toBeNull();
  });

  it("counts the slots offered, whatever the limit does to them", () => {
    expect(selectHelpMatches(slots, costOf(PRICES), 1 * GOLD).slotCount).toBe(1);
    expect(selectHelpMatches([], costOf(PRICES), 1 * GOLD).slotCount).toBe(0);
  });

  it("compares the cost at the precision the card shows: ~50g fits a 50g limit", () => {
    // 50g 0s 40c shows as ~50g.
    const nearly = prices({ [REAGENT_DEAR]: 50 * GOLD + 40 });
    const file: Pick<CraftingFile, "recipes"> = { recipes: [enchant(7418, 4, REAGENT_DEAR)] };
    const only = rankEnchantOptions([enchanter, wearer], file, NO_ITEMS);
    expect(selectHelpMatches(only, costOf(nearly), 50 * GOLD).picks).toHaveLength(1);
  });

  it("prices options only until two fit", () => {
    const askedUnder = (cap: number) => {
      const asked: number[] = [];
      selectHelpMatches(slots, (m) => { asked.push(m.proposed.spell); return costOf(PRICES)(m); }, cap);
      return asked;
    };
    expect(askedUnder(12 * GOLD)).toEqual([7418, 7428]);
    expect(askedUnder(5 * GOLD)).toEqual([7418, 7428, 7766]);
  });

  it("the same unpriced recipe from two enchanters is one hidden option, not two", () => {
    const second = member("enchanter2", {
      recipe_ability_ids: [4289, 4293, 4360],
      professions: [{ profession_id: ENCHANTING, name: "Enchanting", skill: 50, max_skill: 300 }],
    });
    const two = rankEnchantOptions([enchanter, second, wearer], ENCHANT_FILE, NO_ITEMS);
    expect(two[0].options.map((o) => o.proposed.spell)).toEqual([7418, 7428, 7766]);
    expect(two[0].options[0].crafter.slug).toBe("enchanter"); // the best crafter's option stays first
    expect(selectHelpMatches(two, costOf(PRICES), 1 * GOLD).hiddenUnknownPrice).toBe(1);
  });

  it("a limit nothing fits drops the slot", () => {
    expect(selectHelpMatches(slots, costOf(PRICES), 1 * GOLD).picks).toHaveLength(0);
  });

  it("counts options passed over only for an unknown price, while looking for two", () => {
    // The unknown-price option ranks last, so a limit that nothing known fits passes over exactly that one.
    expect(selectHelpMatches(slots, costOf(PRICES), 1 * GOLD).hiddenUnknownPrice).toBe(1);
    // With one pick ahead of it, it kept a second from being checked.
    expect(selectHelpMatches(slots, costOf(PRICES), 5 * GOLD).hiddenUnknownPrice).toBe(1);
    // Two picks ahead of it mean it was never in the way.
    expect(selectHelpMatches(slots, costOf(PRICES), 12 * GOLD).hiddenUnknownPrice).toBe(0);
  });

  it("with no prices at all, every option is unknown and a limit shows nothing", () => {
    const result = selectHelpMatches(slots, costOf(null), 100 * GOLD);
    expect(result.picks).toHaveLength(0);
    expect(result.hiddenUnknownPrice).toBe(3);
  });

  it("keeps free options (nothing to buy) under a limit of 0", () => {
    const free: Pick<CraftingFile, "recipes"> = { recipes: [enchant(7418, 4, REAGENT_DEAR), enchant(7428, 3, null)] };
    const result = selectHelpMatches(rankEnchantOptions([enchanter, wearer], free, NO_ITEMS), costOf(PRICES), 0);
    expect(result.picks.map((p) => p.best.proposed.spell)).toEqual([7428]);
    expect(result.picks[0].second).toBeNull();
    expect(result.picks[0].skippedBest).toEqual({ cost: 12 * GOLD });
  });

  it("options that tie keep a stable order whatever the order the recipes are listed in", () => {
    const tied: Pick<CraftingFile, "recipes"> = { recipes: [enchant(7428, 2, REAGENT_CHEAP), enchant(7418, 2, REAGENT_DEAR)] };
    const reversed: Pick<CraftingFile, "recipes"> = { recipes: [...tied.recipes].reverse() };
    const order = (f: Pick<CraftingFile, "recipes">) =>
      rankEnchantOptions([enchanter, wearer], f, NO_ITEMS)[0].options.map((o) => o.proposed.spell);
    expect(order(tied)).toEqual([7428, 7418]);
    expect(order(reversed)).toEqual([7428, 7418]);
    const { picks } = selectHelpMatches(rankEnchantOptions([enchanter, wearer], reversed, NO_ITEMS), costOf(PRICES), null);
    expect([picks[0].best.proposed.spell, picks[0].second?.proposed.spell, picks[0].sameGain]).toEqual([7428, 7418, true]);
  });
});

// ---------------------------------------------------------------------------
// Gear: the big sash (dear) beats the small one (cheap) for a Mage in a flimsy belt
// ---------------------------------------------------------------------------

function sash(id: number, stats: ClientItem["stats"]): ClientItem {
  return {
    id,
    name: `Sash ${id}`,
    quality: "rare",
    slot: "waist",
    itemType: "Cloth",
    itemLevel: 15,
    requiredLevel: 10,
    armor: 10,
    weapon: null,
    stats,
    classes: null,
    damageUnknown: false,
    spellPowerUnknown: false,
    otherEffects: 0,
    randomSuffix: false,
  };
}
const WORN: ClientItem = { ...sash(5002, { stamina: 1 }), name: "Flimsy Chain Belt", itemLevel: 1, requiredLevel: 1 };
const BIG = sash(253885, { intellect: 8, spell_power: 10, stamina: 3 });
const SMALL = sash(253887, { intellect: 3, spell_power: 4, stamina: 3 });
const itemList: ClientItemList = {
  items: [WORN, BIG, SMALL],
  byId: new Map([WORN, BIG, SMALL].map((i) => [i.id, i])),
  searchNames: [],
  searchWords: [],
  clientBuild: "",
  attribution: "",
};
function sashRecipe(spell: number, item: ClientItem, reagentId: number): CraftRecipe {
  return {
    spell,
    name: item.name,
    yellow: 1,
    grey: 10,
    reagents: [{ id: reagentId, name: "Reagent", count: 2 }],
    creates: { id: item.id, name: item.name, count: 1, quality: 2 },
    learn: { source: "trainer" },
  };
}
const GEAR_FILES = new Map([[TAILORING, { recipes: [sashRecipe(1257368, BIG, REAGENT_DEAR), sashRecipe(1257369, SMALL, REAGENT_CHEAP)] }]]);
const tailor = member("tailor", {
  recipe_ability_ids: [55423, 55424],
  professions: [{ profession_id: TAILORING, name: "Tailoring", skill: 100, max_skill: 300 }],
});
const mage = member("mage", {
  equipped: [{ slot: "WAIST", item_id: 5002, name: "Flimsy Chain Belt", item_level: 1, inventory_type: "WAIST", enchantments: [] }],
});
const gearArgs = [[tailor, mage], GEAR_FILES, itemList, NO_GEAR] as const;

describe("rankGearOptions + selectHelpMatches", () => {
  const slots = rankGearOptions(...gearArgs);

  it("keeps both sashes for the slot, the bigger gain first", () => {
    expect(slots).toHaveLength(1);
    expect(slots[0].options.map((o) => o.proposed.item_id)).toEqual([253885, 253887]);
  });

  it("with no limit, picks the top two of every slot, the second's gain measured against the worn item too", () => {
    const { picks } = selectHelpMatches(slots, costOf(PRICES), null, compareHelpMatches);
    expect(picks.map((p) => [p.best, p.second])).toEqual(slots.map((s) => [s.options[0], s.options[1]]));
    expect(picks[0].second?.worn).toEqual(picks[0].best.worn);
    expect(picks[0].second?.upgrade?.points).toBeLessThan(picks[0].best.upgrade?.points ?? 0);
    expect(picks[0].sameGain).toBe(false);
  });

  it("a limit under the big sash's cost (24g) picks the small one (4g)", () => {
    const { picks } = selectHelpMatches(slots, costOf(PRICES), 10 * GOLD, compareHelpMatches);
    expect(picks).toHaveLength(1);
    expect(picks[0].best.proposed.item_id).toBe(253887);
    expect(picks[0].second).toBeNull();
    expect(picks[0].skippedBest).toEqual({ cost: 24 * GOLD });
  });

  it("re-sorts picks by the gain of what is shown, not the dropped best", () => {
    const other = member("other", {
      class_name: "Mage",
      equipped: [{ slot: "WAIST", item_id: 5002, name: "Flimsy Chain Belt", item_level: 1, inventory_type: "WAIST", enchantments: [] }],
    });
    const two = rankGearOptions([tailor, mage, other], GEAR_FILES, itemList, NO_GEAR);
    // Both wear the same belt, so both rank big first; a limit makes both small, still in member order.
    const { picks } = selectHelpMatches(two, costOf(PRICES), 10 * GOLD, compareHelpMatches);
    expect(picks.map((p) => p.best.beneficiary.slug)).toEqual(["mage", "other"]);
  });
});

describe("matchReagentCost", () => {
  it("is null with no prices or any unpriced reagent, and 0 with nothing to buy", () => {
    const [m] = rankGearOptions(...gearArgs)[0].options;
    expect(matchReagentCost(m, null)).toBeNull();
    expect(matchReagentCost(m, prices({}))).toBeNull();
    expect(matchReagentCost(m, PRICES)).toBe(24 * GOLD);
    expect(matchReagentCost({ ...m, proposed: { ...m.proposed, reagents: [] } }, PRICES)).toBe(0);
  });
});
