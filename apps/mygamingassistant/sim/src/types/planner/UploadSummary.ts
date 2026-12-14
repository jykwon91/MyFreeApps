import type { RunStats } from './RunStats';

/** Counts only: this is what gets printed. */
export interface UploadSummary {
  readonly members: number;
  readonly posted: number;
  /** Posted as not simulatable, so nothing is stored for them. */
  readonly unsimulatable: number;
  readonly computed: number;
  readonly unchanged: number;
  readonly removed: number;
  /** One entry per member that failed: an error with no names in it. */
  readonly failures: readonly string[];
  readonly stats: RunStats;
}
