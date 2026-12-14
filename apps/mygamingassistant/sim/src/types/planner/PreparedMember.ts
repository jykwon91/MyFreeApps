import type { CharacterProfile } from '../../../vendor/simforever/src/profiles/CharacterProfile';
import type { Candidate } from './Candidate';
import type { MemberNotCounted } from './MemberNotCounted';
import type { Role } from './Role';

export type PreparedMember =
  | {
      readonly ok: true;
      readonly slug: string;
      readonly presetId: string;
      readonly profile: CharacterProfile;
      readonly role: Role;
      readonly notCounted: MemberNotCounted;
      readonly candidates: readonly Candidate[];
    }
  | { readonly ok: false; readonly slug: string; readonly reasons: readonly string[] };
