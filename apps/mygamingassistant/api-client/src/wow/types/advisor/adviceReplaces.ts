import type { AdviceStatChange } from "./adviceStatChange";

/** What the new item would take the place of. */
export interface AdviceReplaces {
  slotLabel: string;
  /** Null = the slot is empty. */
  worn: { id: number; name: string } | null;
  /** Null = the worn piece's stats aren't known, so there's no comparing. */
  changes: readonly AdviceStatChange[] | null;
  /** Set bonuses the swap would turn off. */
  warnings: readonly string[];
}
