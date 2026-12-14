import type { SimExecutor } from '../types/planner/SimExecutor';
import { runJob } from './runJob';

/** Runs jobs on the calling thread. */
export function inlineExecutor(): SimExecutor {
  return {
    run: async (job) => runJob(job),
    close: async () => {},
  };
}
