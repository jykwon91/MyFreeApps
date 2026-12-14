import { ITEMS_BY_ID } from '../../vendor/simforever/src/game/items/itemData';
import { addRolledItems } from '../items/rolledItems';
import { applyCandidate } from '../planner/applyCandidate';
import type { JobResult } from '../types/planner/JobResult';
import type { SimJob } from '../types/planner/SimJob';
import { sampleFight } from './sampleFight';

export function runJob(job: SimJob): JobResult {
  const started = performance.now();
  addRolledItems(job.rolledItems);
  // The engine drops an item it doesn't know without a word, so a job that names one must not run.
  const unknown = Object.values(job.profile.equipment).filter((equipped) => equipped && !ITEMS_BY_ID.has(equipped.itemId));
  if (unknown.length > 0) throw new Error(`the job names items this thread doesn't have: ${unknown.map((e) => e!.itemId).join(', ')}`);
  const profile = job.candidate ? applyCandidate(job.profile, job.candidate).profile : job.profile;
  const samples = sampleFight(profile, job.fight, job.from, job.to);
  return { samples, seconds: (performance.now() - started) / 1000 };
}
