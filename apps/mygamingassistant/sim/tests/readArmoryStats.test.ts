import { describe, expect, it } from 'vitest';
import { readArmoryStats } from '../src/items/readArmoryStats';

describe('readArmoryStats', () => {
  it("reads the armory's wording into the item file's fields and the client's sentences", () => {
    expect(
      readArmoryStats('2,057 Armor', [
        '+8 Intellect',
        '-5 Spirit',
        '+11 Shadow Resistance',
        '+50 Bonus Armor',
        '+22 Shadow Damage',
        '+37 Spell Healing',
        '+10 Hit',
        '+6 Block',
        '+1 Physical Damage',
        '+8 Health Per 5 Sec.',
        '+4 Mana Regeneration per 5 sec',
        '+5 Spell Damage Vs Elementals',
        '+7 Spell Piercing',
      ]),
    ).toEqual({
      armor: 2107,
      stats: { intellect: 8, spirit: -5 },
      resistances: { shadow: 11 },
      lines: [
        '+22 Shadow Spell Damage',
        '+37 Healing',
        '+10 Hit Rating',
        '+6 Block Rating',
        '+1 Weapon Damage',
        '+8 Health Regeneration',
        '+4 Mana Regeneration',
        '+5 Spell Damage Vs Elementals',
        '+7 Spell Penetration',
      ],
      unread: [],
    });
  });

  it('takes bonus armor alone as the armor', () => {
    expect(readArmoryStats(null, ['+50 Bonus Armor']).armor).toBe(50);
    expect(readArmoryStats(null, []).armor).toBeNull();
  });

  it('keeps every line it cannot read, never drops one', () => {
    const read = readArmoryStats('Armor: lots', [
      'Equip: Increases damage done by Shadow spells by up to 11.',
      '+3 Mystery',
    ]);

    expect(read.unread).toEqual(['Armor: lots', 'Equip: Increases damage done by Shadow spells by up to 11.', '+3 Mystery']);
    expect(read.lines).toEqual([]);
  });
});
