import { describe, expect, it } from 'vitest';
import itemsJson from '../../api-client/src/wow/data/items/items.json';
import { ITEMS_BY_ID, ITEM_SETS } from '../vendor/simforever/src/game/items/itemData';
import { CLIENT_ITEMS, setLines } from '../src/items/clientItems';
import { ALL_IDS, CAPTURED_IDS, isResolvable } from './clientData';

/** `items.json` stat key -> how the simulator's file words that stat. */
const LINE_BY_KEY: Record<string, string> = {
  defense: 'Defense Rating', dodge_rating: 'Dodge Rating', parry_rating: 'Parry Rating',
  block_rating: 'Block Rating', hit_rating: 'Hit Rating', crit_rating: 'Critical Strike Rating',
  haste_rating: 'Haste Rating', expertise_rating: 'Expertise Rating', attack_power: 'Attack Power',
  ranged_attack_power: 'Ranged Attack Power', healing: 'Healing', spell_damage: 'Spell Damage',
  mp5: 'Mana Regeneration', spell_power: 'Spell Power', spell_penetration: 'Spell Penetration',
  block_value: 'Block Value', holy_spell_damage: 'Holy Spell Damage', fire_spell_damage: 'Fire Spell Damage',
  nature_spell_damage: 'Nature Spell Damage', frost_spell_damage: 'Frost Spell Damage',
  shadow_spell_damage: 'Shadow Spell Damage', arcane_spell_damage: 'Arcane Spell Damage',
};
const PRIMARIES = new Set(['strength', 'agility', 'stamina', 'intellect', 'spirit']);

const column = (name: string): number => itemsJson.columns.indexOf(name);
const listed = (itemsJson.items as unknown[][]).filter((row) => Number(row[column('requiredLevel')]) <= 60);

describe('client items', () => {
  // The website's list is built by another generator run; where its numbers differ from the sim's
  // (server hotfixes between the two runs), every one is listed.
  it('knows every level-60 candidate the item list holds, with the same numbers', async () => {
    const absent: number[] = [];
    const different: string[] = [];
    for (const row of listed) {
      const item = CLIENT_ITEMS.get(Number(row[column('id')]));
      if (!item) {
        absent.push(Number(row[column('id')]));
        continue;
      }
      // An item the client can't price has no amounts to compare; it is refused instead.
      if (item.missing.some((reason) => reason.includes('no stat budget'))) continue;
      for (const [key, value] of Object.entries(row[column('stats')] as Record<string, number>)) {
        const school = key.replace('_resistance', '');
        let loaded: boolean;
        if (PRIMARIES.has(key)) loaded = item.stats[key] === value;
        else if (school !== key) loaded = item.resistances[school] === value;
        else loaded = item.effects.some(([, text]) => text === `+${value} ${LINE_BY_KEY[key]}`);
        if (!loaded) different.push([item.id, item.name, key, value].join('\t'));
      }
      if (item.armor !== row[column('armor')]) {
        different.push([item.id, item.name, 'armor', row[column('armor')]].join('\t'));
      }
    }
    expect(listed.length).toBeGreaterThan(10_000);
    expect(absent).toEqual([]);
    await expect(['id\tname\tinput\titems.json, not in the sim data', ...different, ''].join('\n')).toMatchFileSnapshot(
      '../data/itemListDifferences.tsv',
    );
  });

  it('loads every item it holds, or says why it refuses it', () => {
    const silent = ALL_IDS.filter((id) => !isResolvable(id) && !CLIENT_ITEMS.get(id)?.missing.length);
    expect(silent).toEqual([]);
  });

  it('keeps a refused item out of the engine unless it was captured', () => {
    const leaked = [...CLIENT_ITEMS.values()].filter(
      (item) => item.missing.length > 0 && !CAPTURED_IDS.has(item.id) && isResolvable(item.id),
    );
    expect(leaked).toEqual([]);
  });

  // Ratings are the client's own units: the engine converts them.
  it.each([
    [18478, 'Hyena Hide Jerkin', { defenseSkill: 7, agility: 15, stamina: 13, armor: 154 }],
    [278513, 'Belt of Fallen Kingdoms', { parryChance: 15 / 20, defenseSkill: 7 }],
    [239514, 'Lightbreaker Grips', { dodgeParryReduction: 1, critRating: 14, hasteRating: 20 }],
    [18479, 'Carrion Scorpid Helm', { hitChance: 1, spellPower: 18, healingPower: 18 }],
  ])('reads the stat lines of %i %s', (id, name, stats) => {
    expect(ITEMS_BY_ID.get(id)?.name).toBe(name);
    expect(ITEMS_BY_ID.get(id)?.stats).toMatchObject(stats);
  });

  it('keeps a conditional stat as an effect it reports', () => {
    expect(ITEMS_BY_ID.get(278449)?.unmodelled.map((effect) => effect.text)).toContain('+39 Attack Power Vs Undead');
  });

  it('puts every set piece in its client set and leaves its set lines to the set', () => {
    const wrong: string[] = [];
    for (const item of CLIENT_ITEMS.values()) {
      if (!item.set || item.missing.length > 0) continue;
      const loaded = ITEMS_BY_ID.get(item.id);
      if (loaded?.setId !== item.set || loaded.unmodelled.some((effect) => effect.kind === 'Set')) {
        wrong.push(`${item.id} ${item.name}`);
      }
    }
    expect(wrong).toEqual([]);
  });

  it('keeps every set bonus in the client\'s words', () => {
    const lost: string[] = [];
    for (const [id, set] of ITEM_SETS) {
      const worded = setLines(id).map((line) => line.text);
      const kept = set.bonuses.map((bonus) => `(${bonus.pieces}) ${bonus.text}`);
      if (JSON.stringify(kept) !== JSON.stringify(worded)) lost.push(`${id} ${set.name}`);
    }
    expect(lost).toEqual([]);
  });

  it('fills a capture that came out with no stats', () => {
    // Grovekeeper Trousers: the capture holds armor and set lines only.
    expect(ITEMS_BY_ID.get(273884)?.stats).toMatchObject({ intellect: 19, stamina: 20, healingPower: 21, armor: 164 });
    expect(ITEMS_BY_ID.get(273884)?.setId).toBe(CLIENT_ITEMS.get(273884)?.set);
  });
});
