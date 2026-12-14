/** `npm run plan -- --export members.json --guild help.json --out <folder outside the repository>` */
import { parseArgs } from 'node:util';
import { runPlan } from './runPlan';

const { values } = parseArgs({
  options: {
    export: { type: 'string' },
    guild: { type: 'string' },
    out: { type: 'string' },
    member: { type: 'string' },
    workers: { type: 'string' },
  },
});
const { export: exportPath, guild: guildPath, out, member, workers } = values;
if (!exportPath || !guildPath || !out) throw new Error('--export, --guild and --out are all required');
if (workers !== undefined && !/^\d+$/.test(workers)) throw new Error(`--workers ${workers} is not a number`);

const { path, stats } = await runPlan({
  exportPath,
  guildPath,
  out,
  member,
  workers: workers === undefined ? undefined : Number(workers),
});
console.log(`Wrote ${path}`);
console.log(`Cached jobs reused: ${stats.cacheHits}`);
for (const [group, { jobs, seconds }] of Object.entries(stats.simulated)) {
  console.log(`${group} iterations: ${jobs} jobs, ${(seconds / jobs).toFixed(2)} s each`);
}
