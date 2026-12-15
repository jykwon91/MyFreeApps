import { createHash } from 'node:crypto';
import { candidateId } from '../../planner/candidateId';
import type { Candidate } from '../../types/planner/Candidate';
import type { SimJob } from '../../types/planner/SimJob';
import type { SimVersions } from '../../types/planner/SimVersions';
import { canonicalJson } from '../canonicalJson';
import { jobKey } from '../jobKey';

/**
 * The key of one stored number: what it is of (the member, or a candidate as the website names it),
 * the jobs a verdict starts from (member, change, fights, engine, data and code) and how far it may
 * be carried. The rerun follows from those, so it needs no key of its own.
 *
 * Two recipes that put on the same enchant run the same jobs; their own ids keep their keys apart,
 * since the website holds each one's result separately.
 */
export function cacheKey(
  candidate: Candidate | null,
  jobs: readonly SimJob[],
  versions: SimVersions,
  iterations: number,
  rerunIterations: number,
): string {
  const text = canonicalJson({
    of: candidate && { kind: candidate.kind, id: candidateId(candidate) },
    jobs: jobs.map((job) => jobKey(job, versions)),
    iterations,
    rerunIterations,
  });
  return createHash('sha256').update(text).digest('hex');
}
