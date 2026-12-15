/**
 * Armor kits and quest / vendor enchants for one worn item, as matches beside the Enchanting ones. A kit
 * names each guild member who knows its recipe; one nobody knows is still listed, with no crafter.
 */
import { recipeSpell } from "../character/recipeSpell";
import { APPLIER_SLOTS } from "../../data/guild/enchantApplierConfig";
import { applierFitsSlot, applierUsable } from "./applierFits";
import { applierValue } from "./applierValue";
import { enchantUpgrade } from "./enchantUpgrade";
import { beneficiaryFor, crafterFor } from "./helpCrafter";
import type { StatWeights } from "../../data/weights/statWeights";
import type { EnchantApplier } from "../../types/guild/enchantApplier";
import type { EnchantApplierSources } from "../../types/guild/enchantApplierSources";
import type { GuildHelpEquippedItem } from "../../types/guild/guildHelpEquippedItem";
import type { GuildHelpMember } from "../../types/guild/guildHelpMember";
import type { GuildMatch, GuildMatchCrafter } from "../../types/guild/guildMatch";

function kitCrafters(craft: NonNullable<EnchantApplier["craft"]>, crafters: readonly GuildHelpMember[]): GuildMatchCrafter[] {
  return crafters.flatMap((member) => {
    if (!member.recipe_ability_ids.some((id) => recipeSpell(id) === craft.spell)) return [];
    const crafter = crafterFor(member, craft.professionId);
    return crafter ? [crafter] : [];
  });
}

export function applierMatches(
  beneficiary: GuildHelpMember,
  item: GuildHelpEquippedItem,
  weights: StatWeights,
  sources: EnchantApplierSources,
  crafters: readonly GuildHelpMember[],
): GuildMatch[] {
  return sources.appliers.flatMap((applier) => {
    if (!applierFitsSlot(applier, item) || !applierUsable(applier, beneficiary, item)) return [];
    const value = applierValue(applier, weights);
    if (value <= 0) return []; // nothing they'd use

    let made: (GuildMatchCrafter | null)[] = [null];
    let reagents = applier.materials;
    if (applier.craft) {
      const recipe = sources.kitRecipes.find((r) => r.spell === applier.craft?.spell);
      if (!recipe) return [];
      reagents = recipe.reagents;
      const known = kitCrafters(applier.craft, crafters);
      if (known.length > 0) made = known;
    }
    if (made[0] === null && !sources.includeUncrafted) return [];

    const label = applier.slots.map((fit) => APPLIER_SLOTS[fit]).find((slot) => slot?.blizzardSlot === item.slot)!.label;
    return made.map((crafter) => ({
      type: "enchant" as const,
      crafter,
      applier,
      beneficiary: beneficiaryFor(beneficiary),
      slot: { blizzard_slot: item.slot, slot_label: label },
      worn: { item_id: item.item_id, name: item.name, item_level: item.item_level },
      proposed: {
        // A kit's recipe, so its crafters dedupe to one option; else the spell the item casts.
        spell: applier.craft?.spell ?? applier.spell,
        name: applier.name,
        item_id: applier.itemId,
        item_level: null,
        reagents,
        effect: applier.effect,
        needs: null,
      },
      upgrade: enchantUpgrade(value, weights),
      score: value,
      sim: null,
    }));
  });
}
