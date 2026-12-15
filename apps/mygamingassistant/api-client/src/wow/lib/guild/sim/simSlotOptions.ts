import { BLIZZARD_SLOT_BY_SIM_SLOT } from "../../../data/guild/guildSimConfig";
import { blizzardSlotLabel } from "../blizzardSlotLabel";
import { enchantSlot } from "../../../crafting/cheapestRoute";
import { beneficiaryFor, crafterFor } from "../helpCrafter";
import { slotOptionsFrom } from "../slotOptionsFrom";
import { compareSimMatches } from "./compareSimMatches";
import { indexRecipes, type IndexedRecipe } from "./indexRecipes";
import { notComparedCrafts } from "./notComparedCrafts";
import { showsSimOption } from "./showsSimOption";
import type { ClientItem } from "../../../types/clientItem";
import type { CraftRecipe, CraftingFile } from "../../../types/crafting";
import type { GuildHelpMember } from "../../../types/guild/guildHelpMember";
import type { GuildMatch, GuildMatchCrafter } from "../../../types/guild/guildMatch";
import type { GuildSlotOptions } from "../../../types/guild/guildSlotOptions";
import type { GuildSimMember } from "../../../types/guild/sim/guildSimMember";
import type { GuildSimOption } from "../../../types/guild/sim/guildSimOption";
import type { SimMemberNote } from "../../../types/guild/sim/simMemberNote";
import type { SimNotComparedCraft } from "../../../types/guild/sim/simNotComparedCraft";
import type { SimResistanceChange } from "../../../types/guild/sim/simResistanceChange";
import type { SimResistSchool } from "../../../types/guild/sim/simResistSchool";
import type { SimUncomparedCraft } from "../../../types/guild/sim/simUncomparedCraft";

/** The wearer first, then the highest skill, then a stable order. */
function bestCrafter(recipes: readonly IndexedRecipe[], crafters: readonly GuildHelpMember[], wearer: string) {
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
  recipes: readonly IndexedRecipe[],
  crafters: readonly GuildHelpMember[],
  itemsById: ReadonlyMap<number, ClientItem>,
  stored: Pick<GuildSimMember, "not_counted">,
  notCompared: SimNotComparedCraft[],
  resist: Omit<SimResistanceChange, "after"> | null,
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
    applier: null,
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
      wornAssumed: stored.not_counted.assumed,
      memberAssumptions: stored.not_counted.assumptions,
      notCompared,
      resistance: resist && option.resistance !== null ? { ...resist, after: option.resistance } : null,
    },
  };
}

/** `${type}|${blizzard slot}`: what a card is of, for one member. */
function uncomparedByCard(crafts: readonly SimUncomparedCraft[]) {
  const cards = new Map<string, SimUncomparedCraft[]>();
  for (const craft of crafts) {
    const key = `${craft.kind === "item" ? "gear" : "enchant"}|${BLIZZARD_SLOT_BY_SIM_SLOT[craft.slot]}`;
    cards.set(key, [...(cards.get(key) ?? []), craft]);
  }
  return cards;
}

/** The results a card list is built from: the usual ranking, or one school's resistance fight. */
function resultsFor(stored: GuildSimMember, school: SimResistSchool | null) {
  if (school === null) return { slots: stored.slots, resist: null };
  const fight = stored.resistance.find((entry) => entry.school === school);
  return fight ? { slots: fight.slots, resist: { school, worn: fight.worn } } : null;
}

/**
 * Each simulated member's options as the tab's slots, best first, one group per member, Blizzard slot and
 * type. `crafters` limits whose recipes count, as for quick picks. A main hand holds the sim's one- and
 * two-handed results together. An enchant judged no upgrade shows only on an unenchanted slot
 * (`showsSimOption`), ranked below the upgrades. `notes` names the crafts the sim can't run for slots that
 * have no card.
 * With a `school`, the options are those of its resistance fight, for the members who have one.
 */
export function simSlotOptions(
  members: readonly GuildHelpMember[],
  simulated: ReadonlyMap<string, GuildSimMember>,
  craftingFiles: ReadonlyMap<number, Pick<CraftingFile, "recipes">>,
  itemsById: ReadonlyMap<number, ClientItem>,
  crafters: readonly GuildHelpMember[] = members,
  school: SimResistSchool | null = null,
): { enchant: GuildSlotOptions[]; gear: GuildSlotOptions[]; notes: SimMemberNote[] } {
  const index = indexRecipes(craftingFiles);
  const chosen = new Set(crafters.map((crafter) => crafter.slug));
  const groups = new Map<string, GuildMatch[]>();
  const notes: SimMemberNote[] = [];
  for (const member of members) {
    const stored = simulated.get(member.slug);
    const results = stored && resultsFor(stored, school);
    if (!stored || !results) continue;
    const uncompared = new Map<string, SimNotComparedCraft[]>();
    // The crafts the sim can't run were never sorted by school, so a resistance fight's cards don't name them.
    const cantRun = school === null ? stored.not_counted.crafts : [];
    for (const [card, crafts] of uncomparedByCard(cantRun)) {
      const found = notComparedCrafts(crafts, index, chosen, itemsById);
      if (found.length > 0) uncompared.set(card, found);
    }
    for (const { slot, options } of results.slots) {
      const blizzardSlot = BLIZZARD_SLOT_BY_SIM_SLOT[slot];
      const worn = member.equipped.find((item) => item.slot === blizzardSlot);
      for (const option of options) {
        if (!showsSimOption(option, worn)) continue;
        const recipes =
          option.kind === "item" ? index.items.get(option.candidate_id) : index.enchants.get(option.name);
        const card = `${option.kind === "item" ? "gear" : "enchant"}|${blizzardSlot}`;
        const match =
          recipes &&
          toMatch(option, member, blizzardSlot, recipes, crafters, itemsById, stored, uncompared.get(card) ?? [], results.resist);
        if (!match) continue;
        const key = `${match.type}|${member.slug}|${blizzardSlot}`;
        const group = groups.get(key) ?? [];
        groups.set(key, group);
        group.push(match);
      }
    }
    const bySlot = new Map<string, SimNotComparedCraft[]>();
    for (const [card, crafts] of uncompared) {
      const [type, blizzardSlot] = card.split("|");
      if (groups.has(`${type}|${member.slug}|${blizzardSlot}`)) continue;
      const label = blizzardSlotLabel(blizzardSlot);
      bySlot.set(label, [...(bySlot.get(label) ?? []), ...crafts]);
    }
    if (bySlot.size > 0) {
      const slots = [...bySlot].map(([label, crafts]) => ({ label, crafts }));
      notes.push({ slug: member.slug, kind: "notCompared", slots });
    }
  }
  const slots = [...groups.values()].map((group) => slotOptionsFrom(group.sort(compareSimMatches)));
  return {
    enchant: slots.filter((slot) => slot.options[0].type === "enchant"),
    gear: slots.filter((slot) => slot.options[0].type === "gear"),
    notes,
  };
}
