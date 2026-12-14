/**
 * `npm run plan -- --export members.json --guild help.json --out <folder outside the repository>`
 * `npm run plan -- --api https://<site>/api --out <folder> [--upload]`, token in SIM_EXPORT_TOKEN.
 */
import { parseArgs } from 'node:util';
import { TOKEN_VARIABLE } from '../config/simApi';
import type { RunStats } from '../types/planner/RunStats';
import { ApiError } from './api/ApiError';
import { simApi } from './api/simApi';
import { runPlan } from './runPlan';
import { parseShard } from './shard';
import { runUpload } from './upload/runUpload';

const { values } = parseArgs({
  options: {
    export: { type: 'string' },
    guild: { type: 'string' },
    api: { type: 'string' },
    upload: { type: 'boolean' },
    out: { type: 'string' },
    member: { type: 'string' },
    workers: { type: 'string' },
    shard: { type: 'string' },
  },
});
const { export: exportPath, guild: guildPath, api: address, upload, out, member, workers, shard } = values;
if (!out) throw new Error('--out is required');
if (workers !== undefined && !/^\d+$/.test(workers)) throw new Error(`--workers ${workers} is not a number`);
if (address && (exportPath || guildPath)) throw new Error('--api replaces --export and --guild');
if (!address && (upload || !exportPath || !guildPath)) {
  throw new Error('give --export and --guild, or --api (which --upload needs)');
}

function apiFromEnvironment(url: string) {
  const token = process.env[TOKEN_VARIABLE];
  if (!token) throw new Error(`set ${TOKEN_VARIABLE} in the environment`);
  return simApi(url, token);
}

function printStats(stats: RunStats): void {
  console.log(`Cached jobs reused: ${stats.cacheHits}`);
  for (const [group, { jobs, seconds }] of Object.entries(stats.simulated)) {
    console.log(`${group} iterations: ${jobs} jobs, ${(seconds / jobs).toFixed(2)} s each`);
  }
}

const settings = {
  out,
  member,
  shard: shard === undefined ? undefined : parseShard(shard),
  workers: workers === undefined ? undefined : Number(workers),
};

async function main(): Promise<void> {
  if (address && upload) {
    const summary = await runUpload({ ...settings, api: apiFromEnvironment(address) });
    console.log(
      `Members posted: ${summary.posted} of ${summary.members} (not simulatable: ${summary.unsimulatable})`,
    );
    if (summary.stale > 0) console.log(`Gear changed during the run, left for the next one: ${summary.stale}`);
    console.log(`Results new: ${summary.computed}, already stored: ${summary.unchanged}, removed: ${summary.removed}`);
    printStats(summary.stats);
    for (const failure of summary.failures) console.error(`A member failed: ${failure}`);
    if (summary.failures.length > 0) process.exitCode = 1;
    return;
  }
  const { path, stats } = await runPlan(
    address
      ? { ...settings, api: apiFromEnvironment(address) }
      : { ...settings, exportPath: exportPath!, guildPath: guildPath! },
  );
  console.log(`Wrote ${path}`);
  printStats(stats);
}

try {
  await main();
} catch (error) {
  // With --api this may run where logs are public: no message that could quote the fetched data.
  if (!address || error instanceof ApiError) throw error;
  console.error(`Failed: ${(error as Error).name}`);
  process.exitCode = 1;
}
