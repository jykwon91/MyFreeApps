import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { loadGameData } from '../planner/loadGameData';
import { planGuild } from '../planner/planGuild';
import type { RunOptions } from '../types/planner/RunOptions';
import type { RunStats } from '../types/planner/RunStats';
import { openExecutor } from './openExecutor';
import { outputDir } from './outputDir';
import { readInputs } from './readInputs';

/** Reads the inputs, plans, and writes `results.json` and the job cache into the output folder. */
export async function runPlan(options: RunOptions): Promise<{ path: string; stats: RunStats }> {
  // Refused before anything is read or fetched.
  outputDir(options.out);
  const inputs = 'api' in options ? await options.api.inputs() : readInputs(options.exportPath, options.guildPath);
  const members = options.member ? inputs.members.filter((m) => m.slug === options.member) : inputs.members;
  if (options.member && members.length === 0) throw new Error('the --member given is not in the export');

  const { out, versions, stats, executor } = openExecutor(options.out, options.workers);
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
