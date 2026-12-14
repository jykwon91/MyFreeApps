import { mkdirSync, writeFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { join } from 'node:path';
import { loadGameData } from '../planner/loadGameData';
import { planGuild } from '../planner/planGuild';
import type { RunOptions } from '../types/planner/RunOptions';
import type { RunStats } from '../types/planner/RunStats';
import { cachedExecutor } from './cachedExecutor';
import { inlineExecutor } from './inlineExecutor';
import { outputDir } from './outputDir';
import { readInputs } from './readInputs';
import { simVersions } from './simVersions';
import { workerPool } from './workerPool';

/** Reads the inputs, plans, and writes `results.json` and the job cache into the output folder. */
export async function runPlan(options: RunOptions): Promise<{ path: string; stats: RunStats }> {
  const out = outputDir(options.out);
  const inputs = readInputs(options.exportPath, options.guildPath);
  const members = options.member ? inputs.members.filter((m) => m.slug === options.member) : inputs.members;
  if (options.member && members.length === 0) throw new Error(`no member ${options.member} in the export`);
  mkdirSync(out, { recursive: true });

  const versions = simVersions();
  const stats: RunStats = { cacheHits: 0, simulated: {} };
  const workers = options.workers ?? Math.max(1, availableParallelism() - 1);
  const threads = workers > 0 ? workerPool(workers) : inlineExecutor();
  const executor = cachedExecutor(threads, join(out, 'cache'), versions, stats);
  try {
    const plan = await planGuild(members, inputs.guild, loadGameData(), {
      executor,
      iterations: options.iterations,
      rerunIterations: options.rerunIterations,
    });
    const path = join(out, 'results.json');
    writeFileSync(path, JSON.stringify({ versions, unavailable: inputs.unavailable, ...plan }, null, 2));
    return { path, stats };
  } finally {
    await executor.close();
  }
}
