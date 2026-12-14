/**
 * The only way to run a profile.
 *
 * The engine's own `runProfileBatch` skips an item id it doesn't know and a slot name it doesn't
 * read, and deletes a weapon the combat style can't hold, then simulates what is left.
 */
import { resolveCombatStyle } from '../vendor/simforever/src/game/character/combatStyles';
import { canEquip } from '../vendor/simforever/src/game/items/equipRules';
import { liveEquipment, wornSets } from '../vendor/simforever/src/game/items/equipment';
import type { EquipmentSlot, Item } from '../vendor/simforever/src/game/items/Item';
import { ENCHANTS_BY_ID, ITEMS_BY_ID } from '../vendor/simforever/src/game/items/itemData';
import type { CharacterProfile } from '../vendor/simforever/src/profiles/CharacterProfile';
import { validateProfile } from '../vendor/simforever/src/profiles/validateProfile';
import { runProfileBatch } from '../vendor/simforever/src/simulator';
import type { CheckedBatch } from './CheckedBatch';
import { SET_EFFECT_SLOT } from './config/slots';
import { irrelevantRuleFor } from './effects/irrelevantRuleFor';
import type { EquippedEffect } from './EquippedEffect';
import type { IrrelevantEffect } from './IrrelevantEffect';
import { CLIENT_ITEMS } from './items/clientItems';
import { ProfileRefusedError } from './ProfileRefusedError';

/** Nothing but armor and set lines: the item grants nothing of its own. */
function isEmpty(item: Item): boolean {
  return (
    !item.weapon &&
    Object.keys(item.stats).every((stat) => stat === 'armor') &&
    Object.keys(item.schoolPower).length === 0 &&
    item.unmodelled.every((effect) => effect.kind === 'Set' || effect.kind === 'Stat')
  );
}

export function profileIssues(profile: CharacterProfile): string[] {
  const issues: string[] = [];
  const refusedSlots = new Set<string>();
  for (const [slot, equipped] of Object.entries(profile.equipment)) {
    if (!equipped) continue;
    const client = CLIENT_ITEMS.get(equipped.itemId);
    const item = ITEMS_BY_ID.get(equipped.itemId);
    // A missed capture the client couldn't fill is as unknown as an item nobody captured.
    if (!client || (item && !(client.missing.length > 0 && isEmpty(item)))) continue;
    refusedSlots.add(`equipment.${slot}.itemId`);
    issues.push(`equipment.${slot}: ${client.name} (${client.id}) can't be simulated. ${client.missing.join(' ')}`);
  }

  const validation = validateProfile(profile);
  if (!validation.ok) {
    for (const { path, message } of validation.issues) {
      if (!refusedSlots.has(path)) issues.push(`${path}: ${message}`);
    }
  }
  if (issues.length > 0) return issues;

  const { characterClass, combatStyle } = profile.character;
  const live = liveEquipment(profile.equipment, resolveCombatStyle(characterClass, combatStyle));
  for (const [slot, equipped] of Object.entries(profile.equipment)) {
    if (!equipped) continue;
    const item = ITEMS_BY_ID.get(equipped.itemId);
    if (item && !canEquip(characterClass, item, slot as EquipmentSlot)) {
      issues.push(`equipment.${slot}: a ${characterClass} can't equip ${item.name}.`);
    }
    if (!live[slot as EquipmentSlot]) {
      issues.push(`equipment.${slot}: this combat style can't use the slot, so ${item?.name} would be dropped.`);
    }
  }
  return issues;
}

/** Every equipped effect the engine leaves out: items, enchants, and the set bonuses worn. */
function leftOutEffects(profile: CharacterProfile): EquippedEffect[] {
  const fromGear = Object.entries(profile.equipment).flatMap(([slot, equipped]) => {
    if (!equipped) return [];
    const enchant = equipped.enchantId === undefined ? undefined : ENCHANTS_BY_ID.get(equipped.enchantId);
    return [ITEMS_BY_ID.get(equipped.itemId), enchant].flatMap((worn) =>
      (worn?.unmodelled ?? []).map((effect) => ({ ...effect, slot, source: worn?.name ?? '' })),
    );
  });
  const { characterClass, combatStyle } = profile.character;
  const fromSets = wornSets(profile.equipment, resolveCombatStyle(characterClass, combatStyle)).flatMap((worn) =>
    worn.bonuses.flatMap((bonus) =>
      bonus.unmodelled.map((effect) => ({ ...effect, slot: SET_EFFECT_SLOT, source: `${worn.set.name} (${bonus.pieces})` })),
    ),
  );
  return [...fromGear, ...fromSets];
}

/** What the result leaves out that could change it. */
export function unmodelledEffects(profile: CharacterProfile): EquippedEffect[] {
  return leftOutEffects(profile).filter(
    (effect) => !irrelevantRuleFor(effect.text, profile.character.characterClass),
  );
}

/** What the result leaves out because it can't change a fight, each with its rule. */
export function irrelevantEffects(profile: CharacterProfile): IrrelevantEffect[] {
  return leftOutEffects(profile).flatMap((effect) => {
    const rule = irrelevantRuleFor(effect.text, profile.character.characterClass);
    return rule ? [{ ...effect, rule: rule.id }] : [];
  });
}

export function runCheckedBatch(profile: CharacterProfile): CheckedBatch {
  const issues = profileIssues(profile);
  if (issues.length > 0) throw new ProfileRefusedError(issues);
  return {
    result: runProfileBatch(profile),
    unmodelled: unmodelledEffects(profile),
    irrelevant: irrelevantEffects(profile),
  };
}
