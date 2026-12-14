import { describe, expect, it } from 'vitest';
import { isBorderline, metricsFor, verdictOf } from '../../src/planner/judge';
import { rankResults } from '../../src/planner/rank';
import type { CandidateResult } from '../../src/types/planner/CandidateResult';
import type { Samples } from '../../src/types/planner/Samples';

const flat = (value: number) => Array.from({ length: 50 }, (_, i) => value + (value && (i % 5)));
const samples = (changes: Partial<Record<keyof Samples, number>> = {}): Samples => {
  const values = { dps: 1000, tps: 1500, hps: 800, deaths: 8, damageTaken: 50_000, ...changes };
  return Object.fromEntries(Object.entries(values).map(([key, value]) => [key, flat(value)])) as unknown as Samples;
};
const tank = (changes: Parameters<typeof samples>[0]) =>
  metricsFor('tank', { target: samples() }, { target: samples(changes) });

describe('a tank', () => {
  it.each([
    ['fewer deaths, same threat', { deaths: 7 }, 'upgrade'],
    ['more threat, same survival', { tps: 1600 }, 'upgrade'],
    ['more threat, more deaths', { tps: 1600, deaths: 9 }, 'trade_off'],
    ['fewer deaths, less threat', { tps: 1400, deaths: 7 }, 'trade_off'],
    ['less threat only', { tps: 1400 }, 'not_upgrade'],
    ['nothing', {}, 'not_upgrade'],
    ['less damage taken at the same deaths', { damageTaken: 49_000 }, 'upgrade'],
    ['more deaths, less damage taken', { deaths: 9, damageTaken: 49_000 }, 'not_upgrade'],
  ])('%s: %s', (_, changes, verdict) => {
    expect(verdictOf(tank(changes))).toBe(verdict);
  });

  it('keeps both numbers of a trade-off', () => {
    const [survival, threat] = tank({ tps: 1600, deaths: 9 });

    expect(survival).toMatchObject({ id: 'survival', outcome: 'worse' });
    expect(survival.comparisons.deaths.delta).toBeCloseTo(1);
    expect(threat).toMatchObject({ id: 'threat', outcome: 'better' });
    expect(threat.comparisons.tps.delta).toBeCloseTo(100);
  });
});

describe('a healer', () => {
  it('is judged on hps in both healer fights', () => {
    const metrics = metricsFor(
      'healer',
      { tank: samples(), raid: samples() },
      { tank: samples({ hps: 900, dps: 1 }), raid: samples({ hps: 700 }) },
    );

    expect(metrics.map((m) => [m.id, m.outcome])).toEqual([
      ['healing_tank', 'better'],
      ['healing_raid', 'worse'],
    ]);
    expect(verdictOf(metrics)).toBe('trade_off');
  });
});

describe('a damage dealer', () => {
  const dps = (value: number) => metricsFor('dps', { target: samples() }, { target: samples({ dps: value, tps: 1 }) });

  it('is judged on dps alone', () => {
    expect(verdictOf(dps(1100))).toBe('upgrade');
    expect(verdictOf(dps(900))).toBe('not_upgrade');
    expect(isBorderline('dps', dps(900))).toBe(false);
  });
});

describe('rankResults', () => {
  const result = (itemId: number, verdict: CandidateResult['verdict'], gain: number) =>
    ({ candidate: { kind: 'item', itemId }, verdict, metrics: [{ gain }] }) as unknown as CandidateResult;

  it('puts upgrades before trade-offs before the rest, each by gain', () => {
    const ranked = rankResults([
      result(1, 'not_upgrade', 0.9),
      result(2, 'upgrade', 0.01),
      result(3, 'trade_off', 0.5),
      result(4, 'upgrade', 0.02),
    ]);

    expect(ranked.map((r) => (r.candidate as { itemId: number }).itemId)).toEqual([4, 2, 3, 1]);
  });
});
