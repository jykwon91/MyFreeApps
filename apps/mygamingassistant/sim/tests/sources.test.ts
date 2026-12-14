import { describe, expect, it } from 'vitest';
import { buildItem, ITEMS } from '../vendor/simforever/src/game/items/itemData';
import type { Item } from '../vendor/simforever/src/game/items/Item';
import { CLIENT_RAW_ITEMS } from '../src/items/clientItems';

/** Everything about an item that a result depends on. */
function inputs(item: Item): Record<string, string | number> {
  const weapon = item.weapon && `${item.weapon.minDamage}-${item.weapon.maxDamage}/${item.weapon.speed}`;
  return {
    ...(item.stats as Record<string, number>),
    ...Object.fromEntries(Object.entries(item.schoolPower).map(([school, v]) => [`${school}SpellPower`, v])),
    ...Object.fromEntries(Object.entries(item.resistances).map(([school, v]) => [`${school}Resistance`, v])),
    ...Object.fromEntries(Object.entries(item.styleStats).map(([style, v]) => [`${style}Only`, JSON.stringify(v)])),
    slots: item.slots.join(),
    subclass: item.subclass ?? '',
    classes: [...(item.classRestrictions ?? [])].sort().join(),
    weapon: weapon ?? '',
    weaponSkill: item.weapon?.bonusSkill ?? 0,
    itemLevel: item.itemLevel,
  };
}

describe('items both the capture and the client have', () => {
  // Every disagreement is listed. The capture is what the sim uses; a new line here is a change
  // in one of the sources, to be read before the file is updated.
  it('agree except where the list says', async () => {
    const client = new Map(CLIENT_RAW_ITEMS.map((raw) => [raw.id, buildItem(raw)]));
    const rows: string[] = [];
    let compared = 0;
    for (const captured of [...ITEMS].sort((a, b) => a.id - b.id)) {
      const other = client.get(captured.id);
      if (!other) continue;
      compared += 1;
      const [a, b] = [inputs(captured), inputs(other)];
      for (const field of [...new Set([...Object.keys(a), ...Object.keys(b)])].sort()) {
        const [left, right] = [a[field] ?? 0, b[field] ?? 0];
        const same = typeof left === 'number' && typeof right === 'number' ? Math.abs(left - right) < 1e-9 : left === right;
        if (!same) rows.push([captured.id, captured.name, field, left, right].join('\t'));
      }
    }
    expect(compared).toBeGreaterThan(3000);
    await expect(['id\tname\tinput\tcaptured\tclient', ...rows, ''].join('\n')).toMatchFileSnapshot(
      '../data/disagreements.tsv',
    );
  });
});
