import type { SimExecutor } from './SimExecutor';

export interface PlanOptions {
  readonly executor: SimExecutor;
  /** Iterations for every job, and the total a borderline one is carried to. */
  readonly iterations?: number;
  readonly rerunIterations?: number;
}
