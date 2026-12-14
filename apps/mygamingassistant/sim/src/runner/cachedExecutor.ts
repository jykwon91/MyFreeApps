import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { gunzipSync, gzipSync } from 'node:zlib';
import type { JobResult } from '../types/planner/JobResult';
import type { RunStats } from '../types/planner/RunStats';
import type { SimExecutor } from '../types/planner/SimExecutor';
import type { SimJob } from '../types/planner/SimJob';
import type { SimVersions } from '../types/planner/SimVersions';
import { jobKey } from './jobKey';

function read(path: string): JobResult | undefined {
  try {
    return JSON.parse(gunzipSync(readFileSync(path)).toString('utf8')) as JobResult;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return undefined;
    throw error;
  }
}

/** Keeps each job's result in `dir`, one file per key. */
export function cachedExecutor(inner: SimExecutor, dir: string, versions: SimVersions, stats: RunStats): SimExecutor {
  mkdirSync(dir, { recursive: true });
  return {
    run: async (job: SimJob) => {
      const path = join(dir, `${jobKey(job, versions)}.json.gz`);
      const cached = read(path);
      if (cached) {
        stats.cacheHits += 1;
        return cached;
      }
      const result = await inner.run(job);
      const timed = (stats.simulated[`${job.fight} ${job.to - job.from}`] ??= { jobs: 0, seconds: 0 });
      timed.jobs += 1;
      timed.seconds += result.seconds;
      // Written aside and renamed, so a run that is stopped never leaves half a file.
      writeFileSync(`${path}.tmp`, gzipSync(JSON.stringify(result)));
      renameSync(`${path}.tmp`, path);
      return result;
    },
    close: () => inner.close(),
  };
}
