import { applyCandidate } from '../planner/applyCandidate';
import type { JobResult } from '../types/planner/JobResult';
import type { SimJob } from '../types/planner/SimJob';
import { sampleFight } from './sampleFight';

export function runJob(job: SimJob): JobResult {
  const started = performance.now();
  const profile = job.candidate ? applyCandidate(job.profile, job.candidate).profile : job.profile;
  const samples = sampleFight(profile, job.fight, job.from, job.to);
  return { samples, seconds: (performance.now() - started) / 1000 };
}
