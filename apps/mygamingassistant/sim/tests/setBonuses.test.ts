import { describe, expect, it } from 'vitest';
import {
  schoolPowerForStyle,
  setBonusIdsForEquipment,
  statsForStyle,
  unmodelledEffects,
  weaponsForEquipment,
  wornSets,
} from '../vendor/simforever/src/game/items/equipment';
import type { Equipment } from '../vendor/simforever/src/game/items/Item';
import { CLIENT_ENCHANT_ID_BASE, ITEMS_BY_ID, ITEM_SETS } from '../vendor/simforever/src/game/items/itemData';
import { PRESETS_BY_ID } from '../vendor/simforever/src/profiles/presets';
import { createPlayerFor } from '../vendor/simforever/src/simulator/trainingDummyEncounter';
import { runCheckedBatch } from '../src';

const DEVILSAUR = { set: 143, leggings: 15062, gauntlets: 15063 };
const DAL_REND = { set: 41, offHand: 12939, mainHand: 12940 };
/** Forever's Darkmantle: 2 resistances, 3 health regen, 4 Energize, 5 snare removal, 6 attack power. */
const DARKMANTLE = [226825, 226826, 226827, 226828, 226829, 226830];
const SCOPE_7 = CLIENT_ENCHANT_ID_BASE + 664;

const wearing = (...items: number[]): Equipment =>
  Object.fromEntries(
    (['legs', 'gloves', 'chest', 'shoulders', 'head', 'wrists'] as const)
      .slice(0, items.length)
      .map((slot, i) => [slot, { itemId: items[i] }]),
  );

const difference = (more: Equipment, less: Equipment) => {
  const [a, b] = [statsForStyle(more, 'dual_wield'), statsForStyle(less, 'dual_wield')] as Record<string, number>[];
  return Object.fromEntries(
    Object.keys({ ...a, ...b })
      .map((key) => [key, (a[key] ?? 0) - (b[key] ?? 0)] as const)
      .filter(([, value]) => value !== 0),
  );
};

describe('set bonuses', () => {
  it('reads every set bonus the client words as a flat stat', () => {
    const [bonus] = ITEM_SETS.get(DEVILSAUR.set)!.bonuses;
    expect(bonus).toMatchObject({ pieces: 2, unmodelled: [], procs: [] });
    expect(Object.keys(bonus.stats).length + Object.keys(bonus.tableModifiers).length).toBeGreaterThan(0);
  });

  it('gives nothing for one piece and the bonus for two', () => {
    const one = wearing(DEVILSAUR.leggings);
    const two = wearing(DEVILSAUR.leggings, DEVILSAUR.gauntlets);

    expect(wornSets(one, 'dual_wield')).toEqual([]);
    expect(wornSets(two, 'dual_wield').map((worn) => [worn.set.id, worn.pieces])).toEqual([[DEVILSAUR.set, 2]]);
    const gauntletsAlone = difference(wearing(DEVILSAUR.leggings, DEVILSAUR.gauntlets), one);
    const gauntletStats = statsForStyle({ gloves: { itemId: DEVILSAUR.gauntlets } }, 'dual_wield');
    const setStats = ITEM_SETS.get(DEVILSAUR.set)!.bonuses[0].stats as Record<string, number>;
    for (const [stat, value] of Object.entries(setStats)) {
      expect(gauntletsAlone[stat]).toBe(((gauntletStats as Record<string, number>)[stat] ?? 0) + value);
    }
  });

  it('counts one item id once, however many slots hold it', () => {
    const twice: Equipment = { mainHand: { itemId: DAL_REND.mainHand }, offHand: { itemId: DAL_REND.mainHand } };
    expect(wornSets(twice, 'dual_wield')).toEqual([]);
  });

  it('counts only what the combat style can hold', () => {
    const both: Equipment = { mainHand: { itemId: DAL_REND.mainHand }, offHand: { itemId: DAL_REND.offHand } };

    expect(difference(both, { mainHand: { itemId: DAL_REND.mainHand } })).toMatchObject({ attackPower: 50 });
    expect(wornSets(both, 'two_hander')).toEqual([]);
  });

  it('lists the bonus lines it does not model, and none it does', () => {
    const effects = unmodelledEffects(wearing(...DARKMANTLE.slice(0, 5)), 'dual_wield');
    const fromSet = effects.filter((effect) => effect.kind === 'Set').map((effect) => effect.text);

    expect(fromSet).toContain('Restores 15 health per 5 sec.');
    expect(fromSet.some((text) => /Snare/.test(text))).toBe(true);
    expect(fromSet.some((text) => /Energy/.test(text))).toBe(false);
    expect(fromSet.some((text) => /Resistances/.test(text))).toBe(true);
  });

  it('switches on Energize at four Darkmantle pieces, once even when the profile asks for it too', () => {
    expect(setBonusIdsForEquipment(wearing(...DARKMANTLE.slice(0, 3)), 'dual_wield')).toEqual([]);
    expect(setBonusIdsForEquipment(wearing(...DARKMANTLE.slice(0, 4)), 'dual_wield')).toEqual(['energize']);

    const preset = PRESETS_BY_ID.get('rogue_combat')!.build();
    const equipment = { ...preset.equipment, ...wearing(...DARKMANTLE.slice(0, 4)) };
    const player = createPlayerFor({ ...preset, equipment, setBonuses: ['energize'] }, []);
    expect(player.reactions.filter((reaction) => reaction.id === 'energize')).toHaveLength(1);
  });

  it('adds a set bonus that names a school to that school', () => {
    // Blessed Plate's six-piece Holy bonus is the one craftable set that names a school.
    const blessed = [...ITEM_SETS.values()].find((set) => set.name === 'Blessed Plate');
    const bonus = blessed?.bonuses.find((b) => Object.keys(b.schoolPower).length > 0);
    expect(bonus?.schoolPower).toBeDefined();
    const pieces = [...ITEMS_BY_ID.values()].filter((item) => item.setId === blessed!.id).map((item) => item.id);
    expect(pieces.length).toBeGreaterThanOrEqual(bonus!.pieces);
    expect(schoolPowerForStyle(wearing(...pieces.slice(0, bonus!.pieces)), 'one_hand_shield')).toMatchObject(bonus!.schoolPower);
  });
});

describe('client enchant weapon damage', () => {
  it('adds a scope to the bow it is on and to nothing else', () => {
    const preset = PRESETS_BY_ID.get('bm_hunter')!.build();
    const plain = weaponsForEquipment(preset.equipment, 'ranged');
    const ranged = preset.equipment.ranged!;
    const scoped = weaponsForEquipment({ ...preset.equipment, ranged: { ...ranged, enchantId: SCOPE_7 } }, 'ranged');

    expect(scoped.ranged!.baseDamage).toBe(plain.ranged!.baseDamage + 7);
    expect(scoped.mainHand).toEqual(plain.mainHand);
  });

  it('raises a fixed-seed hunter run', () => {
    const preset = PRESETS_BY_ID.get('bm_hunter')!.build();
    const run = (enchantId?: number) =>
      runCheckedBatch({
        ...preset,
        equipment: { ...preset.equipment, ranged: { itemId: preset.equipment.ranged!.itemId, enchantId } },
        simulation: { ...preset.simulation, seed: 7, iterations: 20 },
      }).result.dps.mean;

    expect(run(SCOPE_7)).toBeGreaterThan(run(undefined));
  });
});
