/**
 * Enchanting recipe (spell id) to the engine's own enchant that does exactly the same.
 *
 * Only for the engine's enchants: a recipe with no entry uses the client enchant
 * its spell applies (`clientEnchants.json`), which is the same enchant by
 * definition. An entry wins over it, so a proc the engine models (Crusader) is
 * kept. A near miss is not listed (the engine's +65 Spell Power is not the
 * recipe's +55).
 */
export const ENGINE_ENCHANT_BY_RECIPE: ReadonlyMap<number, string> = new Map([
  [20034, 'Enchant Weapon - Crusader'],
  [22749, 'Enchant Weapon - Spell Power'],
  [1248805, 'Revelation'],
  [1249057, '+6 Spell Power'],
  [1249059, '+5 Agility'],
  [1249019, '+5 Strength'],
  [1249060, '+5 Defense Skill'],
  [13746, '+60 Armor'],
  [25084, '-2% Threat'],
  [25086, '+1% Dodge'],
  [25080, '+15 Agility'],
  [1248640, '+15 Strength'],
  [25072, '+2% Threat'],
  [13948, '+1% Haste'],
  [23800, '+15 Agility'],
  [27837, '+25 Agility'],
  [1248599, '+9 Agility'],
  [20010, '+9 Strength'],
  [20025, '+4 Stats'],
  [20017, '+9 Stamina'],
  [20023, '+7 Agility'],
  [20020, '+7 Stamina'],
  [13890, 'Minor Speed'],
]);
