import { describe, expect, it } from 'vitest';
import { PROFILE_PRESETS, runCheckedBatch, type CharacterProfile } from '../src';
import { ENGINE_ENCHANT_BY_RECIPE } from '../src/config/craftedEnchants';
import { foreverEnchantId } from '../vendor/simforever/src/game/items/foreverEnchants';

const SEED = 4242;
const ITERATIONS = 200;
const MINOR_HASTE_RECIPE = 13948;

/** The SM/DS Warlock preset with its gloves enchant swapped for `enchantId` (none when undefined). */
function warlock(enchantId: number | undefined): CharacterProfile {
  const profile = PROFILE_PRESETS.find((preset) => preset.id === 'warlock_smds')!.build();
  const gloves = profile.equipment.gloves!;
  return {
    ...profile,
    equipment: { ...profile.equipment, gloves: { itemId: gloves.itemId, enchantId } },
    simulation: { ...profile.simulation, seed: SEED, iterations: ITERATIONS },
  };
}

// "Enchant Gloves - Minor Haste" (+1% attack and casting speed) is offered to casters on the guild page.
// The sim must count it: casts and the global cooldown get faster, so a caster's DPS goes up. Same seed
// for both runs, so the difference is the enchant and not the dice.
describe('Enchant Gloves - Minor Haste', () => {
  it('maps to the engine enchant that adds 1% haste', () => {
    expect(ENGINE_ENCHANT_BY_RECIPE.get(MINOR_HASTE_RECIPE)).toBe('+1% Haste');
  });

  it("raises a caster's DPS", () => {
    const bare = runCheckedBatch(warlock(undefined)).result.dps.mean;
    const hasted = runCheckedBatch(warlock(foreverEnchantId('+1% Haste'))).result.dps.mean;
    // About +0.47% on this seed: under the planner's 0.5%, so the guild page shows it as a small gain.
    expect(hasted).toBeGreaterThan(bare * 1.003);
    expect(hasted).toBeLessThan(bare * 1.02);
  });
});
