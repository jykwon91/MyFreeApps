/**
 * Finds enchant opportunities: a permanent enchant for a slot member B wears unenchanted that adds something
 * B's class uses — an Enchanting recipe member A knows, an armor kit, or a quest / vendor enchant
 * (`applierMatches`).
 *
 * Each enchant is valued with B's stat weights (their spec's, else their
 * class's leveling weights): +7 Strength is worth nothing to a Warlock, so it
 * is never suggested to one. Anything worth more than nothing is offered, however
 * small (an empty slot gains from it), told in points of B's best main stat so a
 * small one shows as small. Between crafters of the same enchant, the wearer
 * making it themselves wins, then the highest skill (`compareEnchantOptions`).
 */
import { isPermanentlyEnchanted } from "./isPermanentlyEnchanted";
import { enchantSlot } from "../../crafting/cheapestRoute";
import { ENCHANTING_SKILL_LINE_ID } from "../../data/guild/guildHelpConfig";
import type { StatWeights } from "../../data/weights/statWeights";
import { recipeSpell } from "../character/recipeSpell";
import { applierMatches } from "./applierMatches";
import { compareEnchantOptions } from "./compareEnchantOptions";
import { enchantEffect } from "./enchantEffect";
import { enchantUpgrade } from "./enchantUpgrade";
import { enchantValue } from "./enchantValue";
import { guildHelpWeights } from "./guildHelpWeights";
import { beneficiaryFor, crafterFor } from "./helpCrafter";
import { itemMatchesEnchantSlot } from "./itemMatchesEnchantSlot";
import { slotOptionsFrom } from "./slotOptionsFrom";
import type { ClientItem } from "../../types/clientItem";
import type { CraftingFile } from "../../types/crafting";
import type { EnchantApplierSources } from "../../types/guild/enchantApplierSources";
import type { GuildHelpMember } from "../../types/guild/guildHelpMember";
import type { GuildHelpMode } from "../../types/guild/guildHelpMode";
import type { GuildMatch } from "../../types/guild/guildMatch";
import type { GuildSlotOptions } from "../../types/guild/guildSlotOptions";
import type { ScoredEnchant } from "../../types/guild/scoredEnchant";

/**
 * Compute all enchant matches from the members' stored sheets and the
 * Enchanting crafting file. `itemsById` gives worn weapons' speed, so flat
 * weapon damage can be weighed as DPS. `crafters` (default: every member)
 * limits whose enchants count; `mode` picks PvE or PvP weights. `appliers` adds the
 * armor kits and quest / vendor enchants to the same slots.
 * Returns every enchant option per (beneficiary, slot), best first.
 */
export function rankEnchantOptions(
  members: readonly GuildHelpMember[],
  enchantingFile: Pick<CraftingFile, "recipes">,
  itemsById: ReadonlyMap<number, ClientItem>,
  crafters: readonly GuildHelpMember[] = members,
  mode: GuildHelpMode = "pve",
  appliers: EnchantApplierSources | null = null,
): GuildSlotOptions[] {
  // Spell → enchant recipe, only for enchants whose effect a stat weight can score.
  const enchantBySpell = new Map<number, ScoredEnchant>();
  for (const recipe of enchantingFile.recipes) {
    if (!recipe.enchant) continue;
    const effect = enchantEffect(recipe.effect ?? null);
    if (effect) enchantBySpell.set(recipe.spell, { recipe, effect });
  }
  const weightsCache = new Map<string, StatWeights | null>();
  const weightsFor = (member: GuildHelpMember) => {
    if (!weightsCache.has(member.slug)) weightsCache.set(member.slug, guildHelpWeights(member, mode));
    return weightsCache.get(member.slug) ?? null;
  };

  // Key: "beneficiary_slug|blizzard_slot" → every enchant option found for it.
  const options = new Map<string, GuildMatch[]>();

  for (const crafter of crafters) {
    const crafterEnch = crafter.professions.find((p) => p.profession_id === ENCHANTING_SKILL_LINE_ID);
    if (!crafterEnch) continue;

    const knownEnchants: ScoredEnchant[] = [];
    for (const abilityId of crafter.recipe_ability_ids) {
      const spell = recipeSpell(abilityId);
      if (spell === null) continue;
      const enchant = enchantBySpell.get(spell);
      if (enchant) knownEnchants.push(enchant);
    }
    if (knownEnchants.length === 0) continue;

    for (const beneficiary of members) {
      const weights = weightsFor(beneficiary);
      if (!weights) continue;
      for (const item of beneficiary.equipped) {
        if (isPermanentlyEnchanted(item)) continue;
        const weaponSpeed = itemsById.get(item.item_id)?.weapon?.speed ?? null;

        for (const { recipe, effect } of knownEnchants) {
          const slot = enchantSlot(recipe.name);
          if (!slot || !itemMatchesEnchantSlot(item, slot)) continue;
          const value = enchantValue(effect, weights, weaponSpeed);
          if (value <= 0) continue; // nothing they'd use

          const key = `${beneficiary.slug}|${item.slot}`;
          const matchCrafter = crafterFor(crafter, ENCHANTING_SKILL_LINE_ID);
          if (!matchCrafter) continue;

          const slotOptions = options.get(key) ?? [];
          options.set(key, slotOptions);
          slotOptions.push({
            type: "enchant",
            crafter: matchCrafter,
            applier: null,
            beneficiary: beneficiaryFor(beneficiary),
            slot: { blizzard_slot: item.slot, slot_label: slot },
            worn: { item_id: item.item_id, name: item.name, item_level: item.item_level },
            proposed: {
              spell: recipe.spell,
              name: recipe.name,
              item_id: null,
              item_level: null,
              reagents: recipe.reagents,
              effect: recipe.effect ?? null,
              needs: null,
            },
            upgrade: enchantUpgrade(value, weights),
            score: value,
            sim: null,
          });
        }
      }
    }
  }

  if (appliers) {
    for (const beneficiary of members) {
      const weights = weightsFor(beneficiary);
      if (!weights) continue;
      for (const item of beneficiary.equipped) {
        if (isPermanentlyEnchanted(item)) continue;
        const found = applierMatches(beneficiary, item, weights, appliers, crafters);
        if (found.length === 0) continue;
        const key = `${beneficiary.slug}|${item.slot}`;
        options.set(key, [...(options.get(key) ?? []), ...found]);
      }
    }
  }

  const slots: GuildSlotOptions[] = [];
  for (const slotOptions of options.values()) {
    // Array.sort is stable: options that tie completely keep the order they were found in.
    slots.push(slotOptionsFrom(slotOptions.sort(compareEnchantOptions)));
  }
  return slots;
}

/** The best enchant for each (beneficiary, slot). */
export function computeEnchantMatches(...args: Parameters<typeof rankEnchantOptions>): GuildMatch[] {
  return rankEnchantOptions(...args).map((slot) => slot.options[0]);
}
