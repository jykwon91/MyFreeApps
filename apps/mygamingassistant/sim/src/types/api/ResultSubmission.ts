import type { EquipmentSlot } from '../../../vendor/simforever/src/game/items/Item';
import type { Candidate } from '../planner/Candidate';
import type { Focus } from '../planner/Focus';
import type { NotCounted } from '../planner/NotCounted';
import type { SubmittedOutcome } from './SubmittedOutcome';

export interface ResultSubmission {
  /** The usual ranking, or a school's resistance fight. */
  readonly focus: Focus;
  readonly slot: EquipmentSlot;
  readonly kind: Candidate['kind'];
  readonly candidate_id: number;
  readonly name: string;
  readonly crafters: readonly string[];
  readonly needs: string | null;
  readonly cache_key: string;
  readonly not_counted: NotCounted;
  /** In a resistance fight: the member's resistance to its school with the change made. */
  readonly resistance: number | null;
  /** null = the server already holds this key's numbers. */
  readonly outcome: SubmittedOutcome | null;
}
