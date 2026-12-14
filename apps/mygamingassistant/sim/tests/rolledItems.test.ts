import { describe, expect, it } from 'vitest';
import { ITEMS_BY_ID } from '../vendor/simforever/src/game/items/itemData';
import { ROLLED_ITEM_ID_BASE } from '../src/config/rolledItems';
import { CLIENT_ITEMS } from '../src/items/clientItems';
import { addRolledItems, isRolled, rolledClientItem, rolledItem } from '../src/items/rolledItems';
import type { SimItem } from '../src/types/SimItem';
import { ROLLED_SASH, item } from './memberFromPreset';

const sash = (changes: Partial<SimItem> = {}): SimItem => item('waist', 10103, { ...ROLLED_SASH, ...changes });
const built = (changes: Partial<SimItem> = {}) => {
  const result = rolledItem(sash(changes), CLIENT_ITEMS.get(10103)!);
  if (!result.value) throw new Error(result.reasons.join('\n'));
  return result.value;
};

describe('rolled items', () => {
  it('are the items the client leaves to a random suffix, and nothing else it refuses', () => {
    expect(isRolled(CLIENT_ITEMS.get(10103)!)).toBe(true);
    expect(rolledClientItem(10103)?.name).toBe("Councillor's Sash");
    // Refused for a reason the armory's lines can't answer: the weapon's damage.
    expect(rolledClientItem(289297)).toBeUndefined();
    // Not refused at all.
    expect(rolledClientItem(18478)).toBeUndefined();
  });

  it("keep the client's base item and take the armory's stats", () => {
    const rolled = built();

    expect(rolled).toMatchObject({
      name: "Councillor's Sash of Healing",
      inventoryType: 'Waist',
      armor: 39,
      stats: {},
      effects: [
        { kind: 'Equip', text: '+12 Spell Damage' },
        { kind: 'Equip', text: '+37 Healing' },
      ],
    });
    expect(rolled.id).toBeGreaterThanOrEqual(ROLLED_ITEM_ID_BASE);
    expect(Number.isSafeInteger(rolled.id)).toBe(true);
  });

  it("keep the base item's own stats, which the armory prints with the roll's", () => {
    const lens = (stats: string[]) =>
      rolledItem(item('head', 10504, { name: 'Green Lens of the Owl', stats }), CLIENT_ITEMS.get(10504)!);

    expect(lens(['+10 Stamina', '+8 Intellect', '+8 Spirit']).value?.stats).toEqual({
      stamina: 10,
      intellect: 8,
      spirit: 8,
    });
    expect(lens(['+8 Intellect', '+8 Spirit']).reasons.join()).toContain("the armory's lines lack the item's own 10 stamina");
  });

  it('have one id per content: the same roll the same id, another roll another', () => {
    expect(built().id).toBe(built().id);
    expect(built({ stats: ['+13 Spell Damage', '+37 Spell Healing'] }).id).not.toBe(built().id);
  });

  it('are added once, and two items under one id are refused', () => {
    const rolled = built({ stats: ['+11 Spell Damage', '+33 Spell Healing'] });

    addRolledItems([rolled]);
    addRolledItems([rolled]);

    expect(ITEMS_BY_ID.get(rolled.id)?.stats).toMatchObject({ spellPower: 11, healingPower: 33 });
    expect(() => addRolledItems([{ ...rolled, name: 'Another' }])).toThrow('two different items');
  });
});
