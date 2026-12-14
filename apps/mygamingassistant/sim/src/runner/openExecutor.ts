import { mkdirSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { join } from 'node:path';
import type { RunStats } from '../types/planner/RunStats';
import type { SimExecutor } from '../types/planner/SimExecutor';
import type { SimVersions } from '../types/planner/SimVersions';
import { cachedExecutor } from './cachedExecutor';
import { inlineExecutor } from './inlineExecutor';
import { outputDir } from './outputDir';
import { simVersions } from './simVersions';
import { workerPool } from './workerPool';

export interface OpenExecutor {
  readonly out: string;
  readonly versions: SimVersions;
  readonly stats: RunStats;
  readonly executor: SimExecutor;
}

/** Threads behind the job cache of the output folder. The caller closes `executor`. */
export function openExecutor(outPath: string, workerCount?: number): OpenExecutor {
  const out = outputDir(outPath);
  mkdirSync(out, { recursive: true });
  const versions = simVersions();
  const stats: RunStats = { cacheHits: 0, simulated: {} };
  const workers = workerCount ?? Math.max(1, availableParallelism() - 1);
  const threads = workers > 0 ? workerPool(workers) : inlineExecutor();
  return { out, versions, stats, executor: cachedExecutor(threads, join(out, 'cache'), versions, stats) };
}
