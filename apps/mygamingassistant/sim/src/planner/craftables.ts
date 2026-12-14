/** What the guild can make: every recipe some member knows that changes what somebody wears. */
import { ENCHANTS, ITEMS_BY_ID } from '../../vendor/simforever/src/game/items/itemData';
import { ENGINE_ENCHANT_BY_RECIPE } from '../config/craftedEnchants';
import { ENGINE_SLOTS_BY_RECIPE_SLOT } from '../config/enchantRecipeSlots';
import { CLIENT_ITEMS } from '../items/clientItems';
import type { CraftableEnchant } from '../types/planner/CraftableEnchant';
import type { CraftableItem } from '../types/planner/CraftableItem';
import type { Craftables } from '../types/planner/Craftables';
import type { CraftingRecipe } from '../types/planner/CraftingRecipe';
import type { GameData } from '../types/planner/GameData';
import type { GuildMemberRecipes } from '../types/planner/GuildMemberRecipes';
import type { Unsimulatable } from '../types/planner/Unsimulatable';

const RECIPE_SLOT = /^Enchant (.+?) - /;

function craftersBySpell(guild: readonly GuildMemberRecipes[], data: GameData): Map<number, string[]> {
  const crafters = new Map<number, string[]>();
  for (const member of guild) {
    for (const abilityId of member.recipe_ability_ids) {
      const spell = data.spellByAbilityId.get(abilityId);
      if (spell === undefined) continue;
      const known = crafters.get(spell) ?? [];
      if (!known.includes(member.slug)) crafters.set(spell, [...known, member.slug].sort());
    }
  }
  return crafters;
}

function enchantFor(recipe: CraftingRecipe, crafters: string[]): CraftableEnchant | Unsimulatable {
  const name = ENGINE_ENCHANT_BY_RECIPE.get(recipe.spell);
  const recipeSlots = ENGINE_SLOTS_BY_RECIPE_SLOT.get(RECIPE_SLOT.exec(recipe.name)?.[1] ?? '') ?? [];
  const enchant = ENCHANTS.find((candidate) => candidate.name === name);
  const slots = recipeSlots.filter((slot) => enchant?.slots.includes(slot));
  if (!enchant || slots.length === 0) return { name: recipe.name, reason: 'the sim has no enchant that does the same' };
  return { spell: recipe.spell, name: recipe.name, enchantId: enchant.id, slots, crafters };
}

export function guildCraftables(guild: readonly GuildMemberRecipes[], data: GameData): Craftables {
  const items = new Map<number, CraftableItem>();
  const enchants: CraftableEnchant[] = [];
  const unsimulatable: Unsimulatable[] = [];
  const known = craftersBySpell(guild, data);

  for (const recipe of [...data.recipes].sort((a, b) => a.spell - b.spell)) {
    const crafters = known.get(recipe.spell);
    if (!crafters) continue;
    if (recipe.enchant) {
      const enchant = enchantFor(recipe, crafters);
      if ('enchantId' in enchant) enchants.push(enchant);
      else unsimulatable.push(enchant);
    } else if (recipe.creates) {
      const { id, name, bop = false } = recipe.creates;
      // Bars, potions and the like are in neither item list: nothing wears them.
      if (ITEMS_BY_ID.has(id)) {
        const all = [...new Set([...(items.get(id)?.crafters ?? []), ...crafters])].sort();
        items.set(id, { itemId: id, name, bindsOnPickup: bop, crafters: all });
      } else if (CLIENT_ITEMS.has(id)) {
        unsimulatable.push({ name, reason: CLIENT_ITEMS.get(id)!.missing.join(' ') });
      }
    }
  }
  return { items: [...items.values()].sort((a, b) => a.itemId - b.itemId), enchants, unsimulatable };
}
