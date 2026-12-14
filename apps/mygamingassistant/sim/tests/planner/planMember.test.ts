/** The iteration schedule, against an executor that returns written numbers. */
import { describe, expect, it } from 'vitest';
import { planSlots } from '../../src/planner/planMember';
import type { Candidate } from '../../src/types/planner/Candidate';
import type { SimExecutor } from '../../src/types/planner/SimExecutor';
import type { SimJob } from '../../src/types/planner/SimJob';
import { PRESETS_BY_ID } from '../../vendor/simforever/src/profiles/presets';

const PROFILE = PRESETS_BY_ID.get('two_hand_arms')!.build();

const chest = (itemId: number): Candidate => ({
  kind: 'item', slot: 'chest', itemId, name: `item ${itemId}`, crafters: [], needs: null,
});

/** `dps(candidate, iteration)`; everything else is zero. */
function scripted(dps: (itemId: number | null, i: number) => number) {
  const jobs: SimJob[] = [];
  const executor: SimExecutor = {
    run: async (job) => {
      jobs.push(job);
      const id = job.candidate?.kind === 'item' ? job.candidate.itemId : null;
      const values = Array.from({ length: job.to - job.from }, (_, i) => dps(id, job.from + i));
      const zero = values.map(() => 0);
      return { samples: { dps: values, tps: zero, hps: zero, deaths: zero, damageTaken: zero }, seconds: 0 };
    },
    close: async () => {},
  };
  return { executor, jobs };
}

const ran = (jobs: SimJob[]) =>
  jobs.map((j) => `${j.candidate?.kind === 'item' ? j.candidate.itemId : 'baseline'} ${j.from}-${j.to}`).sort();

describe('planSlots', () => {
  // 12422 is surely better, 12640 surely worse; 16008's 0.6% is only sure after more iterations.
  const dps = (id: number | null, i: number) => {
    if (id === 12422) return 1100;
    if (id === 12640) return 900;
    if (id === 16008) return 1000 + 6 + (i % 2 ? 200 : -200);
    return 1000;
  };

  it('carries only the borderline comparisons on to 10000, with the baseline run once', async () => {
    const { executor, jobs } = scripted(dps);

    const [slot] = await planSlots(PROFILE, 'dps', [chest(12422), chest(12640), chest(16008)], { executor });

    expect(ran(jobs)).toEqual([
      '12422 0-3000',
      '12640 0-3000',
      '16008 0-3000',
      '16008 3000-10000',
      'baseline 0-3000',
      'baseline 3000-10000',
    ]);
    expect(slot.tried).toBe(3);
    expect(slot.kept.map((r) => [r.candidate.name, r.verdict, r.iterations])).toEqual([
      ['item 12422', 'upgrade', 3000],
      ['item 16008', 'upgrade', 10000],
    ]);
  });

  it('carries the assumption a candidate is simulated on into its verdict', async () => {
    const { executor } = scripted(() => 1000);
    // Heart of Wyrmthalak: its rate comes from Classic server data, and its Orc bonus never applies.
    const trinket: Candidate = { kind: 'item', slot: 'trinket1', itemId: 22321, name: 'Heart of Wyrmthalak', crafters: [], needs: null };

    const [slot] = await planSlots(PROFILE, 'dps', [trinket], { executor });

    expect(slot.kept[0]?.notCounted.assumed.gained).toEqual([
      expect.objectContaining({ source: 'Heart of Wyrmthalak', assumption: expect.stringContaining('assumed rate: 3 procs a minute') }),
    ]);
    expect(slot.kept[0]?.notCounted.gained).toEqual([]);
  });

  it('simulates nothing for a member with no candidates', async () => {
    const { executor, jobs } = scripted(dps);

    expect(await planSlots(PROFILE, 'dps', [], { executor })).toEqual([]);
    expect(jobs).toEqual([]);
  });
});
