import { describe, expect, it } from 'vitest';
import { compare } from '../../src/planner/compare';

const BASE = Array.from({ length: 100 }, (_, i) => 1000 + (i % 7) * 50);
/** The same fights, each moved by `by`, give or take `noise`. */
const moved = (by: number, noise = 0) => BASE.map((value, i) => value + by + (i % 2 ? noise : -noise));

describe('compare', () => {
  it('pairs by iteration, so the spread between fights does not hide a small sure gain', () => {
    const result = compare(BASE, moved(20), true);

    expect(result.delta).toBeCloseTo(20);
    expect(result.deltaInterval[0]).toBeCloseTo(20);
    expect(result.outcome).toBe('better');
    expect(result.borderline).toBe(false);
  });

  it('needs at least 0.5% as well as certainty', () => {
    expect(compare(BASE, moved(3), true)).toMatchObject({ outcome: 'same', borderline: false });
  });

  it('needs certainty as well as size, and asks for more iterations', () => {
    expect(compare(BASE, moved(20, 200), true)).toMatchObject({ outcome: 'same', borderline: true });
  });

  it('is borderline when the interval holds the threshold', () => {
    // 0.45% to 0.75% of the mean: surely a gain, perhaps not a big enough one.
    expect(compare(BASE, moved(7, 8), true).borderline).toBe(true);
  });

  it('reads fewer as better for deaths and damage taken', () => {
    expect(compare(BASE, moved(-20), false)).toMatchObject({ outcome: 'better', gain: expect.closeTo(0.0174, 3) });
    expect(compare(BASE, moved(20), false).outcome).toBe('worse');
  });

  it('gives no share of a baseline of nothing', () => {
    const none = BASE.map(() => 0);

    expect(compare(none, none, false)).toMatchObject({ gain: null, outcome: 'same', borderline: false });
    expect(compare(none, BASE, false)).toMatchObject({ gain: null, outcome: 'worse' });
  });

  it('refuses samples that do not pair', () => {
    expect(() => compare(BASE, BASE.slice(1), true)).toThrow("can't pair");
  });
});
