import type { CharacterProfile } from '../../../vendor/simforever/src/profiles/CharacterProfile';
import type { Candidate } from './Candidate';
import type { FightKind } from './FightKind';

/** A range of iterations of one fight. Iteration `i` is the same fight in every job with the same seed. */
export interface SimJob {
  readonly profile: CharacterProfile;
  /** null = the member as they are. */
  readonly candidate: Candidate | null;
  readonly fight: FightKind;
  /** First iteration, inclusive. */
  readonly from: number;
  /** Last iteration, exclusive. */
  readonly to: number;
}
