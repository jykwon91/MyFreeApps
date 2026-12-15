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

/**
 * Keeps each job's result in `dir`, one file per key. A job asked for again while it runs
 * waits for that run: a healer's resistance fights share their healing jobs with the usual plan.
 */
export function cachedExecutor(inner: SimExecutor, dir: string, versions: SimVersions, stats: RunStats): SimExecutor {
  mkdirSync(dir, { recursive: true });
  const running = new Map<string, Promise<JobResult>>();
  const simulate = async (job: SimJob, path: string): Promise<JobResult> => {
    const result = await inner.run(job);
    const timed = (stats.simulated[`${job.fight} ${job.to - job.from}`] ??= { jobs: 0, seconds: 0 });
    timed.jobs += 1;
    timed.seconds += result.seconds;
    // Written aside and renamed, so a run that is stopped never leaves half a file.
    writeFileSync(`${path}.tmp`, gzipSync(JSON.stringify(result)));
    renameSync(`${path}.tmp`, path);
    return result;
  };
  return {
    run: async (job: SimJob) => {
      const key = jobKey(job, versions);
      const path = join(dir, `${key}.json.gz`);
      const cached = read(path);
      if (cached) {
        stats.cacheHits += 1;
        return cached;
      }
      const inFlight = running.get(key);
      if (inFlight) {
        stats.cacheHits += 1;
        return inFlight;
      }
      const started = simulate(job, path).finally(() => running.delete(key));
      running.set(key, started);
      return started;
    },
    close: () => inner.close(),
  };
}
