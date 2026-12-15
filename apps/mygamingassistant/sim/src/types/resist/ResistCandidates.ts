import type { Candidate } from '../planner/Candidate';
import type { ResistSchool } from './ResistSchool';

/** One school's resistance fight for a member: their worn resistance and the changes that raise it. */
export interface ResistCandidates {
  readonly school: ResistSchool;
  /** What the member wears now gives. */
  readonly worn: number;
  readonly candidates: readonly Candidate[];
}
