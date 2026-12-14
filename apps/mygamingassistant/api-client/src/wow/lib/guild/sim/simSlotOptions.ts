import { BLIZZARD_SLOT_BY_SIM_SLOT } from "../../../data/guild/guildSimConfig";
import { ENCHANTING_SKILL_LINE_ID } from "../../../data/guild/guildHelpConfig";
import { blizzardSlotLabel } from "../blizzardSlotLabel";
import { enchantSlot } from "../../../crafting/cheapestRoute";
import { beneficiaryFor, crafterFor } from "../helpCrafter";
import { slotOptionsFrom } from "../slotOptionsFrom";
import { compareSimMatches } from "./compareSimMatches";
import type { ClientItem } from "../../../types/clientItem";
import type { CraftRecipe, CraftingFile } from "../../../types/crafting";
import type { GuildHelpMember } from "../../../types/guild/guildHelpMember";
import type { GuildMatch, GuildMatchCrafter } from "../../../types/guild/guildMatch";
import type { GuildSlotOptions } from "../../../types/guild/guildSlotOptions";
import type { GuildSimMember } from "../../../types/guild/sim/guildSimMember";
import type { GuildSimOption } from "../../../types/guild/sim/guildSimOption";

interface Recipe {
  recipe: CraftRecipe;
  professionId: number;
}

/** Crafted items by item id and enchants by recipe name: how a sim result names what it tried. */
function indexRecipes(craftingFiles: ReadonlyMap<number, Pick<CraftingFile, "recipes">>) {
  const items = new Map<number, Recipe[]>();
  const enchants = new Map<string, Recipe[]>();
  for (const [professionId, file] of craftingFiles) {
    for (const recipe of file.recipes) {
      const entry = { recipe, professionId };
      if (recipe.enchant) {
        if (professionId === ENCHANTING_SKILL_LINE_ID) enchants.set(recipe.name, [entry]);
      } else if (recipe.creates) {
        items.set(recipe.creates.id, [...(items.get(recipe.creates.id) ?? []), entry]);
      }
    }
  }
  return { items, enchants };
}

/** The wearer first, then the highest skill, then a stable order. */
function bestCrafter(recipes: readonly Recipe[], crafters: readonly GuildHelpMember[], wearer: string) {
  const found: { crafter: GuildMatchCrafter; recipe: CraftRecipe }[] = [];
  for (const member of crafters) {
    for (const { recipe, professionId } of recipes) {
      const crafter = crafterFor(member, professionId);
      if (crafter) found.push({ crafter, recipe });
    }
  }
  return found.sort(
    (a, b) =>
      Number(b.crafter.slug === wearer) - Number(a.crafter.slug === wearer) ||
      b.crafter.skill - a.crafter.skill ||
      a.crafter.slug.localeCompare(b.crafter.slug),
  )[0];
}

function capitalized(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function toMatch(
  option: GuildSimOption,
  member: GuildHelpMember,
  blizzardSlot: string,
  recipes: readonly Recipe[],
  crafters: readonly GuildHelpMember[],
  itemsById: ReadonlyMap<number, ClientItem>,
): GuildMatch | null {
  const knows = crafters.filter((crafter) => option.crafters.includes(crafter.slug));
  const made = bestCrafter(recipes, knows, member.slug);
  if (!made) return null;
  const { recipe, crafter } = made;
  const isItem = option.kind === "item";
  const worn = member.equipped.find((item) => item.slot === blizzardSlot);
  return {
    type: isItem ? "gear" : "enchant",
    crafter,
    beneficiary: beneficiaryFor(member),
    slot: {
      blizzard_slot: blizzardSlot,
      slot_label: (!isItem && enchantSlot(recipe.name)) || blizzardSlotLabel(blizzardSlot),
    },
    worn: worn ? { item_id: worn.item_id, name: worn.name, item_level: worn.item_level } : null,
    proposed: {
      spell: recipe.spell,
      name: option.name,
      item_id: isItem ? option.candidate_id : null,
      item_level: isItem ? (itemsById.get(option.candidate_id)?.itemLevel ?? null) : null,
      reagents: recipe.reagents,
      effect: isItem ? null : (recipe.effect ?? null),
      needs: option.needs === null ? null : capitalized(option.needs),
    },
    upgrade: null,
    score: option.metrics.reduce((sum, metric) => sum + (metric.gain ?? 0), 0),
    sim: {
      verdict: option.verdict,
      metrics: option.metrics,
      notCounted: option.not_counted,
      computedAt: option.computed_at,
    },
  };
}

/**
 * Each simulated member's options as the tab's slots, best first, one group per member, Blizzard slot and
 * type. `crafters` limits whose recipes count, as for quick picks. A main hand holds the sim's one- and
 * two-handed results together.
 */
export function simSlotOptions(
  members: readonly GuildHelpMember[],
  simulated: ReadonlyMap<string, GuildSimMember>,
  craftingFiles: ReadonlyMap<number, Pick<CraftingFile, "recipes">>,
  itemsById: ReadonlyMap<number, ClientItem>,
  crafters: readonly GuildHelpMember[] = members,
): { enchant: GuildSlotOptions[]; gear: GuildSlotOptions[] } {
  const index = indexRecipes(craftingFiles);
  const groups = new Map<string, GuildMatch[]>();
  for (const member of members) {
    for (const { slot, options } of simulated.get(member.slug)?.slots ?? []) {
      const blizzardSlot = BLIZZARD_SLOT_BY_SIM_SLOT[slot];
      for (const option of options) {
        const recipes =
          option.kind === "item" ? index.items.get(option.candidate_id) : index.enchants.get(option.name);
        const match = recipes && toMatch(option, member, blizzardSlot, recipes, crafters, itemsById);
        if (!match) continue;
        const key = `${match.type}|${member.slug}|${blizzardSlot}`;
        const group = groups.get(key) ?? [];
        groups.set(key, group);
        group.push(match);
      }
    }
  }
  const slots = [...groups.values()].map((group) => slotOptionsFrom(group.sort(compareSimMatches)));
  return {
    enchant: slots.filter((slot) => slot.options[0].type === "enchant"),
    gear: slots.filter((slot) => slot.options[0].type === "gear"),
  };
}
