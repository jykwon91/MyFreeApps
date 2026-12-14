/** The planner's own loop has to be the engine's fight, not a likeness of it. */
import { describe, expect, it } from 'vitest';
import { sampleFight } from '../../src/runner/sampleFight';
import { PRESETS_BY_ID } from '../../vendor/simforever/src/profiles/presets';
import { runHealerBatch, runProfileBatch } from '../../vendor/simforever/src/simulator';

const ITERATIONS = 20;

function preset(id: string) {
  const profile = PRESETS_BY_ID.get(id)!.build();
  return { ...profile, simulation: { ...profile.simulation, iterations: ITERATIONS } };
}

/** The engine gets each iteration as a difference of running totals, so the last digits differ. */
function expectSame(actual: readonly number[], expected: readonly number[]) {
  expect(actual).toHaveLength(expected.length);
  actual.forEach((value, i) => expect(value).toBeCloseTo(expected[i], 6));
}

const mean = (values: readonly number[]) => values.reduce((a, b) => a + b, 0) / values.length;

describe('sampleFight', () => {
  it.each(['two_hand_arms', 'prot_warr', 'bm_hunter'])('matches runProfileBatch for %s', (id) => {
    const batch = runProfileBatch(preset(id));

    const samples = sampleFight(preset(id), 'target', 0, ITERATIONS);

    expectSame(samples.dps, batch.dpsSamples);
    expectSame(samples.tps, batch.tpsSamples);
    expect(samples.deaths).toEqual(batch.deathSamples);
    expect(mean(samples.damageTaken)).toBeCloseTo(batch.survival.damageTaken, 6);
  });

  it.each(['tank', 'raid'] as const)('matches runHealerBatch in the %s healer fight', (fight) => {
    const batch = runHealerBatch(preset('priest_holy'), fight);

    expectSame(sampleFight(preset('priest_holy'), fight, 0, ITERATIONS).hps, batch.hpsSamples);
  });

  it('gives the same fights in slices as at once', () => {
    const profile = preset('prot_warr');
    const whole = sampleFight(profile, 'target', 0, 10);

    const first = sampleFight(profile, 'target', 0, 4);
    const rest = sampleFight(profile, 'target', 4, 10);

    expect([...first.dps, ...rest.dps]).toEqual(whole.dps);
    expect([...first.damageTaken, ...rest.damageTaken]).toEqual(whole.damageTaken);
  });
});
