import { describe, expect, it } from 'vitest';
import { PROFILE_PRESETS, runCheckedBatch, type CharacterProfile } from '../src';

const SEED = 12345;
const ITERATIONS = 100;

function protWarrior(seed: number): CharacterProfile {
  const preset = PROFILE_PRESETS.find((p) => p.id === 'prot_warr');
  if (!preset) throw new Error('the prot_warr preset is gone');
  const profile = preset.build();
  return { ...profile, simulation: { ...profile.simulation, seed, iterations: ITERATIONS } };
}

describe('Protection Warrior preset', () => {
  const result = runCheckedBatch(protWarrior(SEED)).result;

  it('runs every iteration and does damage and threat', () => {
    expect(result.dpsSamples).toHaveLength(ITERATIONS);
    expect(result.tpsSamples).toHaveLength(ITERATIONS);
    expect(Math.min(...result.dpsSamples)).toBeGreaterThan(0);
    expect(result.tps.mean).toBeGreaterThan(result.dps.mean);
  });

  it('reproduces a run from its seed', () => {
    const again = runCheckedBatch(protWarrior(SEED)).result;
    expect(again.dpsSamples).toEqual(result.dpsSamples);
    expect(again.tpsSamples).toEqual(result.tpsSamples);
  });

  it('gives different fights for a different seed', () => {
    expect(runCheckedBatch(protWarrior(SEED + 1)).result.dpsSamples).not.toEqual(result.dpsSamples);
  });

  // A change here means the vendored engine now computes something else: expected after an
  // upgrade or a patch (update the numbers), a fault otherwise.
  it('matches the recorded result for the vendored version', () => {
    expect({ dps: result.dps.mean.toFixed(4), tps: result.tps.mean.toFixed(4) }).toMatchInlineSnapshot(`
      {
        "dps": "615.4362",
        "tps": "1594.5519",
      }
    `);
  });
});
