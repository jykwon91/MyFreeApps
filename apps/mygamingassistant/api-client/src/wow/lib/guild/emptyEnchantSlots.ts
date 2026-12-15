/** The worn, unenchanted enchantable slots that got no card, each with why. */
import { enchantSlot } from "../../crafting/cheapestRoute";
import { ENCHANTABLE_SLOTS, UNENCHANTABLE_INVENTORY_TYPES } from "../../data/guild/enchantApplierConfig";
import { recipeSpell } from "../character/recipeSpell";
import { applierFitsSlot, applierUsable } from "./applierFits";
import { applierValue } from "./applierValue";
import { enchantEffect } from "./enchantEffect";
import { enchantValue } from "./enchantValue";
import { guildHelpWeights } from "./guildHelpWeights";
import { beneficiaryFor } from "./helpCrafter";
import { isPermanentlyEnchanted } from "./isPermanentlyEnchanted";
import { itemMatchesEnchantSlot } from "./itemMatchesEnchantSlot";
import type { ClientItem } from "../../types/clientItem";
import type { CraftRecipe } from "../../types/crafting";
import type { EmptyEnchantReason, EmptyEnchantSlot } from "../../types/guild/emptyEnchantSlot";
import type { EnchantApplier } from "../../types/guild/enchantApplier";
import type { GuildHelpMember } from "../../types/guild/guildHelpMember";
import type { GuildHelpMode } from "../../types/guild/guildHelpMode";

export function emptyEnchantSlots(
  members: readonly GuildHelpMember[],
  /** `${slug}|${blizzard slot}` of every enchant card. */
  carded: ReadonlySet<string>,
  enchantRecipes: readonly CraftRecipe[],
  appliers: readonly EnchantApplier[],
  itemsById: ReadonlyMap<number, ClientItem>,
  mode: GuildHelpMode,
): EmptyEnchantSlot[] {
  const guildKnows = new Set(members.flatMap((m) => m.recipe_ability_ids.map(recipeSpell)));
  const found: EmptyEnchantSlot[] = [];
  for (const member of members) {
    const weights = guildHelpWeights(member, mode);
    if (!weights) continue;
    for (const item of member.equipped) {
      if (!ENCHANTABLE_SLOTS.includes(item.slot) || UNENCHANTABLE_INVENTORY_TYPES.includes(item.inventory_type)) continue;
      if (isPermanentlyEnchanted(item) || carded.has(`${member.slug}|${item.slot}`)) continue;

      const recipes = enchantRecipes.filter((recipe) => {
        const slot = recipe.enchant ? enchantSlot(recipe.name) : null;
        return slot !== null && itemMatchesEnchantSlot(item, slot);
      });
      const fitting = appliers.filter((applier) => applierFitsSlot(applier, item));
      const usable = fitting.filter((applier) => applierUsable(applier, member, item));
      const speed = itemsById.get(item.item_id)?.weapon?.speed ?? null;
      const helpful = recipes.filter((recipe) => {
        const effect = enchantEffect(recipe.effect ?? null);
        return effect !== null && enchantValue(effect, weights, speed) > 0;
      });

      let reason: EmptyEnchantReason = "noBenefit";
      if (recipes.length === 0 && fitting.length === 0) reason = "none";
      else if (recipes.length === 0 && usable.length === 0) reason = "noneAtLevel";
      else if (helpful.length > 0) {
        // A known enchant with no card is one the simulation found no gain in: nothing to add.
        if (helpful.some((recipe) => guildKnows.has(recipe.spell))) continue;
        reason = "nobodyMakes";
      } else if (usable.some((applier) => applierValue(applier, weights) > 0)) continue;
      found.push({ beneficiary: beneficiaryFor(member), blizzardSlot: item.slot, reason });
    }
  }
  return found;
}
