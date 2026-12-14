import { createHash } from 'node:crypto';
import type { SimJob } from '../../types/planner/SimJob';
import type { SimVersions } from '../../types/planner/SimVersions';
import { canonicalJson } from '../canonicalJson';
import { jobKey } from '../jobKey';

/**
 * The key of one stored number: the jobs a verdict starts from (member, change,
 * fights, engine, data and code) and how far it may be carried. The rerun follows
 * from those, so it needs no key of its own.
 */
export function cacheKey(
  jobs: readonly SimJob[],
  versions: SimVersions,
  iterations: number,
  rerunIterations: number,
): string {
  const text = canonicalJson({ jobs: jobs.map((job) => jobKey(job, versions)), iterations, rerunIterations });
  return createHash('sha256').update(text).digest('hex');
}
