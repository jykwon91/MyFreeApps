import type { CharacterProfile } from '../../vendor/simforever/src/profiles/CharacterProfile';
import { HEALER_PRESET_IDS } from '../config/roles';
import type { Role } from '../types/planner/Role';

export function roleOf(presetId: string, profile: CharacterProfile): Role {
  if (HEALER_PRESET_IDS.has(presetId)) return 'healer';
  return profile.encounter.targetAttacks ? 'tank' : 'dps';
}
