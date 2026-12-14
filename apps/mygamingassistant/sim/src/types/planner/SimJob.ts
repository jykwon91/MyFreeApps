import type { RawItem } from '../../../vendor/simforever/src/game/items/itemData';
import type { CharacterProfile } from '../../../vendor/simforever/src/profiles/CharacterProfile';
import type { Candidate } from './Candidate';
import type { FightKind } from './FightKind';

/** A range of iterations of one fight. Iteration `i` is the same fight in every job with the same seed. */
export interface SimJob {
  readonly profile: CharacterProfile;
  /** The rolled items the profile wears (`items/rolledItems.ts`), which the thread that runs it adds first. */
  readonly rolledItems: readonly RawItem[];
  /** null = the member as they are. */
  readonly candidate: Candidate | null;
  readonly fight: FightKind;
  /** First iteration, inclusive. */
  readonly from: number;
  /** Last iteration, exclusive. */
  readonly to: number;
}
