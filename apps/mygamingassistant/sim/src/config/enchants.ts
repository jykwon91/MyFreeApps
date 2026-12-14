/**
 * The armory's "Enchanted: <text>" line to the engine's enchant name.
 *
 * Only texts that mean exactly the same thing. A near miss (+10 where the engine
 * has +8, or a two-stat enchant where it has one) is not listed, so that member
 * fails with the text instead of being simulated with a different enchant.
 */
export const ENGINE_ENCHANT_BY_ARMORY_TEXT: ReadonlyMap<string, string> = new Map([
  ['Crusader', 'Enchant Weapon - Crusader'],
  ['Revelation', 'Revelation'],
  ['+65 Spell Power', '+65 Spell Power'],
  ['+16 Spell Power', '+16 Spell Power'],
  ['+6 Spell Power', '+6 Spell Power'],
  ['Agility +25', '+25 Agility'],
  ['+9 Agility', '+9 Agility'],
  ['Agility +7', '+7 Agility'],
  ['Agility +5', '+5 Agility'],
  ['+5 Agility', '+5 Agility'],
  ['Armor +60', '+60 Armor'],
  ['Haste +1%', '+1% Haste'],
  ['Stamina +7', '+7 Stamina'],
  ['Stamina +9', '+9 Stamina'],
  ['Minor Speed Increase', 'Minor Speed'],
]);

export const PERMANENT_ENCHANT_PREFIX = 'Enchanted: ';
