import { createHash } from 'node:crypto';
import type { SimJob } from '../types/planner/SimJob';
import type { SimVersions } from '../types/planner/SimVersions';
import { resistFight } from '../config/resistFights';
import { schoolOf } from '../resist/resistFightKind';
import { canonicalJson } from './canonicalJson';

/** The cache key of a job: only what decides its samples, so names and crafters are left out. */
export function jobKey(job: SimJob, versions: SimVersions): string {
  const { candidate } = job;
  const change = candidate && {
    kind: candidate.kind,
    slot: candidate.slot,
    id: candidate.kind === 'item' ? candidate.itemId : candidate.enchantId,
  };
  // How many iterations the profile asks for doesn't matter: the job says which it runs.
  const { iterations: _iterations, ...simulation } = job.profile.simulation;
  // A resistance fight's boss spells live outside src/ (the website shows them too), so the code hash misses them.
  const school = schoolOf(job.fight);
  const text = canonicalJson({
    ...(school && { bossSpells: resistFight(school).hits }),
    profile: { ...job.profile, simulation },
    candidate: change,
    fight: job.fight,
    from: job.from,
    to: job.to,
    versions,
  });
  return createHash('sha256').update(text).digest('hex');
}
