import type { EquipmentSlot } from '../../../vendor/simforever/src/game/items/Item';
import type { CharacterProfile } from '../../../vendor/simforever/src/profiles/CharacterProfile';

export interface AppliedCandidate {
  readonly profile: CharacterProfile;
  /** The candidate's slot and any it emptied. */
  readonly changedSlots: readonly EquipmentSlot[];
  readonly assumptions: readonly string[];
}
