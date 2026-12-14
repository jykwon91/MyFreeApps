/**
 * What a role is judged on. DPS: damage. Healer: healing in each of the two
 * healer fights. Tank: survival (deaths, then damage taken when deaths don't
 * differ) and threat. Two metrics count equally.
 */
import { MIN_RELATIVE_GAIN } from '../config/planner';
import type { Comparison } from '../types/planner/Comparison';
import type { FightKind } from '../types/planner/FightKind';
import type { Metric } from '../types/planner/Metric';
import type { Role } from '../types/planner/Role';
import type { Samples } from '../types/planner/Samples';
import type { VerdictKind } from '../types/planner/VerdictKind';
import { compare } from './compare';

export const FIGHTS_BY_ROLE: Readonly<Record<Role, readonly FightKind[]>> = {
  dps: ['target'],
  tank: ['target'],
  healer: ['tank', 'raid'],
};

type SamplesByFight = Readonly<Partial<Record<FightKind, Samples>>>;

function single(id: Metric['id'], name: string, comparison: Comparison): Metric {
  const { outcome, gain, borderline } = comparison;
  return { id, outcome, gain, borderline, comparisons: { [name]: comparison } };
}

function survival(base: Samples, candidate: Samples): Metric {
  const deaths = compare(base.deaths, candidate.deaths, false);
  const damageTaken = compare(base.damageTaken, candidate.damageTaken, false);
  const decides = deaths.outcome === 'same' ? damageTaken : deaths;
  return {
    id: 'survival',
    outcome: decides.outcome,
    gain: decides.gain,
    borderline: deaths.borderline || (deaths.outcome === 'same' && damageTaken.borderline),
    comparisons: { deaths, damageTaken },
  };
}

export function metricsFor(role: Role, base: SamplesByFight, candidate: SamplesByFight): Metric[] {
  const pair = (fight: FightKind) => {
    const before = base[fight];
    const after = candidate[fight];
    if (!before || !after) throw new Error(`no samples for the ${fight} fight`);
    return { before, after };
  };
  if (role === 'healer') {
    return (['tank', 'raid'] as const).map((fight) => {
      const { before, after } = pair(fight);
      return single(`healing_${fight}`, 'hps', compare(before.hps, after.hps, true));
    });
  }
  const { before, after } = pair('target');
  if (role === 'dps') return [single('dps', 'dps', compare(before.dps, after.dps, true))];
  return [survival(before, after), single('threat', 'tps', compare(before.tps, after.tps, true))];
}

/** A damage dealer's threshold only matters upwards; with two metrics a loss matters too. */
export function isBorderline(role: Role, metrics: readonly Metric[]): boolean {
  if (role !== 'dps') return metrics.some((metric) => metric.borderline);
  const { gainInterval } = metrics[0].comparisons.dps;
  return !!gainInterval && gainInterval[0] < MIN_RELATIVE_GAIN && MIN_RELATIVE_GAIN < gainInterval[1];
}

export function verdictOf(metrics: readonly Metric[]): VerdictKind {
  if (!metrics.some((metric) => metric.outcome === 'better')) return 'not_upgrade';
  return metrics.some((metric) => metric.outcome === 'worse') ? 'trade_off' : 'upgrade';
}
