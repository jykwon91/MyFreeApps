import type { Samples } from './Samples';

export interface JobResult {
  readonly samples: Samples;
  /** Time the simulating took, on the thread that did it. */
  readonly seconds: number;
}
