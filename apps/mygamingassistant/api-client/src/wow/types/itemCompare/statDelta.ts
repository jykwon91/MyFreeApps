import type { StatKey } from "../../data/statKeys";

/** How much one stat changes when the candidate replaces the equipped item; never 0. */
export interface StatDelta {
  key: StatKey;
  amount: number;
}
