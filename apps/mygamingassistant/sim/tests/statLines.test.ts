import { describe, expect, it } from 'vitest';
import { ITEMS_BY_ID, buildItem } from '../vendor/simforever/src/game/items/itemData';
import type { Item } from '../vendor/simforever/src/game/items/Item';

/** A sentence that names a number the engine has somewhere to put. */
const NAMES_A_STAT =
  /chance to (hit|get a critical strike|dodge|parry|block)|damage and healing|healing done|mana per|\bRating\b|\bDefense\b|^\+-?\d+ (Strength|Agility|Stamina|Intellect|Spirit|Attack Power|Armor)\b/i;

/** Words that make it something other than a flat stat: a condition, one ability, or a proc. */
const CONDITIONAL =
  /^In an? |against|\bvs\b|while|when |of your|\bareas?\b|Warsong|per piece|\bpets?\b|\bImp\b|party|for \d+ sec|chance on|doubled|tripled|Off Hand|targets? below|with (Taunt|Sunder|all Shock)|Healing Wave|Flash of Light|next \d/i;

const itemSaying = (...lines: string[]): Item =>
  buildItem({
    id: 1,
    name: 'Test',
    icon: '',
    source: '',
    itemLevel: 60,
    quality: 4,
    inventoryType: 'Head',
    stats: {},
    armor: 0,
    resistances: {},
    effects: lines.map((text) => ({ kind: 'Equip', text })),
    tooltip: '',
  } as unknown as Parameters<typeof buildItem>[0]);

describe('stat lines', () => {
  it('leaves no flat stat line unmodelled on any item', () => {
    const dropped = new Set<string>();
    for (const item of ITEMS_BY_ID.values()) {
      for (const { kind, text } of item.unmodelled) {
        // A set bonus depends on the pieces worn, which the engine does not count.
        if (kind !== 'Equip') continue;
        const [first] = text.split(/(?<=\.) /);
        if (NAMES_A_STAT.test(first) && !CONDITIONAL.test(first)) dropped.add(text);
      }
    }
    expect([...dropped]).toEqual([]);
  });

  it('reads the client wording of percent lines', () => {
    const item = itemSaying(
      'Improves your chance to hit by 2.0%.',
      'Improves your chance to get a Critical Strike with Spells by 1.0%.',
      'Increases your chance to dodge an attack by 2%.',
      'Restores 4 mana per 10 sec.',
    );
    expect(item.stats).toMatchObject({ hitChance: 2, spellCritChance: 1, dodgeChance: 2, manaPer5: 2 });
    expect(item.unmodelled).toEqual([]);
  });

  it('keeps a melee or ranged line on its own attack tables', () => {
    const item = itemSaying(
      'Improves your chance to get a critical strike with melee attacks by 1.0%.',
      'Improves your chance to hit with ranged weapons by 3.0%.',
    );
    expect(item.stats.critChance).toBeUndefined();
    expect(item.stats.hitChance).toBeUndefined();
    expect(item.tableModifiers).toEqual({
      'melee-auto': { critBonus: 1 },
      'melee-special': { critBonus: 1 },
      'ranged-auto': { hitBonus: 3 },
      'ranged-special': { hitBonus: 3 },
    });
  });

  it('counts the flat half of a line and still reports the conditional half', () => {
    const item = itemSaying(
      'Increases spell damage and healing by up to 18. Grants an additional 18 spell damage against Demons.',
    );
    expect(item.stats).toMatchObject({ spellPower: 18, healingPower: 18 });
    expect(item.unmodelled.map((effect) => effect.text)).toEqual(['Grants an additional 18 spell damage against Demons.']);
  });

  // Some captured items hold one stat twice: the rating line and the older sentence for it.
  it('counts a stat once when the item also words it as a rating', () => {
    const item = itemSaying(
      '+20 Hit Rating',
      'Improves your chance to hit by 2.0%.',
      '+14 Critical Strike Rating',
      'Improves your chance to get a critical strike with melee attacks by 1.0%.',
      '+10 Defense Rating',
      'Increased Defense +10.',
    );
    expect(item.stats).toMatchObject({ hitChance: 2, critRating: 14, defenseSkill: 10 });
    expect(item.tableModifiers).toBeUndefined();
    expect(item.unmodelled).toEqual([]);
  });
});
