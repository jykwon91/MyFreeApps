import type { CharacterProfile } from '../../../vendor/simforever/src/profiles/CharacterProfile';
import type { EquippedEffect } from '../../EquippedEffect';
import type { Candidate } from './Candidate';
import type { Role } from './Role';
import type { Unsimulatable } from './Unsimulatable';

export type PreparedMember =
  | {
      readonly ok: true;
      readonly slug: string;
      readonly presetId: string;
      readonly profile: CharacterProfile;
      readonly role: Role;
      readonly notCounted: { readonly worn: readonly EquippedEffect[]; readonly abilities: readonly Unsimulatable[] };
      readonly candidates: readonly Candidate[];
    }
  | { readonly ok: false; readonly slug: string; readonly reasons: readonly string[] };
