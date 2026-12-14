import { describe, expect, it } from 'vitest';
import { notCountedChange } from '../../src/planner/notCountedChange';

const effect = (slot: string, source: string, text = 'Use: something') => ({
  kind: 'Use',
  text,
  reason: 'not modelled',
  slot,
  source,
});

describe('notCountedChange', () => {
  it('lists the changed slots on each side and leaves the rest out', () => {
    const before = [effect('chest', 'Old Chest'), effect('trinket1', 'Kept Trinket')];
    const after = [effect('chest', 'New Chest'), effect('trinket1', 'Kept Trinket')];

    expect(notCountedChange(before, after, ['chest'])).toEqual({
      gained: [effect('chest', 'New Chest')],
      lost: [effect('chest', 'Old Chest')],
    });
  });

  it('lists a set bonus the change starts or ends, and not one it keeps', () => {
    const kept = effect('set', 'Kept Set (2)', 'Chance on hit: kept');
    const ended = effect('set', 'Broken Set (3)', 'Chance on hit: ended');
    const started = effect('set', 'New Set (2)', 'Chance on hit: started');

    expect(notCountedChange([kept, ended], [kept, started], ['legs'])).toEqual({
      gained: [started],
      lost: [ended],
    });
  });
});
