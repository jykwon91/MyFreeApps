/**
 * Help each other: every slot worn unenchanted gets its best two enchants the guild knows, however small,
 * with the small ones marked and ranked below the big ones. Real recipes and their real tooltip text
 * (enchanting.json + recipeSpells.json); the members are made up.
 *
 * Abilities: 7685 → 13948 Gloves - Minor Haste, 7659 → 13815 Gloves - Agility, 7668 → 13887 Gloves - Strength,
 * 4402 → 7863 Boots - Minor Stamina, 7524 → 13687 Boots - Lesser Spirit, 4362 → 7771 Cloak - Minor Protection,
 * 54401 → 1248458 Bracer - Minor Intellect, 7425 → 13501 Bracer - Lesser Stamina,
 * 4369 → 7793 2H Weapon - Lesser Intellect.
 */
import { describe, expect, it } from "vitest";
import enchantingFile from "@mygamingassistant/api-client/wow/data/professions/crafting/enchanting.json";
import { PROFESSION_SKILL_LINES } from "@mygamingassistant/api-client/wow/data/professions/professionSkillLines";
import { compareHelpMatches } from "@mygamingassistant/api-client/wow/lib/guild/compareHelpMatches";
import { rankEnchantOptions } from "@mygamingassistant/api-client/wow/lib/guild/guildEnchantMatches";
import { isSmallGain } from "@mygamingassistant/api-client/wow/lib/guild/isSmallGain";
import { selectHelpMatches } from "@mygamingassistant/api-client/wow/lib/guild/selectHelpMatches";
import type { ClientItem } from "@mygamingassistant/api-client/wow/types/clientItem";
import type { CraftingFile } from "@mygamingassistant/api-client/wow/types/crafting";
import type { GuildHelpEquippedItem } from "@mygamingassistant/api-client/wow/types/guild/guildHelpEquippedItem";
import type { GuildHelpMember } from "@mygamingassistant/api-client/wow/types/guild/guildHelpMember";
import type { GuildMemberTalentTree } from "@mygamingassistant/api-client/wow/types/guild/guildMemberTalentTree";

const FILE = enchantingFile as Pick<CraftingFile, "recipes">;
const NO_ITEMS: ReadonlyMap<number, ClientItem> = new Map();
const AFFLICTION: GuildMemberTalentTree[] = [{ tree_id: 355, points: 31 }];
const PROTECTION: GuildMemberTalentTree[] = [{ tree_id: 257, points: 31 }];

function member(slug: string, opts: Partial<GuildHelpMember> = {}): GuildHelpMember {
  return {
    slug, name: slug, surname: "", class_name: "Warlock", level: 50, equipped: [], recipe_ability_ids: [],
    professions: [], professions_known: true, talents: null, ...opts,
  };
}

const enchanter = member("enchanter", {
  class_name: "Mage",
  recipe_ability_ids: [7685, 7659, 7668, 4402, 7524, 4362, 54401, 7425, 4369],
  professions: [{ profession_id: PROFESSION_SKILL_LINES.enchanting, name: "Enchanting", skill: 300, max_skill: 300 }],
});

const worn = (
  slot: string,
  inventoryType: string,
  enchantments: string[] = [],
  permanentlyEnchanted: boolean | null = enchantments.length > 0,
): GuildHelpEquippedItem => ({
  slot, item_id: 1, name: `Worn ${slot}`, item_level: 50, inventory_type: inventoryType, enchantments,
  permanently_enchanted: permanentlyEnchanted,
});
const GEAR = [worn("HANDS", "HAND"), worn("FEET", "FEET"), worn("BACK", "CLOAK"), worn("WRIST", "WRIST")];

/** Each card as the tab orders it: slot, best, second best, whether the best is small. */
function cards(members: GuildHelpMember[]) {
  const slots = rankEnchantOptions([enchanter, ...members], FILE, NO_ITEMS);
  return selectHelpMatches(slots, compareHelpMatches).map(({ best, second }) => ({
    slot: best.slot.blizzard_slot,
    best: best.proposed.name,
    second: second?.proposed.name ?? null,
    small: isSmallGain(best.upgrade!),
  }));
}

describe("every empty enchant slot gets its best two enchants", () => {
  it("a Warlock: Minor Haste leads the gloves, and the small boots and cloak enchants still show, below", () => {
    const warlock = member("lock", { equipped: GEAR, talents: AFFLICTION });
    expect(cards([warlock])).toEqual([
      // +1% casting speed is worth about 6 spell power; +7 Agility a token 0.35.
      { slot: "HANDS", best: "Enchant Gloves - Minor Haste", second: "Enchant Gloves - Agility", small: false },
      { slot: "WRIST", best: "Enchant Bracer - Minor Intellect", second: "Enchant Bracer - Lesser Stamina", small: false },
      // +4 Spirit (0.4) and +3 Stamina (0.3): small, but the slot is empty, so they show.
      { slot: "FEET", best: "Enchant Boots - Lesser Spirit", second: "Enchant Boots - Minor Stamina", small: true },
      // 10 armor: something, if very little.
      { slot: "BACK", best: "Enchant Cloak - Minor Protection", second: null, small: true },
    ]);
  });

  it("never offers what the wearer can't use: no +7 Strength gloves for a Warlock", () => {
    const warlock = member("lock", { equipped: [worn("HANDS", "HAND")], talents: AFFLICTION });
    const names = rankEnchantOptions([enchanter, warlock], FILE, NO_ITEMS)[0].options.map((m) => m.proposed.name);
    expect(names).not.toContain("Enchant Gloves - Strength");
  });

  it("a tank: Stamina leads the boots and bracers, and haste is read for the gloves too", () => {
    const tank = member("tank", { class_name: "Warrior", equipped: GEAR, talents: PROTECTION });
    expect(cards([tank])).toEqual([
      // Protection weights: Agility 0.59, Strength 0.33, haste 1.69 a percent.
      { slot: "HANDS", best: "Enchant Gloves - Agility", second: "Enchant Gloves - Strength", small: false },
      // Intellect is worth nothing to a Protection Warrior: no 2nd best rather than a useless one.
      { slot: "WRIST", best: "Enchant Bracer - Lesser Stamina", second: null, small: false },
      { slot: "FEET", best: "Enchant Boots - Minor Stamina", second: "Enchant Boots - Lesser Spirit", small: false },
      { slot: "BACK", best: "Enchant Cloak - Minor Protection", second: null, small: true },
    ]);
    const gloves = rankEnchantOptions([enchanter, tank], FILE, NO_ITEMS).find((slot) => slot.options[0].slot.blizzard_slot === "HANDS")!;
    expect(gloves.options.map((m) => m.proposed.name)).toContain("Enchant Gloves - Minor Haste");
  });

  it("leaves an enchanted slot alone", () => {
    const warlock = member("lock", { equipped: [worn("HANDS", "HAND", ["+7 Agility"])], talents: AFFLICTION });
    expect(rankEnchantOptions([enchanter, warlock], FILE, NO_ITEMS)).toEqual([]);
  });

  it("a temporary weapon buff (a Spellstone, an oil, a stone) is not an enchant: the slot still gets one", () => {
    const staff = worn("MAIN_HAND", "TWOHWEAPON", ["Spellstone 3"], false);
    const warlock = member("lock", { equipped: [staff], talents: AFFLICTION });
    const names = rankEnchantOptions([enchanter, warlock], FILE, NO_ITEMS).flatMap((s) => s.options.map((m) => m.proposed.name));
    expect(names).toEqual(["Enchant 2H Weapon - Lesser Intellect"]);
  });

  it("a weapon with a permanent enchant and an oil on top is left alone", () => {
    const staff = worn("MAIN_HAND", "TWOHWEAPON", ["Enchanted: +5 Intellect", "Brilliant Wizard Oil"], true);
    const warlock = member("lock", { equipped: [staff], talents: AFFLICTION });
    expect(rankEnchantOptions([enchanter, warlock], FILE, NO_ITEMS)).toEqual([]);
  });

  it("a sheet that does not say whether the enchant is permanent counts any enchant line, as before", () => {
    const staff = worn("MAIN_HAND", "TWOHWEAPON", ["Spellstone 3"], null);
    const warlock = member("lock", { equipped: [staff], talents: AFFLICTION });
    expect(rankEnchantOptions([enchanter, warlock], FILE, NO_ITEMS)).toEqual([]);
  });
});
