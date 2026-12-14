/** What the guild can make: every recipe some member knows that changes what somebody wears. */
import type { Enchant } from '../../vendor/simforever/src/game/items/Item';
import { CLIENT_ENCHANT_ID_BASE, ENCHANTS, ENCHANTS_BY_ID, ITEMS_BY_ID } from '../../vendor/simforever/src/game/items/itemData';
import { ENGINE_ENCHANT_BY_RECIPE } from '../config/craftedEnchants';
import { ENGINE_SLOTS_BY_RECIPE_SLOT } from '../config/enchantRecipeSlots';
import { gearEffectRuleFor } from '../effects/gearEffectRuleFor';
import { irrelevantRuleFor } from '../effects/irrelevantRuleFor';
import { CLIENT_ENCHANT_BY_SPELL } from '../items/clientEnchants';
import { CLIENT_ITEMS } from '../items/clientItems';
import type { CraftableEnchant } from '../types/planner/CraftableEnchant';
import type { CraftableItem } from '../types/planner/CraftableItem';
import type { Craftables } from '../types/planner/Craftables';
import type { CraftingRecipe } from '../types/planner/CraftingRecipe';
import type { GameData } from '../types/planner/GameData';
import type { GuildMemberRecipes } from '../types/planner/GuildMemberRecipes';
import type { Unsimulatable } from '../types/planner/Unsimulatable';
import type { UnsimulatableCraft } from '../types/planner/UnsimulatableCraft';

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

/**
 * The enchant a recipe puts on: the engine's own where `ENGINE_ENCHANT_BY_RECIPE` names one (its
 * procs are the engine's), else the client enchant the recipe's spell applies, which is that enchant
 * by definition. Either way it is only used when the engine models all of it.
 */
function recipeEnchant(spell: number): Enchant | Unsimulatable['reason'] {
  const name = ENGINE_ENCHANT_BY_RECIPE.get(spell);
  if (name !== undefined) return ENCHANTS.find((candidate) => candidate.name === name) ?? `the sim has no "${name}"`;
  const client = CLIENT_ENCHANT_BY_SPELL.get(spell);
  if (!client) return 'the client applies no permanent enchant with it';
  return ENCHANTS_BY_ID.get(CLIENT_ENCHANT_ID_BASE + client.id) ?? client.missing.join(' ');
}

function enchantFor(recipe: CraftingRecipe, crafters: string[]): CraftableEnchant | UnsimulatableCraft {
  const enchant = recipeEnchant(recipe.spell);
  const recipeSlots = ENGINE_SLOTS_BY_RECIPE_SLOT.get(RECIPE_SLOT.exec(recipe.name)?.[1] ?? '') ?? [];
  const cannot = (reason: string): UnsimulatableCraft => ({
    kind: 'enchant', name: recipe.name, reason, crafters, slots: recipeSlots,
    enchantId: typeof enchant === 'string' ? null : enchant.id,
  });
  if (typeof enchant === 'string') return cannot(enchant);
  const slots = recipeSlots.filter((slot) => enchant.slots.includes(slot));
  if (slots.length === 0) return cannot(`the sim's ${enchant.name} goes on none of its slots`);
  // A line that can't change a fight (a resistance, a gathering skill), or that a gear effect rule
  // models in every slot it goes on, isn't a reason to leave it out.
  const unmodelled = enchant.unmodelled.filter(
    (effect) =>
      !irrelevantRuleFor(effect.text) &&
      !slots.every((slot) => gearEffectRuleFor({ ...effect, slot, origin: 'enchant', source: enchant.name })),
  );
  if (unmodelled.length > 0) {
    return cannot(`the sim doesn't model ${unmodelled.map((effect) => `"${effect.text}"`).join(', ')}`);
  }
  return { spell: recipe.spell, name: recipe.name, enchantId: enchant.id, slots, crafters };
}

export function guildCraftables(guild: readonly GuildMemberRecipes[], data: GameData): Craftables {
  const items = new Map<number, CraftableItem>();
  const enchants: CraftableEnchant[] = [];
  const unsimulatable: UnsimulatableCraft[] = [];
  const known = craftersBySpell(guild, data);

  for (const recipe of [...data.recipes].sort((a, b) => a.spell - b.spell)) {
    const crafters = known.get(recipe.spell);
    if (!crafters) continue;
    if (recipe.enchant) {
      const enchant = enchantFor(recipe, crafters);
      if (!('reason' in enchant)) enchants.push(enchant);
      else unsimulatable.push(enchant);
    } else if (recipe.creates) {
      const { id, name, bop = false } = recipe.creates;
      // Bars, potions and the like are in neither item list: nothing wears them.
      if (ITEMS_BY_ID.has(id)) {
        const all = [...new Set([...(items.get(id)?.crafters ?? []), ...crafters])].sort();
        items.set(id, { itemId: id, name, bindsOnPickup: bop, crafters: all });
      } else if (CLIENT_ITEMS.has(id)) {
        // Two recipes can make one item: it is one craft, with everyone who knows either.
        const same = unsimulatable.findIndex((craft) => craft.kind === 'item' && craft.itemId === id);
        const [earlier] = same < 0 ? [] : unsimulatable.splice(same, 1);
        const all = [...new Set([...(earlier?.crafters ?? []), ...crafters])].sort();
        const reason = CLIENT_ITEMS.get(id)!.missing.join(' ');
        unsimulatable.push({ kind: 'item', itemId: id, bindsOnPickup: bop, name, reason, crafters: all });
      }
    }
  }
  return { items: [...items.values()].sort((a, b) => a.itemId - b.itemId), enchants, unsimulatable };
}
