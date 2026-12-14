import type { JobResult } from './JobResult';
import type { SimJob } from './SimJob';

export interface SimExecutor {
  run(job: SimJob): Promise<JobResult>;
  close(): Promise<void>;
}
