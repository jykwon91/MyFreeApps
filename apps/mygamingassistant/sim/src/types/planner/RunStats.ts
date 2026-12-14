/** What a run cost. Timing is measured, so it differs between runs; the results don't. */
export interface RunStats {
  cacheHits: number;
  /** By `<fight> <iterations>`: how many jobs ran and their total seconds on a worker. */
  readonly simulated: Record<string, { jobs: number; seconds: number }>;
}
