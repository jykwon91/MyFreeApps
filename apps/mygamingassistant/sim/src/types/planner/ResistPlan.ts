import type { ResistSchool } from '../resist/ResistSchool';
import type { SlotResult } from './SlotResult';

/** A member's results in one school's resistance fight. */
export interface ResistPlan {
  readonly school: ResistSchool;
  /** The member's resistance to it from what they wear now. */
  readonly worn: number;
  readonly slots: readonly SlotResult[];
}
