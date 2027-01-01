import { ENCHANT_APPLIERS } from "../../data/guild/enchantAppliersData";
import { NO_HELP_ITEMS } from "../../data/guild/guildHelpConfig";
import { MAX_LEVEL } from "../../data/levelCap";
import { PROFESSION_SKILL_LINES } from "../../data/professions/professionSkillLines";
import type { CraftingFileMap } from "../../hooks/useHelpCraftingFiles";
import type { ClientItemList } from "../../types/clientItemList";
import type { GearData } from "../../types/gearData";
import type { EmptyEnchantSlot } from "../../types/guild/emptyEnchantSlot";
import type { GuildHelpFilters } from "../../types/guild/guildHelpFilters";
import type { GuildHelpMember } from "../../types/guild/guildHelpMember";
import type { GuildHelpMode } from "../../types/guild/guildHelpMode";
import type { GuildHelpPick } from "../../types/guild/guildHelpPick";
import type { GuildHelpSlots } from "../../types/guild/guildHelpSlots";
import type { GuildSlotOptions } from "../../types/guild/guildSlotOptions";
import type { SimMemberNote } from "../../types/guild/sim/simMemberNote";
import type { SimMemberSplit } from "../../types/guild/sim/simMemberSplit";
import { compareHelpMatches } from "./compareHelpMatches";
import { emptyEnchantSlots } from "./emptyEnchantSlots";
import { rankEnchantOptions } from "./guildEnchantMatches";
import { rankGearOptions } from "./guildGearMatches";
import { mergeApplierSlots } from "./mergeApplierSlots";
import { selectHelpMatches } from "./selectHelpMatches";
import { simSlotOptions } from "./sim/simSlotOptions";

export interface HelpRankingInput {
  members: readonly GuildHelpMember[];
  sim: SimMemberSplit;
  craftingFiles: CraftingFileMap;
  /** Null when the item list failed to load: weapon speeds are unknown and no gear is ranked. */
  itemList: ClientItemList | null;
  /** Null until the gear sources and facts are loaded. */
  gear: GearData | null;
  /** Whose recipes count: the "Made by" member alone, or the whole guild. */
  crafters: readonly GuildHelpMember[];
  isMadeByPicked: boolean;
  mode: GuildHelpMode;
}

/** Every option per slot, best first, and the notes on who isn't ranked by a simulation. */
export function rankHelpSlots({ members, sim, craftingFiles, itemList, gear, crafters, isMadeByPicked, mode }: HelpRankingInput): GuildHelpSlots & { notes: SimMemberNote[] } {
  const enchantingFile = craftingFiles.get(PROFESSION_SKILL_LINES.enchanting);
  // Without the item list, weapon speeds are unknown, so flat weapon damage isn't weighed.
  const itemsById = itemList?.byId ?? NO_HELP_ITEMS;
  const quick = members.filter((m) => !sim.simulated.has(m.slug));
  const sources = {
    appliers: ENCHANT_APPLIERS,
    kitRecipes: craftingFiles.get(PROFESSION_SKILL_LINES.leatherworking)?.recipes ?? [],
    includeUncrafted: !isMadeByPicked,
  };
  const enchant = enchantingFile ? rankEnchantOptions(quick, enchantingFile, itemsById, crafters, mode, sources) : [];
  const gearSlots = itemList && gear ? rankGearOptions(quick, craftingFiles, itemList, gear, crafters, mode) : [];
  const simulated = simSlotOptions(members, sim.simulated, craftingFiles, itemsById, crafters);

  // The simulation runs crafts only, so simulated members' kits and quest / vendor enchants come from the quick ranking.
  const simulatedAppliers = enchantingFile
    ? rankEnchantOptions(
        members.filter((m) => sim.simulated.has(m.slug)),
        { ...enchantingFile, recipes: [] },
        itemsById,
        crafters,
        mode,
        sources,
      )
    : [];

  return {
    enchant: [...enchant, ...mergeApplierSlots(simulated.enchant, simulatedAppliers)],
    gear: [...gearSlots, ...simulated.gear],
    notes: [...sim.notes, ...simulated.notes],
  };
}

/** Whether a slot passes the tab's type, "Help for" and level filters (the "Made by" filter is `crafters`). */
export function helpSlotFilter({ type, forSlug, maxLevelOnly }: GuildHelpFilters): (slot: GuildSlotOptions) => boolean {
  return (slot) => {
    const m = slot.options[0];
    if (type !== "all" && m.type !== type) return false;
    if (forSlug !== null && m.beneficiary.slug !== forSlug) return false;
    if (maxLevelOnly && m.beneficiary.level < MAX_LEVEL) return false;
    return true;
  };
}

/** The cards: enchants then gear, each biggest worth first, so a small enchant sits below the big ones. */
export function pickHelpCards(slots: GuildHelpSlots, keep: (slot: GuildSlotOptions) => boolean): GuildHelpPick[] {
  return [...selectHelpMatches(slots.enchant.filter(keep), compareHelpMatches), ...selectHelpMatches(slots.gear.filter(keep), compareHelpMatches)];
}

/** The key of a card: one per member, slot and type. */
export function helpPickKey({ best }: GuildHelpPick): string {
  return `${best.type}-${best.beneficiary.slug}-${best.slot.blizzard_slot}`;
}

/** The unenchanted slots with no card, said of the whole guild (so not while the list is one member's crafts or only gear). */
export function helpEmptySlots(
  { members, slots, craftingFiles, itemList, filters, crafter }: {
    members: readonly GuildHelpMember[];
    slots: GuildHelpSlots;
    craftingFiles: CraftingFileMap;
    itemList: ClientItemList | null;
    filters: GuildHelpFilters;
    crafter: GuildHelpMember | null;
  },
): EmptyEnchantSlot[] {
  const { type, mode, forSlug, maxLevelOnly } = filters;
  const enchanting = craftingFiles.get(PROFESSION_SKILL_LINES.enchanting);
  if (!enchanting || crafter || type === "gear") return [];
  const carded = new Set(slots.enchant.map(({ options: [best] }) => `${best.beneficiary.slug}|${best.slot.blizzard_slot}`));
  return emptyEnchantSlots(members, carded, enchanting.recipes, ENCHANT_APPLIERS, itemList?.byId ?? NO_HELP_ITEMS, mode).filter(
    ({ beneficiary }) => (forSlug === null || beneficiary.slug === forSlug) && (!maxLevelOnly || beneficiary.level >= MAX_LEVEL),
  );
}
