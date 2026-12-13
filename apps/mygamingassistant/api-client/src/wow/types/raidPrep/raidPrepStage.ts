/** One numbered stage of getting ready. `total` 0: nothing to tick. */
export interface RaidPrepStage {
  id: string;
  title: string;
  done: number;
  total: number;
}
