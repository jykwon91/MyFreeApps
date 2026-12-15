/**
 * Help each other: armor kits and quest / vendor enchants beside Enchanting, and why a slot has no card.
 * Real data (enchantAppliers.json, leatherworking.json, enchanting.json); the members are made up.
 *
 * Abilities: 55027 → spell 1254966 Mystic Rugged Armor Kit; 55157 → 1255096 Mystic Heavy Armor Kit; 11395 → 20025 Chest - Greater Stats, 7532 → 13700
 * Chest - Lesser Stats; 7685 → Gloves -
 * Minor Haste, 7659 → Gloves - Agility.
 */
import { describe, expect, it } from "vitest";
import { render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import GuildEmptySlots from "@/games/wow-forever/components/guild/GuildEmptySlots";
import GuildMatchCard from "@/games/wow-forever/components/guild/GuildMatchCard";
import { ENCHANT_APPLIERS } from "@mygamingassistant/api-client/wow/data/guild/enchantAppliersData";
import enchantingFile from "@mygamingassistant/api-client/wow/data/professions/crafting/enchanting.json";
import leatherworkingFile from "@mygamingassistant/api-client/wow/data/professions/crafting/leatherworking.json";
import { PROFESSION_SKILL_LINES } from "@mygamingassistant/api-client/wow/data/professions/professionSkillLines";
import { emptyEnchantSlots } from "@mygamingassistant/api-client/wow/lib/guild/emptyEnchantSlots";
import { rankEnchantOptions } from "@mygamingassistant/api-client/wow/lib/guild/guildEnchantMatches";
import { mergeApplierSlots } from "@mygamingassistant/api-client/wow/lib/guild/mergeApplierSlots";
import { selectHelpMatches } from "@mygamingassistant/api-client/wow/lib/guild/selectHelpMatches";
import type { CraftingFile } from "@mygamingassistant/api-client/wow/types/crafting";
import type { GuildHelpEquippedItem } from "@mygamingassistant/api-client/wow/types/guild/guildHelpEquippedItem";
import type { GuildHelpMember } from "@mygamingassistant/api-client/wow/types/guild/guildHelpMember";

const ENCHANTING_FILE = enchantingFile as Pick<CraftingFile, "recipes">;
const KIT_RECIPES = (leatherworkingFile as unknown as CraftingFile).recipes;
const SOURCES = { appliers: ENCHANT_APPLIERS, kitRecipes: KIT_RECIPES, includeUncrafted: true };
const MYSTIC_RUGGED = 55027;
const MYSTIC_HEAVY = 55157;
const GLOVES_HASTE = 7685;
const GLOVES_AGILITY = 7659;
const CHEST_GREATER_STATS = 11395;
const CHEST_LESSER_STATS = 7532;

function member(slug: string, opts: Partial<GuildHelpMember> = {}): GuildHelpMember {
  return {
    slug, name: slug, surname: "", class_name: "Warlock", level: 60, equipped: [], recipe_ability_ids: [],
    professions: [], professions_known: true, talents: [{ tree_id: 355, points: 31 }], ...opts,
  };
}

const tank = (opts: Partial<GuildHelpMember> = {}) =>
  member("tank", { class_name: "Warrior", talents: [{ tree_id: 257, points: 31 }], ...opts });

const crafterOf = (slug: string, professionId: number, name: string, ids: number[]) =>
  member(slug, {
    class_name: "Mage", talents: null, recipe_ability_ids: ids,
    professions: [{ profession_id: professionId, name, skill: 300, max_skill: 300 }],
  });
const enchanter = crafterOf("enchanter", PROFESSION_SKILL_LINES.enchanting, "Enchanting", [CHEST_GREATER_STATS, CHEST_LESSER_STATS]);
const skinner = crafterOf("skinner", PROFESSION_SKILL_LINES.leatherworking, "Leatherworking", [MYSTIC_RUGGED]);

const worn = (slot: string, opts: Partial<GuildHelpEquippedItem> = {}): GuildHelpEquippedItem => ({
  slot, item_id: 1, name: `Worn ${slot}`, item_level: 60, inventory_type: slot, enchantments: [],
  permanently_enchanted: false, ...opts,
});

function rank(members: GuildHelpMember[], crafters = members, includeUncrafted = true) {
  return rankEnchantOptions(members, ENCHANTING_FILE, new Map(), crafters, "pve", { ...SOURCES, includeUncrafted });
}
const slotOf = (slots: ReturnType<typeof rank>, blizzardSlot: string) =>
  slots.find((slot) => slot.options[0].slot.blizzard_slot === blizzardSlot)!;
const names = (slots: ReturnType<typeof rank>, blizzardSlot: string) =>
  slotOf(slots, blizzardSlot).options.map((m) => m.proposed.name);

function card(members: GuildHelpMember[], blizzardSlot: string) {
  const [pick] = selectHelpMatches([slotOf(rank(members), blizzardSlot)]);
  return render(<MemoryRouter><ul><GuildMatchCard pick={pick} prices={undefined} /></ul></MemoryRouter>);
}

describe("armor kits rank with Enchanting", () => {
  it("a guild-made kit sits between the two enchants, by worth, naming who makes it and its materials", () => {
    const lock = member("lock", { equipped: [worn("HANDS")] });
    const gloves = crafterOf("enchanter", PROFESSION_SKILL_LINES.enchanting, "Enchanting", [GLOVES_HASTE, GLOVES_AGILITY]);
    const heavySkinner = crafterOf("skinner", PROFESSION_SKILL_LINES.leatherworking, "Leatherworking", [MYSTIC_HEAVY]);
    const options = slotOf(rank([gloves, heavySkinner, lock]), "HANDS").options;
    const made = options.filter((m) => m.crafter).map((m) => [m.proposed.name, m.crafter!.slug]);
    expect(made).toEqual([
      ["Enchant Gloves - Minor Haste", "enchanter"],
      ["Mystic Heavy Armor Kit", "skinner"],
      ["Enchant Gloves - Agility", "enchanter"],
    ]);
    const kit = options.find((m) => m.proposed.name === "Mystic Heavy Armor Kit")!;
    expect(kit.proposed.reagents).toEqual(KIT_RECIPES.find((r) => r.spell === 1255096)!.reagents);
  });

  it("says nobody in the guild makes a kit, still with its materials", () => {
    const lock = member("lock", { equipped: [worn("HANDS")] });
    card([lock], "HANDS");
    const [best] = screen.getAllByTestId("guild-match-option");
    expect(within(best).getByTestId("guild-match-nobody").textContent).toBe(
      "Nobody in the guild makes this - buy the kit or find a crafter",
    );
    expect(within(best).getByRole("list", { name: "Reagents for Mystic Rugged Armor Kit" })).toBeTruthy();
  });

  it("on equal worth a guild-made kit comes before one nobody makes", () => {
    const [kit] = ENCHANT_APPLIERS.filter((a) => a.name === "Mystic Rugged Armor Kit");
    const twin = { ...kit, name: "Twin Kit", spell: 1, craft: { ...kit.craft!, spell: 1254965 } };
    const lock = member("lock", { equipped: [worn("HANDS")] });
    const slots = rankEnchantOptions([skinner, lock], ENCHANTING_FILE, new Map(), undefined, "pve", {
      ...SOURCES, appliers: [twin, kit],
    });
    expect(names(slots, "HANDS")).toEqual(["Mystic Rugged Armor Kit", "Twin Kit"]);
  });

  it("with Made by someone, offers only what that member makes", () => {
    const lock = member("lock", { equipped: [worn("CHEST"), worn("HEAD")] });
    const slots = rank([skinner, lock], [skinner], false);
    expect(slots.map((s) => s.options.map((m) => m.proposed.name))).toEqual([["Mystic Rugged Armor Kit"]]);
  });

  it("leaves out a kit the worn item is too low for", () => {
    const lock = member("lock", { equipped: [worn("CHEST", { item_level: 20 })] });
    const found = names(rank([lock]), "CHEST");
    expect(found).not.toContain("Mystic Rugged Armor Kit");
    expect(found).not.toContain("Mystic Thick Armor Kit");
    expect(found[0]).toBe("Mystic Heavy Armor Kit");
  });

  it("a temporary buff doesn't block the slot", () => {
    const lock = member("lock", { equipped: [worn("CHEST", { enchantments: ["Temporary buff"] })] });
    expect(names(rank([lock]), "CHEST")[0]).toBe("Mystic Rugged Armor Kit");
  });
});

describe("quest and vendor enchants", () => {
  it("a Head card shows the Arcanum of Focus with who gives it and what to turn in", () => {
    const lock = member("lock", { equipped: [worn("HEAD")] });
    card([lock], "HEAD");
    const second = screen.getAllByTestId("guild-match-option")[1];
    expect(second.textContent).toContain("Arcanum of Focus");
    expect(within(second).getByTestId("guild-match-source").textContent).toBe("Quest from Lorekeeper Lydros (Dire Maul)");
    expect(within(second).queryByTestId("guild-match-unconfirmed")).toBeNull();
    expect(within(second).queryByTestId("guild-match-nobody")).toBeNull();
  });

  it("labels what only Classic data says is available", () => {
    const lock = member("lock", { equipped: [worn("HEAD")] });
    card([lock], "HEAD");
    const [best] = screen.getAllByTestId("guild-match-option");
    expect(best.textContent).toContain("Hoodoo Hex");
    expect(within(best).getByTestId("guild-match-unconfirmed").textContent).toBe("Availability in Forever not confirmed");
  });

  it("offers a class enchant only to that class, and nothing worth nothing", () => {
    const found = rank([member("lock", { equipped: [worn("HEAD")] }), tank({ equipped: [worn("HEAD")] })]);
    const options = (slug: string) => found.find((s) => s.options[0].beneficiary.slug === slug)!.options;
    expect(options("lock").map((m) => m.proposed.name)).not.toContain("Presence of Might");
    expect(options("tank")[0].proposed.name).toBe("Presence of Might");
    expect(options("tank").every((m) => m.score > 0)).toBe(true);
    expect(options("tank").map((m) => m.proposed.name)).not.toContain("Arcanum of Focus");
  });

  it("asks a level of the wearer", () => {
    const low = member("lock", { level: 49, equipped: [worn("HEAD")] });
    expect(rank([low])).toEqual([]);
  });
});

describe("simulated members' slots", () => {
  const sim = () => rankEnchantOptions([tank({ equipped: [worn("CHEST"), worn("LEGS")] })], ENCHANTING_FILE, new Map(), [enchanter, tank()]);
  const appliers = () => rankEnchantOptions([tank({ equipped: [worn("CHEST"), worn("LEGS")] })], { recipes: [] }, new Map(), [], "pve", SOURCES);

  it("keeps the simulated card, naming the kits it didn't run, and adds a card for the other slots", () => {
    const merged = mergeApplierSlots(sim(), appliers());
    const picks = selectHelpMatches(merged);
    expect(picks.map((p) => [p.best.slot.blizzard_slot, p.best.proposed.name, p.notSimulated ?? []])).toEqual([
      ["CHEST", "Enchant Chest - Greater Stats", ["Wild Leather Armor Kit", "Rugged Armor Kit"]],
      ["LEGS", "Presence of Might", []],
    ]);
  });
});

describe("unenchanted slots with no card", () => {
  const reasons = (who: GuildHelpMember, carded: string[] = []) =>
    emptyEnchantSlots([who], new Set(carded), ENCHANTING_FILE.recipes as CraftingFile["recipes"], ENCHANT_APPLIERS, new Map(), "pve")
      .map((slot) => [slot.blizzardSlot, slot.reason]);

  it("says why for each", () => {
    const lock = member("lock", {
      equipped: [
        worn("WAIST"),
        worn("MAIN_HAND", { inventory_type: "WEAPON" }),
        worn("OFF_HAND", { inventory_type: "HOLDABLE" }),
        worn("RANGED", { inventory_type: "RANGEDRIGHT" }),
        worn("BACK", { inventory_type: "CLOAK" }),
        worn("HEAD"),
      ],
    });
    expect(reasons(lock, ["lock|HEAD"])).toEqual([["MAIN_HAND", "nobodyMakes"], ["BACK", "nobodyMakes"]]);
    expect(reasons(member("low", { level: 20, equipped: [worn("HEAD")] }))).toEqual([["HEAD", "noneAtLevel"]]);
    expect(reasons(member("tank", { class_name: "Warrior", equipped: [worn("WAIST")] }))).toEqual([]);
  });

  it("shows the words, and nothing for a slot with a permanent enchant", () => {
    const lock = member("lock", { equipped: [worn("HEAD", { permanently_enchanted: true })] });
    expect(reasons(lock)).toEqual([]);
    render(
      <MemoryRouter>
        <GuildEmptySlots
          slots={[{ beneficiary: { slug: "lock", name: "lock", surname: "", class_name: "Warlock", level: 60 }, blizzardSlot: "NECK", reason: "none" }]}
        />
      </MemoryRouter>,
    );
    expect(screen.getByTestId("help-empty-slots").textContent).toContain("Neck: No enchant exists for this slot");
  });
});
